"""Personal shelf. Durable uploads and bounded background enrichment, without site sessions."""

import asyncio
import base64
import hashlib
import io
import json
import re
import shutil
import time
from urllib.parse import urlsplit, parse_qsl, urlencode, urlunsplit
from pathlib import Path

from fastapi import APIRouter, HTTPException, Depends
from fastapi.responses import Response
from pydantic import BaseModel, Field, ConfigDict
from PIL import Image, ImageOps
from lxml import html

from net import Problem, address, compact
import documents
import shelf96
from shelf96 import fold
from browser import DEMO, verify_content

router = APIRouter(prefix="/agent/api/shelf")
workers = []
wake = None
MAX_BYTES = 512 * 1024**2


def now():
    return int(time.time())


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    title: str = Field("", max_length=180)
    url: str = Field("", max_length=2400)
    note: str = Field("", max_length=4000)
    tags: str = Field("", max_length=160)
    online: bool = True


class Update(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    title: str = Field(min_length=1, max_length=180)
    note: str = Field("", max_length=4000)
    tags: str = Field("", max_length=160)
    pinned: bool = False


class Query(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    query: str = Field("", max_length=180)
    online: bool = True


def public(url):
    if url == DEMO:
        return url
    p = urlsplit(address(url))
    if p.hostname in (
        "web.telegram.org",
        "accounts.google.com",
        "photos.google.com",
        "drive.google.com",
        "one.google.com",
        "mail.google.com",
        "myactivity.google.com",
        "chatgpt.com",
    ):
        raise Problem(
            "Сохраните заметку по названию. Для личных страниц поиск содержимого недоступен."
        )
    query = [
        (k, v)
        for k, v in parse_qsl(p.query, keep_blank_values=True)
        if not k.lower().startswith("utm_")
        and k.lower() not in ("fbclid", "gclid", "yclid")
    ]
    return urlunsplit((p.scheme, p.netloc, p.path, urlencode(query), ""))


def safe_topic(q):
    q = compact(q, 180)
    if not q or re.search(
        r"(?i)https?://|@|парол|password|token|secret|api.key|код входа|(?:\d[ \-]*){7}|[a-zA-Z0-9_\-]{36}",
        q,
    ):
        raise Problem(
            "Для поиска введите короткое название без адресов, кодов и личных данных."
        )
    return q


def fingerprint(kind, key):
    return hashlib.sha256((kind + ":" + key).encode()).hexdigest()


def usage():
    import app

    return app.db.execute("""select count(*),coalesce(sum(json_extract(body,'$.size')),0)
            from items where kind='shelf'""").fetchone()


def lookup(digest, size=0):
    import app

    row = app.db.execute(
        "select body from items where kind='shelf' and json_extract(body,'$.digest')=?",
        (digest,),
    ).fetchone()
    if row:
        return dict(item=json.loads(row[0]), duplicate=True)
    n, used = usage()
    if n >= 1200 or used + size > MAX_BYTES:
        raise Problem("Полка заполнена. Скачайте нужные материалы и освободите место.")
    if shutil.disk_usage(app.DB.parent).free < 256 * 1024**2 + size * 3:
        raise Problem("Недостаточно места для сохранения.")
    return None


def create(kind, title, digest, data, url=""):
    import app

    return dict(
        id=app.uid(),
        type=kind,
        created=now(),
        url=url,
        title=title,
        named=bool(data.title),
        pinned=False,
        reading="unread",
        trashed=False,
        digest=digest,
        note=data.note,
        tags=data.tags,
        size=0,
        status="queued",
        message="В очереди",
        online=data.online,
        query="",
        count=0,
        preview="",
        updated=now(),
    )


def queue(item):
    import app

    item["status"] = "queued"
    item["message"] = "В очереди"
    item["updated"] = now()
    app.save("shelf", item)
    if wake:
        wake.set()


@router.post("")
async def add(data: Input):
    import app

    url = public(data.url) if data.url else ""
    if not url and not data.title:
        raise Problem("Укажите название или ссылку.")
    if not url and data.online:
        safe_topic(data.title)
    typ = "link" if url else "topic"
    digest = fingerprint(typ, url or compact(data.title).casefold())
    found = lookup(digest)
    if found:
        return found
    item = create(typ, data.title or urlsplit(url).hostname, digest, data, url)
    app.save("shelf", item, {"text": "", "sources": []})
    if url or data.online:
        queue(item)
    else:
        item.update(status="done", message="Заметка сохранена")
        app.save("shelf", item)
    return dict(item=item, duplicate=False)


def thumbnail(raw):
    try:
        mime, dims = documents.imagecheck(raw)
        with Image.open(io.BytesIO(raw), formats=["PNG", "JPEG", "WEBP"]) as image:
            image.thumbnail((460, 330))
            thumb = ImageOps.exif_transpose(image).convert("RGB")
            buf = io.BytesIO()
            thumb.save(buf, "JPEG", quality=77)
        return mime, dims, base64.b64encode(buf.getvalue()).decode()
    except Problem:
        raise
    except Exception:
        raise Problem("Не удалось открыть снимок. Нужен PNG, JPEG или WebP.")


async def add_image(raw, name, title):
    import app

    digest = hashlib.sha256(raw).hexdigest()
    found = lookup(digest, len(raw))
    if found:
        return found
    if len(title) > 180:
        raise Problem("Сократите название до 180 символов.")
    async with app.ext.service_lock:
        mime, dims, thumb = await asyncio.to_thread(thumbnail, raw)
    found = lookup(digest, len(raw))
    if found:
        return found
    item = create(
        "image",
        title or Path(name).stem or "Снимок",
        digest,
        Input(title=title, online=False),
    )
    media = dict(id=app.uid(), mime=mime)
    item.update(size=len(raw), media=media["id"], dims=dims, filename=name)
    app.db.execute("BEGIN")
    try:
        app.save("shelfmedia", media, {"image": base64.b64encode(raw).decode()})
        app.save("shelf", item, dict(thumb=thumb, text="", sources=[]))
        app.db.execute("COMMIT")
    except Exception:
        app.db.execute("ROLLBACK")
        raise
    wake.set()
    return dict(item=item, duplicate=False)


def raw_image(item):
    import app

    return base64.b64decode(app.payload("shelfmedia", item["media"])["image"])


@router.get("/{key}/image")
async def image(key: str, preview: bool = False):
    import app

    item = app.get("shelf", key)
    if item["type"] != "image":
        raise HTTPException(404)
    if preview:
        return Response(
            base64.b64decode(app.payload("shelf", key)["thumb"]),
            media_type="image/jpeg",
        )
    return Response(
        raw_image(item), media_type=app.get("shelfmedia", item["media"])["mime"]
    )


@router.get("")
async def index(filters: shelf96.Filters = Depends(), offset: int = 0):
    import app

    data = await asyncio.to_thread(shelf96.listing, app.DB, filters, max(0, offset))
    count, used = usage()
    pending = app.db.execute(
        """select count(*) from items where kind='shelf' and json_extract(body,'$.status') in ('queued','running')"""
    ).fetchone()[0]
    free = shutil.disk_usage(app.DB.parent).free
    return dict(**data, count=count, used=used, pending=pending, limit=MAX_BYTES,
                free=free, available=max(0, min(MAX_BYTES-used, (free-256*1024**2)//3)))


@router.post("/batch")
async def batch(data: shelf96.Batch):
    results = []
    for n, line in enumerate(data.lines, 1):
        text = line.strip()
        try:
            if not text or "\n" in text or "\r" in text:
                raise Problem("Укажите одну ссылку или тему на строке.")
            link = bool(
                re.match(
                    r"(?i)^(?:[a-z][a-z0-9+.-]*://|www\.|(?:[a-z0-9-]+\.)+[a-z]{2,}(?:[/?#]|$))",
                    text,
                )
            )
            if link and len(text) > 2400:
                raise Problem("Ссылка длиннее 2400 символов.")
            if not link and len(text) > 180:
                raise Problem("Название длиннее 180 символов.")
            row = await add(
                Input(
                    title="" if link else text,
                    url=text if link else "",
                    online=data.online,
                    tags=data.tags.strip(),
                )
            )
            item = row["item"]
            results.append(
                dict(
                    line=n,
                    id=item["id"],
                    state="trash"
                    if item.get("trashed")
                    else "duplicate"
                    if row["duplicate"]
                    else "new",
                )
            )
        except Problem as exc:
            results.append(dict(line=n, state="error", message=str(exc)))
    return dict(results=results)


@router.post("/matches")
async def matches(req: shelf96.Question):
    import app

    return await asyncio.to_thread(shelf96.retrieve, app.DB, req)


export_slot = asyncio.Semaphore(1)


@router.get("/offline/export")
async def export_html(filters: shelf96.Filters = Depends()):
    import app

    async with export_slot:
        content = await asyncio.to_thread(shelf96.offline, app.DB, filters)
    return Response(
        content,
        media_type="application/octet-stream",
        headers={"Content-Disposition": 'attachment; filename="Mango-Shelf.html"'},
    )


@router.post("/{key}/move")
async def move(key: str, change: shelf96.Move):
    import app

    item = app.get("shelf", key)
    if change.action == "trash":
        item["trashed"] = True
        if item["status"] in ("queued", "running"):
            item.update(
                status="partial",
                message="Обработка остановлена при удалении. Можно повторить её вручную.",
                generation=item.get("generation", 0) + 1,
            )
    elif change.action == "restore":
        item["trashed"] = False
    else:
        if item.get("trashed"):
            raise Problem("Сначала восстановите карточку.")
        item["reading"] = change.action
    item["updated"] = now()
    app.save("shelf", item)
    return item


@router.get("/{key}")
async def detail(key: str):
    import app

    item = app.get("shelf", key)
    result = app.payload("shelf", key)
    result.pop("thumb", None)
    if item.get("channel"):
        for field in ("main","detail","latest","complete","processed","history"):result.pop(field,None)
    return dict(item=item, **result)


@router.post("/{key}/edit")
async def update(key: str, data: Update):
    import app

    item = app.get("shelf", key)
    if item.get("trashed"):
        raise Problem("Сначала восстановите карточку.")
    if item["title"] != data.title:
        item["named"] = True
    if item["type"] == "topic" and not item.get("channel"):
        digest = fingerprint("topic", compact(data.title).casefold())
        if (
            digest != item["digest"]
            and app.db.execute(
                "select 1 from items where kind='shelf' and json_extract(body,'$.digest')=?",
                (digest,),
            ).fetchone()
        ):
            raise Problem("Карточка с таким названием уже есть.")
        item["digest"] = digest
    item.update(**data.model_dump(), updated=now())
    app.save("shelf", item)
    return item


@router.post("/{key}/find")
async def search_item(key: str, data: Query):
    import app

    item = app.get("shelf", key)
    if item.get("trashed"):
        raise Problem("Сначала восстановите карточку.")
    if item.get("channel"):
        raise Problem("Для обновления откройте канал в личном Telegram и повторите разбор.")
    if item["status"] in ("queued", "running"):
        raise Problem("Уже обрабатываем эту карточку.")
    if item["type"] == "image" and data.online and not data.query:
        raise Problem("Проверьте название для поиска.")
    item.update(
        online=data.online,
        query=safe_topic(data.query or item["title"]) if data.online else "",
    )
    queue(item)
    return item


@router.delete("/{key}")
async def delete(key: str):
    import app

    item = app.get("shelf", key)
    app.db.execute("BEGIN")
    try:
        app.delete("shelf", key)
        if item.get("media"):
            app.delete("shelfmedia", item["media"])
        app.db.execute("COMMIT")
    except Exception:
        app.db.execute("ROLLBACK")
        raise
    return {"ok": True}


def photo_title(text):
    for line in text.splitlines():
        line = compact(line, 140)
        if len(line) < 4 or not re.search(r"[a-zA-Zа-яА-Я]{3}", line):
            continue
        if re.search(
            r"(?i)подписки|рекомендации|подписаться|закрепл[её]нное сообщение|подписчиков|комментариев|subscriptions|for you|поиск по|^shorts$|^youtube$|^описание$|^readme$|^telegram$",
            line,
        ):
            continue
        if re.search(r"^\d{1,2}:\d\d|^@|^https?://", line):
            continue
        return line
    return ""


def parse_page(raw):
    root = html.fromstring(
        raw, parser=html.HTMLParser(encoding="utf-8", no_network=True)
    )
    for el in root.xpath(
        "//script|//noscript|//style|//iframe|//form|//input|//textarea|//select|//svg|//template|//nav|//footer|//*[@hidden]|//*[@contenteditable]"
    ):
        if el.getparent() is not None:
            el.drop_tree()
    title = compact(
        next(
            iter(
                root.xpath(
                    '//meta[@property="og:title"]/@content|//title/text()|//h1/text()'
                )
            ),
            "",
        ),
        180,
    )
    area = next(iter(root.xpath('//main|//article|//*[@role="main"]')), root)
    text = "\n".join(" ".join(v.split()) for v in area.itertext() if v.strip())[:45000]
    verify_content(dict(text=text))
    # A page's first lines often contain navigation or an infobox. Keep the lead
    # paragraph alongside the body for retrieval and the local model.
    desc = next(
        iter(
            root.xpath(
                '//meta[@name="description" or @property="og:description"]/@content'
            )
        ),
        "",
    )
    lead = compact(desc, 600)
    if len(lead) < 65:
        for paragraph in area.iter("p"):
            line = compact(paragraph.text_content(), 820)
            if len(line) >= 75:
                lead = line
                break
    if lead and not compact(text, 900).startswith(lead):
        text = (lead + "\n\n" + text)[:45000]
    return dict(title=title, text=text, description=lead)


async def page(url):
    import app

    if url == DEMO:
        return await app.limited_fetch(
            url, app.Command(mode="fetch", urls=[url], timeout=20)
        )
    data = await app.net.read(url, limit=2500000)
    public(data["url"])
    if "html" not in data["headers"].get("content-type", ""):
        raise Problem("Веб-страница недоступна в формате HTML.")
    return await asyncio.to_thread(parse_page, data["body"])


async def related(topic, original):
    import app

    cmd = app.Command(
        mode="search",
        q=topic,
        channel="all",
        lang="ru" if re.search("[а-яА-Я]", topic) else "en",
        limit=10,
    )
    matches = await app.ext.discover(cmd)

    def unique(url):
        p = urlsplit(url)
        return (p.hostname.removeprefix("www."), p.path.rstrip("/"), p.query)

    keys = {unique(original)} if original else set()

    def words(text):
        return re.findall(r"[^\W_]{2,}", fold(text))

    phrase = " ".join(words(topic))
    terms = set(phrase.split()) - {
        "and",
        "the",
        "или",
        "для",
        "как",
        "это",
        "of",
        "in",
        "to",
        "on",
    }
    sources = []
    for entry in matches:
        try:
            url = public(entry["url"])
        except Problem:
            continue
        if unique(url) in keys:
            continue
        title = compact(entry.get("title"), 220)
        summary = compact(entry.get("summary"), 550)
        name = " ".join(words(title))
        all_text = name + " " + " ".join(words(summary + " " + url))
        score = len(terms & set(all_text.split()))
        if not score or score < min(2, len(terms)):
            continue
        if entry.get("source") == "Crossref" and phrase not in name:
            continue
        score += (
            3 * (entry.get("source") in {"DuckDuckGo", "Wikipedia"})
            + 2 * len(terms & set(name.split()))
            + 4 * (phrase in name)
            + 2 * (phrase in all_text)
        )
        keys.add(unique(url))
        sources.append(
            (
                score,
                dict(
                    title=title or url,
                    url=url,
                    source=entry.get("source", "Поиск"),
                    summary=summary,
                ),
            )
        )
    sources = [r for _, r in sorted(sources, key=lambda x: -x[0])][:8]

    async def read(row):
        try:
            async with asyncio.timeout(13):
                doc = await page(row["url"])
            if doc["text"]:
                row["excerpt"] = doc["text"][:4600]
        except Exception:
            pass

    await asyncio.gather(*(read(r) for r in sources[:3]))
    return sources


async def process(key, generation):
    import app

    def status(message):
        item = app.get("shelf", key, False)
        if not item or item.get("trashed") or item.get("generation", 0) != generation:
            raise LookupError
        item.update(status="running", message=message)
        app.save("shelf", item)
        return item

    item = status("Читаю материал")
    result = app.payload("shelf", key)
    problems = []
    title = ""
    if item["type"] == "image" and (not result.get("text") or not item["online"]):
        try:
            status("Распознаю текст")
            async with app.ext.service_lock:
                text = await asyncio.to_thread(documents.ocr, raw_image(item))
            if text:
                result["text"] = text[:45000]
            title = photo_title(text)
            if not text:
                problems.append("Текст не распознан. Введите название вручную.")
        except Problem as e:
            problems.append(str(e))
    if item["type"] == "link":
        try:
            doc = await page(item["url"])
            title = compact(doc.get("title"), 180)
            if doc.get("text"):
                result["text"] = doc["text"][:45000]
            else:
                problems.append("Нет доступного текста страницы.")
        except Exception:
            problems.append("Страница не ответила или требует входа. Ссылка сохранена.")
    item = status("Сохраняю материал")
    if title and not item["named"]:
        item["title"] = title
    item["preview"] = compact(result.get("text"), 210)
    app.save("shelf", item, result)
    if item["online"]:
        try:
            if (
                not item["query"]
                and item["type"] == "link"
                and not title
                and not item["named"]
            ):
                raise Problem("Задайте название для поиска.")
            topic = safe_topic(item["query"] or item["title"])
            item = status("Ищу источники")
            found = await related(topic, item.get("url", ""))
            if not found:
                raise Problem("Нет подходящих источников. Уточните запрос.")
            result["sources"] = found
            result.update(searched=topic, searched_at=now())
        except Exception as exc:
            problems.append(
                str(exc)
                if isinstance(exc, Problem)
                else "Поиск не ответил. Повторите позже."
            )
    item = status("Сохраняю")
    sources = result.get("sources", [])
    item.update(
        status="partial" if problems else "done",
        message=" ".join(problems) or "Сохранено",
        count=len(sources),
        updated=now(),
    )
    item["preview"] = compact(
        result.get("text")
        or next(
            (
                r.get("summary") or r.get("excerpt")
                for r in sources
                if r.get("summary") or r.get("excerpt")
            ),
            "",
        ),
        210,
    )
    app.save("shelf", item, result)


async def run():
    import app

    while True:
        row = app.db.execute(
            """select id from items where kind='shelf' and json_extract(body,'$.status')='queued' order by updated,rowid limit 1"""
        ).fetchone()
        if not row:
            wake.clear()
            await wake.wait()
            continue
        key = row[0]
        generation = app.get("shelf", key).get("generation", 0)
        try:
            async with asyncio.timeout(105):
                await process(key, generation)
        except asyncio.CancelledError:
            raise
        except Exception:
            item = app.get("shelf", key, False)
            if (
                item
                and not item.get("trashed")
                and item.get("generation", 0) == generation
            ):
                item.update(
                    status="partial", message="Обработка прервалась. Повторите поиск."
                )
                app.save("shelf", item)
        await asyncio.sleep(0.05)


def start():
    import app

    global workers, wake
    wake = asyncio.Event()
    for (raw,) in app.db.execute(
        """select body from items where kind='shelf' and json_extract(body,'$.status')='running'"""
    ).fetchall():
        queue(json.loads(raw))
    workers = [asyncio.create_task(run()) for _ in range(2)]


async def stop():
    for task in workers:
        task.cancel()
    await asyncio.gather(*workers, return_exceptions=True)
    workers.clear()
