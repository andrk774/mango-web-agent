"""Public media via named sources. No forwarding of browser cookies or arbitrary URLs."""
import asyncio
import json
import re
from datetime import datetime, timezone
from typing import Literal
from urllib.parse import parse_qs, urlencode, urlsplit

from fastapi import APIRouter
from lxml import etree
from pydantic import BaseModel, ConfigDict, Field

from net import Problem, compact, norm, results_ddg

router = APIRouter(prefix="/agent/api/media")
INDEX = "https://hn.algolia.com/api/v1/search_by_date"
SKY = "https://public.api.bsky.app/xrpc/"
DOMAINS = {"youtube": "youtube.com", "reddit": "reddit.com", "bluesky": "bsky.app"}
HANDLE = r"(?=.{3,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}"
slots = asyncio.Semaphore(3)


class Search(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True, strict=True)
    site: Literal["youtube", "reddit", "bluesky"]
    method: Literal["links", "web", "actors", "feed"]
    query: str = Field("", max_length=253)


def canonical(site, raw):
    """Allow specific public item links. Discard tracking, fragments and untrusted parameters."""
    u = urlsplit(norm(str(raw or "")))
    if u.hostname not in {DOMAINS[site], "www." + DOMAINS[site]}:
        return ""
    if site == "youtube":
        match = re.fullmatch(r"/(?:shorts|live|embed)/([\w-]{11})/?", u.path, re.ASCII)
        vid = match[1] if match else parse_qs(u.query).get("v", [""])[0] if u.path == "/watch" else ""
        if re.fullmatch(r"[A-Za-z0-9_-]{11}", vid):
            return "https://www.youtube.com/watch?v=" + vid
    elif site == "reddit":
        match = re.fullmatch(r"/(?:r/[A-Za-z0-9_]+/)?comments/([a-z0-9]{3,14})(?:/.*)?", u.path)
        if match:
            return "https://www.reddit.com/comments/" + match[1] + "/"
    elif re.fullmatch(r"/profile/[A-Za-z0-9.:-]{3,253}/post/[A-Za-z0-9_-]{3,30}/?", u.path):
        return "https://bsky.app" + u.path
    return ""


def index_url(site, topic="", limit=35):
    domain = DOMAINS[site]
    return INDEX + "?" + urlencode(dict(
        query=(domain + " " + topic).strip(), tags="story", hitsPerPage=limit,
        restrictSearchableAttributes="title,url" if topic else "url"))


async def read(reader, url, *, web=False):
    result = await reader.read(url, origin_host=urlsplit(url).hostname, limit=2_800_000)
    if result.get("status", 200) != 200:
        raise Problem("Источник не выдал результаты. Выберите другой способ поиска.")
    if web:
        return result["body"]
    payload = json.loads(result["body"])
    if not isinstance(payload, dict):
        raise Problem("Источник вернул неожиданный ответ.")
    return payload


async def lookup(reader, req):
    site, q = req.site, req.query
    items = []
    if req.method == "links":
        if site == "bluesky":
            raise Problem("Для Bluesky выберите поиск авторов.")
        data = await read(reader, index_url(site, q))
        for hit in data["hits"]:
            link = canonical(site, hit.get("url"))
            title = compact(hit.get("title"), 210)
            if link and title and not any(r["url"] == link for r in items):
                items.append(dict(title=title, url=link, when=hit["created_at"][:10],
                                  text="Ссылкой поделились на Hacker News"))
        note = "Ссылки из Hacker News. Дата относится к размещению ссылки в HN."
    elif req.method == "web":
        if not q:
            raise Problem("Введите поисковый запрос.")
        url = "https://html.duckduckgo.com/html/?" + urlencode({"q":q + " site:" + DOMAINS[site]})
        body = await read(reader, url, web=True)
        for row in results_ddg(body):
            link = canonical(site, row["url"])
            if link and row["title"] and not any(r["url"] == link for r in items):
                items.append(dict(title=row["title"], url=link, text=compact(row["summary"], 370)))
        note = "Публичные ссылки и фрагменты из поиска DuckDuckGo."
    elif site != "bluesky":
        raise Problem("Для этого сервиса выберите поиск ссылок.")
    elif req.method == "actors":
        if not q:
            raise Problem("Введите имя или тему.")
        data = await read(reader, SKY + "app.bsky.actor.searchActors?" + urlencode(dict(q=q, limit=12)))
        for actor in data["actors"]:
            handle = actor.get("handle","").lower()
            if re.fullmatch(HANDLE, handle):
                items.append(dict(handle=handle, url="https://bsky.app/profile/" + handle,
                                  title=compact(actor.get("displayName"),100) or handle,
                                  text=compact(actor.get("description"),260)))
        note = "Публичные профили Bluesky. Выберите автора, чтобы читать его ленту."
    else:
        who = q.removeprefix("@").lower()
        if not re.fullmatch(HANDLE, who):
            raise Problem("Укажите адрес профиля, например @bsky.app.")
        data = await read(reader, SKY + "app.bsky.feed.getAuthorFeed?" + urlencode(
            dict(actor=who, limit=20, filter="posts_no_replies")))
        for entry in data["feed"]:
            post = entry["post"]
            author = post["author"]["handle"]
            link = canonical(site, "https://bsky.app/profile/" + author + "/post/" + post["uri"].split("/")[-1])
            if link:
                record = post["record"]
                items.append(dict(title="@" + author, text=compact(record.get("text"),900) or "Вложение",
                                  url=link, when=record["createdAt"][:10]))
        note = "Публичная лента @" + who + " из Bluesky, включая репосты."
    return dict(items=items[:20], note=note)


@router.post("/search")
async def search(req: Search):
    import app
    async with slots:
        try:
            return await asyncio.wait_for(lookup(app.net.reader, req), timeout=16)
        except (OSError, TimeoutError):
            raise Problem("Источник не ответил вовремя.") from None
        except (ValueError, KeyError, TypeError, AttributeError, IndexError, RecursionError, etree.LxmlError):
            raise Problem("Не удалось прочитать ответ источника.") from None
