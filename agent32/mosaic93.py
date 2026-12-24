"""Mango mosaic. Only public reader pages enter this registry, never personal viewers."""

import asyncio
import base64
import hashlib
import io
import time
from typing import Literal

from fastapi import APIRouter
from PIL import Image
from playwright.async_api import Error as BrowserError
from pydantic import BaseModel, ConfigDict, Field

from net import Problem, norm
from urllib.parse import urlsplit

MAX_TABS = 25
SIZES = {
    "desktop": (1180, 740),
    "laptop": (1440, 900),
    "tablet": (820, 1080),
    "phone": (390, 780),
}
render_slots = asyncio.Semaphore(2)


class PublicPool:
    """One in-memory partition per public container. Last close disposes of site data."""

    def __init__(self):
        self.groups = {}
        self.lock = asyncio.Lock()

    async def add(self, tab, options):
        group = tab.cmd.container
        async with self.lock:
            ctx = self.groups.get(group)
            if ctx is None or ctx.browser != tab.b.engine:
                ctx = await tab.b.engine.new_context(**options)
                try:
                    # Only pages registered below have a public reader route. Block popups.
                    await ctx.route("**/*", lambda route: route.abort())
                    await ctx.route_web_socket("**/*", lambda ws: ws.close())

                    async def reject_popup(page):
                        try:
                            if await page.opener():
                                await page.close()
                        except BrowserError:
                            pass

                    ctx.on("page", reject_popup)
                    self.groups[group] = ctx
                except BaseException:
                    await ctx.close()
                    raise
            tab.ctx = ctx
            tab.p = await ctx.new_page()
            await tab.p.route("**/*", tab.route)

    async def release(self, tab):
        async with self.lock:
            ctx = tab.ctx
            try:
                if hasattr(tab, "p"):
                    await tab.p.close()
            finally:
                if not ctx.pages:
                    if self.groups.get(tab.cmd.container) is ctx:
                        self.groups.pop(tab.cmd.container)
                    await ctx.close()


def size(name):
    w, h = SIZES[name]
    return {"width": w, "height": h}


async def freeze(tab, value):
    if value == getattr(tab, "frozen", False):
        return
    if not hasattr(tab, "lifecycle"):
        tab.lifecycle = await tab.ctx.new_cdp_session(tab.p)
    await tab.lifecycle.send(
        "Page.setWebLifecycleState", {"state": "frozen" if value else "active"}
    )
    tab.frozen = value


async def wake(tab):
    if getattr(tab, "frozen", False):
        await freeze(tab, False)
        tab.last = time.time()


def thumbnail(raw):
    with Image.open(io.BytesIO(raw)) as im:
        im.thumbnail((456, 320), Image.Resampling.BILINEAR)
        out = io.BytesIO()
        im.save(out, format="JPEG", quality=64)
        return out.getvalue()


# Exclude editable text and form values. Only a digest leaves the server unless
# the user requests a preview of a comparison.
READ_TEXT = """() => {
    const node = document.body.cloneNode(true);
    node.querySelectorAll('script,style,noscript,svg,canvas,template,form,input,textarea,select,option,[contenteditable],[hidden],[aria-hidden=true]').forEach(n=>n.remove());
    return (node.textContent||'').slice(0,96000).replace(/\\s+/g,' ').trim();
}"""


class Tile(BaseModel):
    model_config = ConfigDict(extra="forbid")
    op: Literal[
        "frame", "pause", "resume", "resize", "read", "reload", "ocr", "links", "seo"
    ] = "frame"
    layout: Literal["phone", "tablet", "desktop", "laptop"] = "desktop"
    known: str = Field("", max_length=32)
    focus: bool = False
    watch: bool = True


def routes(app):
    router = APIRouter(prefix="/agent/api/mosaic")

    @router.get("")
    async def listing():
        items = []
        for key, tab in list(app.tabs.items()):
            if key not in app.screens or key in app.workers:
                continue
            snap = app.screens[key]
            items.append(
                dict(
                    id=key,
                    url=tab.url,
                    title=snap["title"][:180],
                    container=tab.cmd.container,
                    layout=tab.layout,
                    paused=getattr(tab, "frozen", False),
                )
            )
        return {"items": items, "limit": MAX_TABS, "boot": app.daily94.BOOT}

    @router.post("/{key}")
    async def update(key: str, req: Tile):
        tab = app.tabs.get(key)
        if not tab or key in app.workers or key not in app.screens:
            raise Problem("Вкладка уже закрыта. Обновите список.")
        async with render_slots, tab.lock:
            if app.tabs.get(key) is not tab:
                raise Problem("Вкладка закрыта.")
            # A passive thumbnail may share the same queue as the live feed.
            # User actions wait for it under tab.lock, without replaying the action.
            if req.op == "frame":
                tab.streaming = True
            try:
                async with asyncio.timeout(30):
                    if req.op == "pause":
                        await freeze(tab, True)
                    elif req.op in ("resume", "reload", "resize"):
                        await wake(tab)
                    if req.op != "frame" or req.focus:
                        tab.last = time.time()
                    if req.op == "resize":
                        await tab.p.set_viewport_size(size(req.layout))
                        tab.layout = req.layout
                    if req.op == "reload":
                        tab.count = tab.total = 0
                        tab.error = ""
                        await tab.p.reload(wait_until="domcontentloaded", timeout=21000)
                        if tab.error:
                            raise Problem(tab.error)
                    paused = getattr(tab, "frozen", False)
                    if req.op == "pause":
                        return {"paused": True}
                    if paused:
                        if req.op in ("read", "ocr", "seo", "links"):
                            raise Problem("Сначала возобновите вкладку.")
                        snap = app.screens[key]
                        raw = base64.b64decode(snap["image"])
                        digest = ""
                    else:
                        if req.op == "ocr":
                            import documents

                            raw = await tab.p.screenshot(
                                type="jpeg",
                                quality=87,
                                timeout=6500,
                                mask=[
                                    tab.p.locator(
                                        "input,textarea,select,[contenteditable]"
                                    )
                                ],
                            )
                            text = await asyncio.to_thread(documents.ocr, raw)
                            if not text:
                                raise Problem("Не удалось распознать текст на снимке.")
                            return {
                                "text": text[:6000],
                                "title": (await tab.p.title())[:140],
                            }
                        if req.op in ("links", "seo"):
                            doc = await tab.extract()
                            if req.op == "seo":
                                text = "\n".join(
                                    f"{k}: {doc.get(k, '')}"
                                    for k in (
                                        "title",
                                        "description",
                                        "heading",
                                        "lang",
                                        "published",
                                        "author",
                                    )
                                )
                            else:
                                rows = []
                                for link in doc.get("links", [])[:100]:
                                    url = norm(link.get("url", ""))
                                    if url:
                                        rows.append(
                                            link["title"][:120]
                                            + " — "
                                            + urlsplit(url)
                                            ._replace(query="", fragment="")
                                            .geturl()
                                        )
                                text = (
                                    "\n".join(rows) or "Нет доступных публичных ссылок"
                                )
                            return {"text": text[:6000], "title": doc["title"][:140]}
                        text = await tab.p.evaluate(READ_TEXT) if req.watch or req.op == 'read' else ''
                        if req.op == "read":
                            return {
                                "text": text[:6000],
                                "title": (await tab.p.title())[:140],
                            }
                        digest = hashlib.sha256(text.encode()).hexdigest()[:24] if req.watch else ''
                        if req.op in ("resize", "reload", "resume"):
                            snap = await tab.snap(live=True)
                            app.screens[key] = snap
                            raw = base64.b64decode(snap["image"])
                        else:
                            raw = await tab.p.screenshot(
                                type="jpeg", quality=55, timeout=5000
                            )
                            snap = {
                                "title": (await tab.p.title())[:180],
                                "url": tab.url,
                            }
                    if not req.focus:
                        raw = await asyncio.to_thread(thumbnail, raw)
                    picture = hashlib.sha256(raw).hexdigest()[:24]
                    if app.tabs.get(key) is not tab:
                        raise Problem("Вкладка закрыта.")
                    return dict(
                        title=snap["title"][:180],
                        url=snap["url"],
                        paused=paused,
                        layout=tab.layout,
                        hash=picture,
                        digest=digest,
                        image=""
                        if picture == req.known
                        else base64.b64encode(raw).decode("ascii"),
                    )
            except (BrowserError, TimeoutError):
                raise Problem(
                    tab.error or "Не удалось обновить вкладку. Повторите действие."
                ) from None
            finally:
                if req.op == "frame":
                    tab.streaming = False

    return router
