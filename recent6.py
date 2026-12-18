"""Anonymous topic research, one rolling time window, no account tokens."""

import asyncio
import json
import re
from datetime import datetime, timezone
from urllib.parse import urlencode, urlsplit

from pydantic import BaseModel, ConfigDict, Field, field_validator

from net import Problem, compact, norm
from media12 import SKY, canonical, index_url, read as media_read, HANDLE

PROVIDERS = {
    "hn": "Hacker News",
    "github": "GitHub",
    "reddit": "Reddit",
    "youtube": "YouTube · ссылки в Hacker News",
    "bluesky": "Bluesky",
    "jobs": "Вакансии HN",
    "market": "Polymarket",
    "stack": "Stack Overflow",
    "dev": "DEV Community",
    "openalex": "OpenAlex",
    "arxiv": "arXiv",
}


class Topic(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True, strict=True)
    topic: str = Field(min_length=2, max_length=100)
    until: int | None = Field(None, ge=0)
    days: int = Field(default=30, ge=1, le=30)
    sources: list[str] = Field(default_factory=lambda: ["hn", "github", "reddit"], min_length=1, max_length=11)
    alternate: bool = False

    @field_validator("sources")
    @classmethod
    def validate_sources(cls, v):
        if set(v) - PROVIDERS.keys() or len(v) != len(set(v)):
            raise ValueError("Проверьте список источников.")
        return v


def _stamp(s):
    try:
        if isinstance(s, (int, float)):
            return int(s)
        return int(datetime.fromisoformat(s.replace("Z", "+00:00")).astimezone(timezone.utc).timestamp())
    except (ValueError, OverflowError, AttributeError, TypeError, OSError):
        return 0


def _iso(t):
    return datetime.fromtimestamp(t, timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")


def _num(v):
    try:
        return max(-1000000000, min(1000000000, int(v or 0)))
    except (ValueError, TypeError, OverflowError):
        return 0


async def _read(net, url, **params):
    reply = await net.read(url + "?" + urlencode(params), origin_host=urlsplit(url).hostname, limit=1900000)
    return json.loads(reply["body"])


async def _source(net, key, q, start, end):
    rows = []

    def add(when, url, title, summary="", score=0, replies=0, unit="баллы", **kw):
        t = _stamp(when)
        link = norm(str(url or ""))
        if start <= t <= end and link and compact(title) and not any(x["url"] == link for x in rows):
            rows.append(
                dict(
                    date=_iso(t),
                    title=compact(title, 200),
                    url=link,
                    text=compact(summary, 480),
                    score=_num(score),
                    replies=max(0, _num(replies)),
                    unit=unit,
                    **kw,
                )
            )

    if key in ("reddit_links","youtube"):
        site = "reddit" if key == "reddit_links" else "youtube"
        data = await media_read(net.reader, index_url(site,q))
        for hit in data["hits"]:
            link = canonical(site,hit.get("url"))
            if link:
                add(hit["created_at"],link,hit.get("title"),
                    "Ссылка на Hacker News. Дата, баллы и число ответов относятся к обсуждению в HN.",
                    hit.get("points"),hit.get("num_comments"),"баллы HN")
    elif key == "authors":
        if q.startswith("@") and re.fullmatch(HANDLE,q[1:].lower()):
            actors=[{"handle":q[1:].lower()}]
        else:
            result=await _read(net.reader, SKY+"app.bsky.actor.searchActors",q=q,limit=3)
            actors=result["actors"][:3]
        async def feed(handle):
            return await _read(net.reader, SKY+"app.bsky.feed.getAuthorFeed",
                               actor=handle,limit=12,filter="posts_no_replies")
        feeds=await asyncio.gather(*(feed(a["handle"]) for a in actors
                                     if re.fullmatch(HANDLE,a.get("handle",""))),return_exceptions=True)
        if feeds and all(isinstance(x,Exception) for x in feeds):
            raise Problem("Не удалось загрузить публичные ленты.")
        for f in feeds:
            if not isinstance(f,dict):continue
            for entry in f.get("feed",[]):
                if "reason" in entry:continue
                post=entry["post"]
                record=post["record"]
                author=post["author"]["handle"]
                link=canonical("bluesky","https://bsky.app/profile/"+author+"/post/"+post["uri"].split("/")[-1])
                text=record.get("text","")
                if link and text:
                    add(record["createdAt"],link,"@"+author+" · "+text[:100],text[100:],
                        post.get("likeCount"),post.get("replyCount"),"лайки")
    elif key in ("hn", "jobs"):
        data = await _read(
            net,
            "https://hn.algolia.com/api/v1/search",
            query=q,
            tags="story" if key == "hn" else "job",
            numericFilters=f"created_at_i>={start}",
            hitsPerPage=35,
        )
        for r in data["hits"]:
            if str(r.get("objectID")).isdigit():
                add(
                    r.get("created_at_i"),
                    "https://news.ycombinator.com/item?id=" + str(r["objectID"]),
                    r.get("title"),
                    r.get("story_text"),
                    r.get("points"),
                    r.get("num_comments"),
                )
    elif key == "github":
        data = await _read(
            net,
            "https://api.github.com/search/issues",
            q='"' + q.replace('"', " ") + '" in:title is:issue created:>=' + _iso(start)[:10],
            sort="comments",
            per_page=30,
        )
        for r in data["items"]:
            add(
                r.get("created_at"),
                r.get("html_url"),
                r.get("title"),
                r.get("body"),
                (r.get("reactions") or {}).get("total_count"),
                r.get("comments"),
                "реакции",
            )
    elif key == "bluesky":
        data = await _read(
            net,
            "https://public.api.bsky.app/xrpc/app.bsky.feed.searchPosts",
            q=q,
            since=_iso(start),
            limit=30,
            sort="top",
        )
        for r in data["posts"]:
            text = r["record"]["text"]
            add(
                r["record"]["createdAt"],
                "https://bsky.app/profile/" + r["author"]["handle"] + "/post/" + r["uri"].split("/")[-1],
                text[:100],
                text[100:],
                r.get("likeCount"),
                r.get("replyCount"),
                "лайки",
            )
    elif key == "stack":
        from html import unescape

        data = await _read(
            net,
            "https://api.stackexchange.com/2.3/search/advanced",
            q=q,
            fromdate=start,
            site="stackoverflow",
            sort="votes",
            pagesize=30,
        )
        for r in data["items"]:
            add(
                r["creation_date"],
                r["link"],
                unescape(r["title"]),
                " ".join(r["tags"]),
                r["score"],
                r["answer_count"],
                "голоса",
            )
    elif key == "reddit":
        data = await _read(
            net, "https://www.reddit.com/search.json", q=q, sort="top", t="month", limit=30, raw_json=1
        )
        for item in data["data"]["children"]:
            r = item["data"]
            if re.fullmatch(r"[a-z0-9]{3,12}", str(r.get("id", ""))):
                add(
                    r["created_utc"],
                    "https://www.reddit.com/comments/" + r["id"] + "/",
                    r["title"],
                    r.get("selftext"),
                    r["score"],
                    r["num_comments"],
                    "рейтинг",
                )
        if rows:
            best = max(rows, key=lambda row: row["score"])
            try:
                thread = await _read(net, best["url"] + ".json", limit=5, sort="top", raw_json=1)
                comments = [c["data"] for c in thread[1]["data"]["children"] if c.get("kind") == "t1"]
                best["quotes"] = [
                    dict(text=compact(c["body"], 320), score=_num(c.get("score")))
                    for c in sorted(comments, key=lambda c: _num(c.get("score")), reverse=True)
                    if c.get("body") and start <= _stamp(c.get("created_utc")) <= end
                ][:3]
            except (Problem, ValueError, TypeError, KeyError, IndexError):
                best["commentError"] = True
    elif key == "dev":
        if not re.fullmatch(r"[a-zA-Z0-9_+#-]{2,40}",q):
            raise Problem("Для DEV введите один тег, например python или javascript.")
        data=await _read(net,"https://dev.to/api/articles",tag=q.lower(),per_page=70)
        for x in data:
            add(x["published_at"],x["url"],x["title"],x.get("description"),x.get("positive_reactions_count"),x.get("comments_count"),"реакции")
    elif key == "openalex":
        data=await _read(net,"https://api.openalex.org/works",search=q,filter="from_publication_date:"+_iso(start)[:10]+",to_publication_date:"+_iso(end)[:10],sort="publication_date:desc",**{"per-page":30,"select":"id,doi,title,publication_date,cited_by_count,primary_location"})
        for x in data["results"]:
            source=((x.get("primary_location") or {}).get("source") or {}).get("display_name")
            add(x['publication_date']+'T00:00:00Z',x.get('doi') or x['id'],x['title'],source,x.get('cited_by_count'),unit="цитирования",dateOnly=True)
    elif key == "arxiv":
        from lxml import etree
        topic=" ".join(re.findall(r"[\w-]+",q))
        if not topic:raise Problem("Для arXiv нужны слова в запросе.")
        url="https://export.arxiv.org/api/query?"+urlencode(dict(search_query='all:"'+topic+'"',sortBy='submittedDate',sortOrder='descending',max_results=25))
        response=await net.read(url,origin_host='export.arxiv.org',limit=1500000)
        try:
            tree=etree.fromstring(response["body"],parser=etree.XMLParser(resolve_entities=False,no_network=True,load_dtd=False))
        except etree.XMLSyntaxError:raise Problem("arXiv не вернул ленту Atom.") from None
        if tree.tag!='{http://www.w3.org/2005/Atom}feed':raise Problem("Неожиданный ответ arXiv.")
        for x in tree.findall('{*}entry'):
            ref=x.findtext('{*}id') or ''
            if not re.match(r'^https?://arxiv\.org/abs/',ref):continue
            add(x.findtext('{*}published'),ref.replace('http:','https:',1),x.findtext('{*}title'),x.findtext('{*}summary'),unit='препринт')

    elif key == "market":
        data = await _read(net, "https://gamma-api.polymarket.com/public-search", q=q, limit_per_type=12)
        for event in data.get("events") or []:
            for m in (event.get("markets") or [])[:12]:
                if m.get("closed") or not m.get("active"):
                    continue
                try:
                    labels, prices = m["outcomes"], m["outcomePrices"]
                    if isinstance(labels, str):
                        labels = json.loads(labels)
                    if isinstance(prices, str):
                        prices = json.loads(prices)
                    if len(labels) != 2 or not 0 <= float(prices[0]) <= 1:
                        continue
                    value = f"{compact(labels[0], 50)} · {100 * float(prices[0]):.1f}%"
                except (KeyError, ValueError, TypeError, IndexError):
                    continue
                add(
                    m.get("createdAt"),
                    "https://polymarket.com/event/" + event["slug"] + "/" + m["slug"],
                    m.get("question"),
                    value,
                    unit="цена исхода",
                )
    return sorted(rows, key=lambda r: (r["score"] + r["replies"], r["date"]), reverse=True)[:10]


_slots = asyncio.Semaphore(2)
last_status = {}


async def report(net, query, now=None):
    end = int(datetime.now(timezone.utc).timestamp()) if now is None else now
    if query.until is not None:
        if not end - 86400 <= query.until <= end:
            raise Problem("Период устарел. Запустите новый поиск.")
        end = query.until
    start = end - query.days * 86400

    async def one(key):
        section = dict(key=key, name=PROVIDERS[key], items=[], error="")
        try:
            for attempt in range(2):
                try:
                    try:
                        section["items"] = await asyncio.wait_for(
                            _source(net, key, query.topic, start, end), timeout=18
                        )
                    except Problem as err:
                        if (not query.alternate or key not in ("reddit","bluesky")
                                or not re.search(r"HTTP 403\b",str(err)) or "прокси" in str(err).lower()):
                            raise
                        method,label=(("reddit_links","Reddit · ссылки в Hacker News")
                                      if key=="reddit" else ("authors","Bluesky · ленты найденных авторов"))
                        section["directError"]="HTTP 403"
                        section["name"]=label
                        section["items"]=await asyncio.wait_for(
                            _source(net,method,query.topic,start,end),timeout=18)
                        section["note"]=("Сайт отклонил анонимный поиск. Даты и оценки относятся к Hacker News."
                                         if key=="reddit" else "Поиск постов недоступен. Запрос использован для поиска авторов. Показаны их сообщения за период.")
                    break
                except (TimeoutError, OSError, Problem) as exc:
                    if attempt or section.get("directError") or (isinstance(exc, Problem) and not re.search(r"\b50[234]\b", str(exc))):
                        raise
                    await asyncio.sleep(0.4)
        except Problem as e:
            section["error"] = str(e)
        except (TimeoutError, OSError):
            section["error"] = "Источник не ответил вовремя."
        except (ValueError, TypeError, KeyError, IndexError, AttributeError, RecursionError):
            section["error"] = "Формат ответа не распознан."
        last_status[key] = dict(ok=not (section["error"] or section.get("directError")), time=int(datetime.now(timezone.utc).timestamp()))
        return section

    async with _slots:
        sections = await asyncio.gather(*(one(k) for k in query.sources))
    return dict(
        topic=query.topic,
        start=_iso(start),
        end=_iso(end),
        sections=sections,
        total=sum(len(s["items"]) for s in sections),
    )
