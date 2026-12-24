"""Channel digests. Original post bodies stay in the signed, short-lived viewer."""

from collections import Counter
from hashlib import sha256
import asyncio
import json
import re
import shutil
import sqlite3
import time
from urllib.parse import urlsplit, unquote

from fastapi import APIRouter
from fastapi.responses import Response
from pydantic import BaseModel, ConfigDict, Field
from typing import Literal

from net import Problem

router = APIRouter(prefix="/agent/api/knowledge")
URL = re.compile(r"(?i)(?:https?://|(?<![/\w.])(?:www\.)?github\.com/)[^\s<>'\"«»]+")
PROMO = re.compile(
    r"(?i)(?:^|\s)(?:#(?:реклама|ad|sponsored|промо)\b|(?:erid|промокод)\s*[:=]|"
    r"(?:реклама|на правах рекламы|партн[её]рский материал|sponsored)\s*(?:[.:|]|$))"
    r"|(?:скидк[аиу]|купить|закажите).{0,60}(?:промокод|по ссылке|только сегодня)",
    re.S,
)
MAX_LINKS = 1500
MAX_NOTES = 160000
MAX_HISTORY = 20


def link(raw):
    """Keep navigable public references only. Never visit extracted addresses."""
    from shelf95 import public

    raw = raw.rstrip(".,:;!?…]}")
    while raw.endswith(")") and raw.count(")") > raw.count("("):
        raw = raw[:-1]
    if len(raw) > 1200:
        return None
    try:
        p = urlsplit(public(raw))
        host = p.hostname
        path = unquote(p.path)
        if (
            host in {"t.me", "telegram.me"}
            and path.lower().startswith(("/+", "/c/", "/joinchat/", "/login/"))
            or re.search(
                r"(?i)/(?:invite|token|auth|reset|login|verify|password)(?:/|$)", path
            )
            or re.search(
                r"(?i)(?:^|&)(?:sig|access_token|t|ticket|invite|start|startapp|hash|jwt|key|code|pass|token|auth|secret|session|password)=",
                unquote(p.query),
            )
        ):
            return None
        parts = p.path.strip("/").split("/")
        if (
            host in ("github.com", "www.github.com")
            and len(parts) >= 2
            and parts[0].lower()
            not in (
                "settings",
                "orgs",
                "users",
                "topics",
                "collections",
                "marketplace",
                "features",
                "login",
                "search",
                "sponsors",
                "events",
                "actions",
                "site",
                "about",
                "apps",
                "notifications",
                "account",
                "explore",
            )
        ):
            owner, repo = parts[0], re.sub(r"(?i)\.git$", "", parts[1])
            if (
                re.fullmatch(r"[a-z0-9][a-z0-9-]{0,38}", owner, re.I | re.ASCII)
                and re.fullmatch(r"[\w.-]{1,100}", repo, re.ASCII)
                and repo not in (".", "..")
            ):
                project = (owner + "/" + repo).lower()
                return dict(
                    url="https://github.com/" + project, title=project, github=True
                )
        return dict(url=p.geturl(), title=host + p.path[:100].rstrip("/"), github=False)
    except (Problem, ValueError, UnicodeError):
        return None


def redact(text):
    def clean(m):
        ref = link(m.group())
        return ref["url"] if ref else "[ссылка пропущена]"

    return URL.sub(clean, text)


def curate(study, fresh=None):
    """Stable, oldest-first de-duplication across overlapping history and refreshes."""
    seen = study.fingerprints
    ids = study.posts.keys() if fresh is None else fresh
    study.high = max(study.high, max(ids, default=0))
    study.known.update(ids)
    for n in sorted(ids):
        row = study.posts[n]
        body = row["text"]
        if not body:
            continue
        if study.filter_feed and PROMO.search(body):
            study.skipped_ads += 1
            del study.posts[n]
            continue
        urls = {}
        for raw in [*URL.findall(body)[:24], *row.get("links", [])[:24]]:
            ref = link(raw)
            if ref:
                urls[ref["url"]] = ref
        norm = " ".join(URL.sub("", body).casefold().split())
        key = sha256(
            json.dumps([norm, sorted(urls)], ensure_ascii=False).encode()
        ).digest()
        if study.filter_feed and (norm or urls) and key in seen:
            study.duplicates += 1
            del study.posts[n]
            continue
        seen.add(key)
        for url, ref in urls.items():
            if url in study.links:
                continue
            if len(study.links) >= MAX_LINKS:
                study.link_overflow += 1
                study.links.pop(next(iter(study.links)))
            study.links[url] = dict(**ref, post=n)
    study.counts = Counter(t for row in study.posts.values() for t in row["topics"])
    study.empty = sum(not row["text"] for row in study.posts.values())
    study.fingerprints = seen


def info(study):
    return dict(
        skippedAds=study.skipped_ads,
        duplicates=study.duplicates,
        links=list(study.links.values()),
        moreLinks=study.link_overflow,
        knowledge=study.knowledge,
        watch=dict(study.watch, backgroundUntil=study.background_until),
    )


def overview(s):
    return "\n".join(
        [
            "Достигнуты обе границы ленты"
            if s.phase == "bounded"
            else "Частичный обзор",
            s.reason,
            f"Публикаций после отбора — {len(s.posts)}. Без текста — {s.empty}.",
            f"Пропущено повторов — {s.duplicates}, вероятной рекламы — {s.skipped_ads}.",
            *[f"{k} — {v}" for k, v in s.counts.most_common()],
            "Обзор по статистике и примерам",
            redact(s.overview_text) or "Ответ модели ещё не готов.",
            "Примеры из публикаций — " + ", ".join(map(str, s.overview_ids))
            if s.overview_ids
            else "",
        ]
    ).strip()


def notes(study):
    out = []
    size = 0
    for i, n in enumerate(study.notes, 1):
        line = (
            f"Часть {i} · № " + ", ".join(map(str, n["ids"])) + "\n" + redact(n["text"])
        )
        if size + len(line) > MAX_NOTES:
            warning = "В карточку вошла часть конспекта. Полный текст доступен в TXT во время разбора."
            return ("\n\n".join(out) + "\n\n" + line)[:MAX_NOTES-len(warning)-2].rstrip() + "\n\n" + warning
        out.append(line)
        size += len(line) + 2
    return "\n\n".join(out)


def save(s):
    """One atomic shelf upsert. Never store questions, original messages or Telegram peer IDs."""
    import app, shelf95

    if not s.save_knowledge or s.phase not in ("bounded", "partial"):
        return
    try:
        if not s.posts or len(s.posts) == s.empty:
            raise Problem("Нет доступных текстов для полки.")
        digest = shelf95.fingerprint("telegram-study", s.peer)
        found = shelf95.lookup(digest)
        if found:
            item = found["item"]
            if item.get("trashed"):
                raise Problem("Карточка в корзине. Сначала восстановите её на полке.")
            if not item.get("channel"):
                raise Problem("Эта карточка уже используется.")
        else:
            if s.knowledge.get("id"):
                raise Problem(
                    "Карточка удалена. Запустите новый разбор для сохранения."
                )
            title = ("Telegram · " + s.title)[:180]
            item = shelf95.create(
                "topic",
                title,
                digest,
                shelf95.Input(title=title, tags="Telegram, Каналы", online=False),
            )
        old = app.payload("shelf", item["id"])
        previous = old.get("latest", 0)
        if s.baseline is None:
            s.baseline = previous
        added = (
            sum(n > s.baseline and bool(r["text"]) for n, r in s.posts.items())
            if s.baseline
            else 0
        )
        by_url = {r["url"]: r for r in old.get("sources", [])}
        for ref in s.links.values():
            by_url[ref["url"]] = dict(
                **ref,
                summary=("GitHub · " if ref["github"] else "")
                + "Публикация № "
                + str(ref["post"]),
            )
        refs = sorted(by_url.values(), key=lambda r: -r["post"])[:MAX_LINKS]
        # A short or interrupted rescan must not erase the more complete saved overview.
        prior = old.get("main", "")
        keep = bool(
            prior
            and (
                previous > s.high
                or not s.overview_text
                or (old.get("complete") and s.phase != "bounded")
            )
        )
        main = prior if keep else overview(s)
        history = old.get("history", [])
        if prior and previous and s.high > previous:
            history = [prior[:5000], *[h for h in history if h != prior[:5000]]][:MAX_HISTORY]
        recent = overview(s) if keep and s.high >= previous else ""
        detail = old.get("detail", "")
        if s.notes and (s.done >= old.get("processed", 0) or not detail):
            detail = notes(s)
        text = "\n\n".join(
            v
            for v in [
                main,
                ("Последняя частичная проверка\n" + recent if recent else ""),
                ("Подробный разбор\n" + detail if detail else ""),
                *["Предыдущий обзор\n" + h for h in history if h != main],
            ]
            if v
        )
        payload = dict(
            text=text,
            main=main,
            history=history,
            detail=detail,
            complete=old.get("complete", False) if keep else s.phase == "bounded",
            processed=max(s.done, old.get("processed", 0)),
            sources=refs,
            latest=max(previous, s.high),
            searched="Telegram",
            searched_at=int(time.time()),
        )
        size = len(app.dump(payload).encode())
        if shelf95.usage()[1] - item.get("size", 0) + size > shelf95.MAX_BYTES:
            raise Problem("На полке недостаточно места для карточки.")
        if shutil.disk_usage(app.DB.parent).free < 256 * 1024**2 + 3 * size:
            raise Problem("Недостаточно места на диске для сохранения.")
        item.update(
            channel=True,
            status="done",
            message="Обзор канала сохранён",
            updated=shelf95.now(),
            count=len(refs),
            preview=redact(s.overview_text or main)[:180],
            size=size,
        )
        if previous and s.high > previous:
            item["reading"] = "unread"
        app.save("shelf", item, payload)
        s.knowledge = dict(
            id=item["id"],
            added=added,
            initial=not s.baseline,
            links=len(refs),
            capped=len(by_url) > MAX_LINKS or s.link_overflow > 0,
            high=payload["latest"],
        )
    except (Problem, sqlite3.Error, OSError) as e:
        s.knowledge = {
            **s.knowledge,
            "error": str(e)
            if isinstance(e, Problem)
            else "Не удалось записать карточку. Сохраните отчёт и повторите попытку.",
        }


class Report(BaseModel):
    model_config = ConfigDict(extra="forbid")
    title: str = Field(min_length=1, max_length=300)
    text: str = Field(min_length=1, max_length=350000)


def render(title, text, fmt):
    """Local document creation. Report text is never interpreted as markup."""
    import documents

    if fmt not in ("pdf", "docx"):
        raise Problem("Неизвестный формат отчёта.")
    title = title.strip()
    if text.startswith(title + "\n"):
        text = text[len(title) :].lstrip()
    if len(title) + len(text) > 119980:
        raise Problem(
            "Для большого отчёта используйте TXT или экспортируйте по частям."
        )
    return documents.export({"title": title}, {"report": text}, fmt)


slot = asyncio.Semaphore(1)


@router.post("/report/{fmt}")
async def report(fmt: Literal["pdf", "docx"], body: Report):
    import documents

    async with slot:
        raw = await asyncio.to_thread(render, body.title, body.text, fmt)
    return Response(
        raw,
        media_type=documents.TYPES[fmt],
        headers={"Content-Disposition": f'attachment; filename="Mango-report.{fmt}"'},
    )
