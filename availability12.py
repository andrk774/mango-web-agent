"""Minute samples from the local API, plus explicit anonymous integration checks."""
import asyncio
from contextlib import closing
import json
import re
import sqlite3
import time
from urllib.parse import urlsplit

from fastapi import APIRouter, Request
from pydantic import BaseModel, ConfigDict, StrictBool

from net import Problem
from media12 import canonical, index_url, SKY

router = APIRouter(prefix="/agent/api/plugins/control")
MINUTES = 24 * 60


class Journal:
    """Store observations separately so that idle probes never churn user backups."""

    def __init__(self, database, check):
        self.path = database.with_name(database.name + ".availability.sqlite")
        self.check = check
        self.error = False
        self.started = int(time.time())

    def record(self, minute, ok):
        with closing(sqlite3.connect(self.path, timeout=1)) as db, db:
            db.execute("CREATE TABLE IF NOT EXISTS samples (minute INTEGER PRIMARY KEY, ok INTEGER)")
            db.execute("DELETE FROM samples WHERE minute <= ? OR minute > ?", (minute-MINUTES, minute))
            # Never hide an observed failure behind a successful retry in the same minute.
            db.execute("INSERT INTO samples VALUES (?, ?) ON CONFLICT(minute) DO UPDATE "
                       "SET ok=min(samples.ok, excluded.ok)", (minute, int(ok)))

    def summary(self, now):
        end = now // 60
        start = end - MINUTES + 1
        rows = []
        if self.path.is_file():
            with closing(sqlite3.connect(self.path, timeout=1)) as db:
                rows = db.execute("SELECT minute, ok FROM samples WHERE minute BETWEEN ? AND ? "
                                  "ORDER BY minute", (start, end)).fetchall()
        hours = [dict(ok=0, failed=0) for _ in range(24)]
        for minute, ok in rows:
            hours[(minute-start)//60]["ok" if ok else "failed"] += 1
        return dict(start=start*60, end=end*60, started=self.started, hours=hours,
                    last=rows[-1][0]*60 if rows else None, error=self.error,
                    ok=sum(h["ok"] for h in hours), failed=sum(h["failed"] for h in hours),
                    missing=MINUTES-len(rows))

    async def run(self):
        # Wait for the ASGI listener before the first request. Missed minutes
        # stay unknown after sleep, process failure, or a clock change.
        await asyncio.sleep(1)
        while True:
            try:
                ok = await asyncio.to_thread(self.check)
            except (OSError, ValueError):
                ok = False
            try:
                await asyncio.to_thread(self.record, int(time.time())//60, ok)
                self.error = False
            except (sqlite3.Error, OSError):
                self.error = True
            await asyncio.sleep(61 - time.time() % 60)


# No account traffic, secrets, browser state, or user-provided targets.
SERVICES = {
    "telegram": ("Telegram Web", "https://web.telegram.org/a/", b"telegram"),
    "google": ("Google · вход", "https://accounts.google.com/.well-known/openid-configuration", b"issuer"),
    "youtube": ("YouTube · сайт", "https://www.youtube.com/", b"youtube"),
    "youtube_links": ("YouTube · ссылки в Hacker News", index_url("youtube", limit=10), b"hits"),
    "youtube_api": ("YouTube · описание API", "https://www.googleapis.com/discovery/v1/apis/youtube/v3/rest", b"youtube"),
    "photos": ("Google Фото · сайт", "https://www.google.com/photos/about/", b"photos"),
    "picker": ("Google Фото · описание Picker API", "https://photospicker.googleapis.com/$discovery/rest?version=v1", b"photospicker"),
    "github": ("GitHub API", "https://api.github.com/repos/andrk774/mango-web-agent", b"mango-web-agent"),
    "mozg": ("Mozg AI · страница чата", "https://app.mozg.world/chat", b"mozg"),
    "tripo": ("Tripo · сайт", "https://www.tripo3d.ai/ru", b"tripo"),
    "reddit_links": ("Reddit · ссылки в Hacker News", index_url("reddit", limit=10), b"hits"),
    "reddit": ("Reddit · анонимный поиск", "https://www.reddit.com/search.json?q=Python&limit=1", b"listing"),
    "bluesky_feed": ("Bluesky · публикации @bsky.app", SKY + "app.bsky.feed.getAuthorFeed?actor=bsky.app&limit=3", b"feed"),
    "bluesky": ("Bluesky · поиск публикаций", "https://public.api.bsky.app/xrpc/app.bsky.feed.searchPosts?q=Python&limit=1", b"posts"),
}


def matches(key, body, marker):
    if key in {"telegram", "youtube", "photos", "tripo", "mozg"}:
        return marker in body.lower() and b"<html" in body.lower()
    try:
        data = json.loads(body)
    except (ValueError, RecursionError, UnicodeError):
        return False
    if not isinstance(data, dict):
        return False
    if key in ("youtube_links", "reddit_links"):
        hits = data.get("hits")
        return isinstance(hits, list) and any(
            isinstance(item, dict) and canonical(key.split("_")[0], item.get("url"))
            for item in hits[:10])
    if key == "bluesky_feed":
        feed = data.get("feed")
        return isinstance(feed, list) and any(
            isinstance(item, dict) and isinstance(item.get("post"), dict) and item["post"].get("uri")
            for item in feed[:3])
    if key == "picker":
        resources = data.get("resources")
        return (data.get("name") == "photospicker" and data.get("version") == "v1"
                and isinstance(resources, dict) and {"sessions", "mediaItems"} <= resources.keys())
    return {
        "google": data.get("issuer") == "https://accounts.google.com",
        "youtube_api": data.get("name") == "youtube" and data.get("version") == "v3",
        "github": data.get("full_name") == "andrk774/mango-web-agent",
        "reddit": data.get("kind") == "Listing",
        "bluesky": isinstance(data.get("posts"), list),
    }.get(key, False)


async def probe(reader, key):
    name, url, marker = SERVICES[key]
    code, state = None, "network"
    try:
        page = await asyncio.wait_for(
            reader.read(url, limit=3500000, origin_host=urlsplit(url).hostname), timeout=9
        )
        code = page["status"]
        state = "ok" if code == 200 and matches(key, page["body"], marker) else "unexpected"
    except Problem as exc:
        msg = str(exc)
        found = re.search(r"HTTP (\d{3})\b", msg)
        if found:
            code = int(found[1])
            state = "proxy" if "прокси" in msg.lower() else "http"
        elif "частоту" in msg:
            code, state = 429, "http"
        elif "разрешённый список" in msg or "VPN" in msg or "туннель" in msg:
            state = "policy"
        elif "Переход" in msg:
            state = "redirect"
    except (TimeoutError, OSError, RuntimeError):
        pass
    return dict(key=key, name=name, code=code, state=state)


class Checks:
    def __init__(self):
        self.lock = asyncio.Lock()
        self.checked = 0
        self.data = None
        self.video_lock = asyncio.Lock()
        self.video_result = None

    async def youtube_site(self, net):
        """Only check the public homepage, never a user's query, video or account."""
        async with self.video_lock:
            reader = net.reader
            route = (reader, tuple(net.allowed))
            now = time.monotonic()
            if self.data and self.route == route and now - self.checked < 60:
                return next(row for row in self.data["services"] if row["key"] == "youtube")
            if self.video_result:
                previous, stamp, row = self.video_result
                if previous == route and now - stamp < 60:
                    return row
            row = await probe(reader, "youtube")
            if net.reader is not reader or tuple(net.allowed) != route[1]:
                raise Problem("Маршрут изменился. Откройте YouTube снова.")
            self.video_result = (route, time.monotonic(), row)
            return row

    async def run(self, net):
        async with self.lock:
            reader = net.reader
            route = (reader, tuple(net.allowed))
            if self.data and self.route == route and time.monotonic() - self.checked < 60:
                return self.data
            rows = await asyncio.gather(*(probe(reader, key) for key in SERVICES))
            if net.reader is not reader or tuple(net.allowed) != route[1]:
                raise Problem("Маршрут изменился. Запустите проверку ещё раз.")
            self.data = dict(checked=int(time.time()), services=rows)
            self.route = route
            self.checked = time.monotonic()
            return self.data


class Consent(BaseModel):
    model_config = ConfigDict(extra="forbid")
    confirm: StrictBool


@router.post("/youtube-site")
async def youtube_site(request: Request):
    import app
    return await request.app.state.public_checks.youtube_site(app.net)


@router.post("/connections")
async def connections(req: Consent, request: Request):
    import app
    if not req.confirm:
        raise Problem("Подтвердите проверку соединений.")
    return await request.app.state.public_checks.run(app.net)


@router.get("/availability")
async def availability(request: Request):
    state = request.app.state
    backup = getattr(state, "cloud_backup", None)
    result = dict(
        saved=backup.get("saved") if backup else None,
        backup="off" if not backup else "error" if backup.get("error") else
               "saved" if backup.get("saved") else "pending",
        mode=getattr(state, "runtime_mode", "manual"),
        journal=None, error=False,
    )
    if state.journal:
        try:
            result["journal"] = await asyncio.to_thread(state.journal.summary, int(time.time()))
        except (sqlite3.Error, OSError):
            result["error"] = True
    return result
