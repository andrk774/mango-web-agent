"""Shelf reading views, local retrieval and portable documents.

All three operations read the same SQLite snapshot and filter out trashed
items unless the dedicated trash view was requested.
"""

from __future__ import annotations

from collections import Counter
from contextlib import closing
from html import escape
import io
import json
import re
import sqlite3
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field
from net import Problem, address


class Filters(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    q: str = Field("", max_length=180)
    kind: Literal["", "link", "image", "topic"] = ""
    pinned: bool = False
    view: Literal["all", "later", "read", "unread", "trash"] = "all"
    tag: str = Field("", max_length=160)
    sort: Literal["new", "changed", "title", "sources"] = "new"


class Question(BaseModel):
    question: str = Field(min_length=2, max_length=500)
    filters: Filters = Field(default_factory=Filters)


class Batch(BaseModel):
    lines: list[str] = Field(min_length=1, max_length=30)
    tags: str = Field("", max_length=160)
    online: bool = False


class Move(BaseModel):
    action: Literal["later", "read", "unread", "trash", "restore"]


def fold(s):
    return s.casefold().replace("ё", "е")


def tag_names(raw):
    return {fold(t.strip()): t.strip() for t in re.split("[,;\\n]", raw) if t.strip()}


def load(db, key):
    raw = db.execute(
        "SELECT result FROM items WHERE id=? AND kind='shelf'", (key,)
    ).fetchone()
    return json.loads(raw[0] or "{}")


def passages(details):
    yield "Основной текст", details.get("text", "")
    for n, s in enumerate(details.get("sources", []), 1):
        yield (
            f"Источник {n}",
            " ".join(s.get(field) or "" for field in ("title", "summary", "excerpt")),
        )


def choose(db, filters):
    db.execute("BEGIN")
    rows = []
    counts = Counter()
    labels = {}
    totals = Counter()
    words = fold(filters.q).split()[:14]
    fields = "body,result" if words else "body,null"
    sql = f"SELECT {fields} FROM items WHERE kind='shelf' ORDER BY rowid DESC"
    for raw, extra in db.execute(sql):
        item = json.loads(raw)
        item.setdefault("reading", "unread")
        item.setdefault("trashed", False)
        tags = tag_names(item.get("tags", ""))
        if item["trashed"]:
            totals["trash"] += 1
        else:
            totals["all"] += 1
            totals[item["reading"]] += 1
            counts.update(tags.keys())
            for key, label in tags.items():
                labels.setdefault(key, label)
        if (filters.view == "trash") != item["trashed"]:
            continue
        if filters.view not in ("all", "trash") and filters.view != item["reading"]:
            continue
        if filters.pinned and not item["pinned"]:
            continue
        if filters.kind and filters.kind != item["type"]:
            continue
        if filters.tag and fold(filters.tag) not in tags:
            continue
        if words:
            detail = json.loads(extra or "{}")
            full = fold(
                " ".join(
                    [item.get(k, "") for k in ("title", "tags", "note", "url", "query")]
                    + [detail.get("searched", "")]
                    + [chunk for _, chunk in passages(detail)]
                    + [s.get("url", "") for s in detail.get("sources", [])]
                )
            )
            if not all(w in full for w in words):
                continue
        rows.append(item)

    def rank(item):
        by = {
            "new": -item["created"],
            "changed": -item["updated"],
            "sources": -item["count"],
            "title": fold(item["title"]),
        }
        return (not item["pinned"], by[filters.sort], -item["created"])

    rows.sort(key=rank)
    return (
        rows,
        dict(totals),
        [
            dict(name=labels[k], count=counts[k])
            for k in sorted(labels, key=lambda t: (-counts[t], t))
        ],
    )


def listing(path, filters, offset):
    with closing(sqlite3.connect(path)) as db:
        rows, totals, tags = choose(db, filters)
        return dict(
            total=len(rows), items=rows[offset : offset + 24], views=totals, tags=tags
        )


STOP = set(
    (
        "что какой какая какие каком почему когда где чем как мне об для она они мой моей расскажи "
        "это про чтобы есть или эти могу нужно использовать больше материалы полке карточки "
        "найди покажи между можно было выбрать сравни чего могут чем пожалуйста ли "
        "the how what and with for does from which are about tell please compare"
    ).split()
)


def terms(text):
    # Keep technical terms such as ESP32, C# and C++. Match simple Russian inflections.
    return {
        w[:6] if len(w) >= 7 and re.match("[а-я]", w) else w
        for w in re.findall(r"[a-zа-я0-9]+[+#]*", fold(text))
        if len(w) > 1 and w not in STOP
    }


def best_excerpt(text, words):
    flat = " ".join(text.split())
    lower = fold(flat)
    hits = [lower.find(w) for w in words]
    start = max(0, min((x for x in hits if x != -1), default=0) - 100)
    return (
        ("…" if start else "")
        + flat[start : start + 480]
        + ("…" if len(flat) > start + 480 else "")
    )


def retrieve(path, req):
    if req.filters.view == "trash":
        raise Problem("Восстановите материал из корзины для поиска по нему.")
    words = terms(req.question)
    if not words:
        return {"matches": []}
    found = []
    with closing(sqlite3.connect(path)) as db:
        rows, _, _ = choose(db, req.filters)
        # Named comparisons are scoped to exact multi-word card titles.
        exact = [
            r
            for r in rows
            if len(terms(r["title"])) >= 2 and fold(r["title"]) in fold(req.question)
        ]
        if len(exact) >= 2:
            rows = exact
        for item in rows:
            head = terms(item["title"])
            tags = terms(item["tags"])
            detail = load(db, item["id"])
            best = None
            for origin, text in [("Заметка", item["note"]), *passages(detail)]:
                if not text.strip():
                    continue
                hits = terms(text) & words
                # Prefer a short personal note when names already match the title.
                value = (
                    len(hits - head),
                    origin == "Заметка",
                    len(hits),
                    origin == "Основной текст",
                )
                if not best or value > best[0]:
                    best = value, origin, text, hits
            if not best:
                best = (0,), "Название", item["title"], set()
            _, origin, text, hits = best
            covered = (head | tags | hits) & words
            if not covered:
                continue
            score = (
                7 * len(head & words)
                + 4 * len(tags & words)
                + 2 * len(hits)
                + len(covered)
            )
            found.append(
                (
                    score,
                    covered,
                    dict(
                        id=item["id"],
                        title=item["title"],
                        origin=origin,
                        excerpt=best_excerpt(text, words),
                    ),
                )
            )
    # Prefer complementary matches for questions comparing two or more subjects.
    answer = []
    unseen = words.copy()
    best_score = max((r[0] for r in found), default=0)
    best_coverage = max((len(r[1]) for r in found), default=0)
    while found and len(answer) < 4:
        row = max(found, key=lambda x: x[0] + len(unseen & x[1]) * 3)
        found.remove(row)
        if answer:
            # Avoid a third device for a comparison merely because every name ends in “Pi”.
            partial = len(row[1]) == 1 and len(words) > 1
            if row[0] < 7 and (best_score >= 16 or (partial and best_coverage > 1)):
                continue
            if not row[1] & unseen and (row[0] < 4 or (partial and best_score >= 16)):
                continue
        unseen -= row[1]
        answer.append(row[2])
    return dict(matches=answer)


HEADER = """<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>Mango Полка · копия для чтения</title><style>
*{box-sizing:border-box}body{font:16px/1.6 system-ui,sans-serif;max-width:870px;margin:auto;background:#f6f7fc;color:#1b243c;padding:24px 14px;overflow-wrap:anywhere}
a{color:#4d43bd;text-underline-offset:3px}nav,article{margin:20px 0;padding:clamp(16px,4vw,30px);border:1px solid #e5e5ef;border-radius:18px;background:white}
h1,h2{letter-spacing:-.03em;line-height:1.22}h2{margin:.35em 0}nav ol{columns:2}
ol{padding-left:22px}li{margin:6px 0;break-inside:avoid}small{color:#535e77}img{max-width:100%;border-radius:10px}
summary{cursor:pointer;color:#006c5b}details{margin:10px 0}pre{white-space:pre-wrap;font:14px/1.6 system-ui;overflow-wrap:anywhere}
@media(max-width:550px){nav ol{columns:1}}
</style></head><body id="top"><small>MANGO WEB AGENT · КОПИЯ ДЛЯ ЧТЕНИЯ</small>"""


def external(url, title):
    try:
        href = address(url)
    except Problem:
        return escape(title)
    return f'<a href="{escape(href)}" target="_blank" rel="noreferrer noopener">{escape(title)}</a>'


def offline(path, filters):
    if filters.view == "trash":
        raise Problem("Для выгрузки восстановите материалы из корзины.")
    out = io.BytesIO()

    def write(html):
        out.write(html.encode("utf-8"))
        if out.tell() > 32 * 1024**2:
            raise Problem(
                "В файле больше 32 МБ. Выберите меньше карточек с помощью фильтров."
            )

    with closing(sqlite3.connect(path)) as db:
        rows, _, _ = choose(db, filters)
        if not rows:
            raise Problem("Нет материалов для выгрузки.")
        write(
            HEADER
            + f"<h1>Моя полка · {len(rows)}</h1><p>Тексты и миниатюры сохранены в этом файле. Переход по ссылкам требует подключения к интернету.</p><nav><ol>"
        )
        for i, item in enumerate(rows, 1):
            write(f'<li><a href="#c{i}">{escape(item["title"])}</a></li>')
        write("</ol></nav>")
        for i, item in enumerate(rows, 1):
            data = load(db, item["id"])
            write(
                f'<article id="c{i}"><small>{i} · {escape(item["tags"])}</small><h2>{escape(item["title"])}</h2>'
            )
            if item["url"]:
                write(external(item["url"], item["url"]))
            if data.get("thumb"):
                write(
                    f'<p><img src="data:image/jpeg;base64,{escape(data["thumb"])}" alt="Миниатюра"></p>'
                )
            if item["note"]:
                write("<pre>" + escape(item["note"]) + "</pre>")
            if data.get("text"):
                write(
                    "<details><summary>Исходный текст</summary><pre>"
                    + escape(data["text"])
                    + "</pre></details>"
                )
            if data.get("sources"):
                write("<h3>Источники</h3><ol>")
                for s in data["sources"]:
                    write(
                        "<li>"
                        + external(s["url"], s["title"])
                        + "<p>"
                        + escape(s.get("summary", ""))
                        + "</p>"
                    )
                    if s.get("excerpt"):
                        write(
                            "<details><summary>Сохранённый фрагмент</summary><pre>"
                            + escape(s["excerpt"])
                            + "</pre></details>"
                        )
                    write("</li>")
                write("</ol>")
            write('<a href="#top">К оглавлению ↑</a></article>')
    write("</body></html>")
    return out.getvalue()
