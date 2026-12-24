"""Device-bound Telegram Web viewer with an explicit, single-channel reading grant."""
import asyncio
import base64
import hashlib
import json
import os
from pathlib import Path
import secrets
import shutil
import time

import re
from channel93 import Study, ERRORS
from urllib.parse import urlsplit

from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import ec, utils
from fastapi import APIRouter, HTTPException, Request
from cloud_guard import chromium_env
from playwright.async_api import async_playwright, Error as BrowserError

URL = "https://web.telegram.org/a/"
router = APIRouter(prefix="/agent/api/personal/telegram")
IDLE = 300
MAX_PROFILES = 4
MAX_OPEN = 2


def allowed(url, document=False):
    try:
        parts = urlsplit(url)
        host = parts.hostname or ""
        return (parts.scheme == "https" and not parts.username and not parts.password
                and parts.port in (None,443) and (host == "web.telegram.org"
                or (not document and host.endswith(".telegram.org"))))
    except ValueError:
        return False


async def restrict(route):
    req = route.request
    if not allowed(req.url, req.resource_type == "document"):
        return await route.abort()
    await route.continue_()


# Use the visible Web A search interface only. Never read the ordinary chat list.
DIRECTORY = r"""({pick, expand})=>{
 const visible=el=>el?.getClientRects().length && !el.closest('[hidden],[aria-hidden="true"]') &&
   getComputedStyle(el).visibility==='visible';
 if(location.origin!=='https://web.telegram.org'||location.pathname!=='/a/' ||
    visible(document.querySelector('.Auth')))return {error:true};
 const field=document.querySelector('#LeftColumn #LeftMainHeader #telegram-search-input');
 if(!visible(field)||field.value)return {error:true};
 const entries=[];
 for(const box of document.querySelectorAll('.LeftSearch .search-island.search-section')){
   const h=box.querySelector('h3.section-heading');
   if(!visible(h))continue;
   const copy=h.cloneNode(true);
   copy.querySelectorAll('.Link,button,a').forEach(el=>el.remove());
   const label=copy.textContent.replace(/\s+/g,' ').trim();
   if(!/^(мои каналы|каналы, на которые вы подписаны|my channels|channels you follow)$/i.test(label))continue;
   entries.push([box,h]);
 }
 if(entries.length!==1)return {};
 const [box,h]=entries[0], more=h.querySelector('.Link');
 if(visible(more)&&/^(show more|показать (ещ[её]|больше)|ещ[её])$/i.test(more.innerText.trim())){
   if(expand)more.click();
   return {expanding:true};
 }
 const items=new Map();
 for(const el of box.querySelectorAll('.search-result[data-testid^="search-chat-"]')){
   const peer=el.dataset.testid.match(/^search-chat-(-100[0-9]{5,15})$/)?.[1];
   const name=el.querySelector('.ChatInfo .fullName');
   if(!peer||!visible(name))continue;
   const title=name.innerText.replace(/\s+/g,' ').trim();
   if(!title||title.length>256)continue;
   if(pick && peer===pick.peer && title===pick.title){
     const button=el.querySelector('.ListItem-button')||el;
     if(!visible(button))return {error:true};
     button.click();return {opened:true};
   }
   items.set(peer,{peer,title});
 }
 return pick?{error:true}:{rows:[...items.values()]};
}"""


async def directory(page, pick=None):
    """Expand only the RU/EN My Channels section. Fail closed on UI changes."""
    error = HTTPException(409, 'Откройте список чатов, очистите поиск в Telegram и выберите «Каналы». '
                               'Если раздел «Мои каналы» не появился, откройте нужный канал вручную.')
    field = page.locator('#LeftColumn #LeftMainHeader #telegram-search-input')
    if not await field.is_visible() or await field.input_value(timeout=1200):
        raise error
    first = await page.evaluate(DIRECTORY, dict(expand=True, pick=pick))
    if first.get('error'):
        raise error
    if first.get('opened') or first.get('rows'):
        return first
    if not first.get('expanding'):
        try:
            await field.click(timeout=1800)
            tab = page.locator('.LeftSearch .left-search-tab-list').get_by_text(
                re.compile(r'^\s*(Каналы|Channels)\s*$', re.I))
            await tab.first.click(timeout=2400)
        except BrowserError:
            raise error from None
    expanded = bool(first.get('expanding'))
    for _ in range(18):
        await asyncio.sleep(.16)
        result = await page.evaluate(DIRECTORY, dict(expand=not expanded, pick=pick))
        if result.get('error'):
            break
        if result.get('opened') or result.get('rows'):
            return result
        expanded |= bool(result.get('expanding'))
    raise error


class Viewer:
    def __init__(self, ctx, page):
        self.ctx = ctx
        self.page = page
        self.last = time.monotonic()
        self.view = secrets.token_hex(16)
        self.study = None

    def revoke(self):
        if self.study:
            self.study.clear()
            self.study = None

    async def study_action(self, op, arg, infer):
        self.last = time.monotonic()
        if op == "studyCheck":
            self.revoke()
            info = await Study.read(self.page)
            self.study = Study(info["peer"], infer, info["title"])
            return dict(peer=self.study.peer, ticket=self.study.ticket, title=self.study.title, supportsAttachments=True)
        if not self.study or self.study.ticket != arg.get("ticket"):
            raise HTTPException(409, "Разрешение больше не действует.")
        if op == "studyStop":
            self.revoke()
            return {}
        try:
            return await self.study.perform(self.page, op, arg)
        except (BrowserError,TimeoutError):
            # A transient rendering error is not a channel change. Every subsequent
            # step revalidates channel, peer and content rights before reading.
            if self.study.expired():self.revoke()
            raise
        except HTTPException:
            if op in ("studyStep","studyBegin") or self.study.expired():
                self.revoke()
            raise

    @classmethod
    async def open(cls, driver, path, mobile):
        # Only Chromium owns the profile. Never import/export browser storage.
        ctx = await driver.chromium.launch_persistent_context(
            str(path.resolve()), executable_path=os.getenv("CHROME_PATH") or shutil.which("chromium"),
            env=chromium_env(), headless=True, accept_downloads=False, service_workers="block",
            viewport={"width": 414, "height": 780} if mobile else {"width": 1152, "height": 720},
            locale="ru-RU", permissions=[], handle_sigint=False, handle_sigterm=False,
            handle_sighup=False, args=["--disable-background-networking", "--disable-extensions",
                "--disable-sync", "--disable-breakpad", "--disable-dev-shm-usage",
                "--disk-cache-size=4194304", "--media-cache-size=2097152"])
        try:
            await ctx.route("**/*", restrict)
            page = ctx.pages[0] if ctx.pages else await ctx.new_page()
            for extra in ctx.pages[1:]:
                await extra.close()
            ctx.on("page", lambda p: asyncio.create_task(p.close()))
            page.set_default_timeout(8000)
            response = await page.goto(URL, wait_until="domcontentloaded", timeout=30000)
            if not response or not response.ok or not allowed(page.url, True):
                raise HTTPException(502, "Не удалось загрузить Telegram Web.")
            return cls(ctx, page)
        except BaseException:
            await ctx.close()
            raise

    async def perform(self, op, arg, infer=None):
        page = self.page
        if op.startswith("study"):
            return await self.study_action(op, arg, infer)
        if op != "frame":
            self.revoke()
        if not allowed(page.url, True):
            self.revoke()
            raise HTTPException(409, "Вкладка вышла за пределы Telegram. Закройте и откройте её снова.")
        self.last = time.monotonic()
        if op == "channels":
            return await directory(page)
        if op == "channelOpen":
            peer, title = arg.get("peer"), arg.get("title")
            if not isinstance(peer,str) or not re.fullmatch(r"-100[0-9]{5,15}",peer) or not isinstance(title,str) or not 1<=len(title)<=256:
                raise HTTPException(400,"Выберите канал из списка.")
            # Recheck the section, peer and name at click time, including after an account change.
            await directory(page, dict(peer=peer, title=title))
            for _ in range(25):
                await asyncio.sleep(.2)
                try:
                    await Study.read(page,peer,title=title)
                    return {"opened": True}
                except HTTPException as exc:
                    if exc.detail == ERRORS['protected']:
                        raise
            raise HTTPException(409,ERRORS['scope'])
        if op in ("tap", "wheel"):
            w,h = page.viewport_size["width"], page.viewport_size["height"]
            x,y = arg.get("x"),arg.get("y")
            if not all(type(n) in (float,int) and 0 <= n <= 1 for n in (x,y)):
                raise HTTPException(400, "Неверная точка.")
            await page.mouse.move(min(w-1, x*w), min(h-1, y*h))
            if op == "tap":
                await page.mouse.down()
                await page.mouse.up()
            else:
                dy=arg.get("dy")
                if type(dy) is not int or not -1400 <= dy <= 1400:
                    raise HTTPException(400, "Неверная прокрутка.")
                await page.mouse.wheel(0, dy)
        elif op == "press":
            key=arg.get("key")
            if key not in ("Enter","Escape","Backspace","Tab","ArrowUp","ArrowDown","ArrowLeft","ArrowRight","Delete"):
                raise HTTPException(400, "Клавиша недоступна.")
            await page.keyboard.press(key)
        elif op == "type":
            text = arg.get("text")
            if not isinstance(text,str) or not 1 <= len(text) <= 256 or any(ord(c)<32 for c in text):
                raise HTTPException(400, "Недопустимый ввод.")
            await page.keyboard.insert_text(text)
        elif op in ("back","forward"):
            action=page.go_back if op=="back" else page.go_forward
            await action(wait_until="domcontentloaded",timeout=12000)
            if not allowed(page.url,True):
                await page.goto(URL,wait_until="domcontentloaded",timeout=30000)
        elif op == "reload":
            await page.goto(URL,wait_until="domcontentloaded",timeout=30000)
        elif op == "frame":
            # Returned only to the signing device. No page text, screenshots or actions in history.
            frame = await page.screenshot(type="jpeg", quality=76, timeout=8000)
            digest=hashlib.sha256(frame).hexdigest()
            try:
                state=(await Study.read(page,mode='status'))['state']
            except BrowserError:
                state='loading'
            if arg.get("known")==digest:
                return {"unchanged":True,"state":state}
            return {"frame":base64.b64encode(frame).decode("ascii"),"digest":digest,"state":state}
        else:
            raise HTTPException(400, "Действие недоступно.")
        return {}


class PrivateBrowser:
    def __init__(self, root):
        self.root=Path(root)
        self.driver=None
        self.live={}
        self.infer=None
        self.lock=asyncio.Lock()
        self.challenges={}

    def challenge(self):
        now=time.monotonic()
        self.challenges={c:t for c,t in self.challenges.items() if t>now}
        if len(self.challenges)>=512:
            raise HTTPException(429, "Подождите минуту и повторите вход.")
        value=secrets.token_hex(24)
        self.challenges[value]=now+60
        return value

    def verify(self, payload):
        # Sign exact UTF-8 bytes, including the operation and one-time server challenge.
        try:
            pub=bytes.fromhex(payload["device"])
            sig=bytes.fromhex(payload["proof"])
            raw=payload["request"]
            if len(pub)!=65 or pub[0]!=4 or len(sig)!=64 or not isinstance(raw,str):
                raise ValueError()
            key=ec.EllipticCurvePublicKey.from_encoded_point(ec.SECP256R1(),pub)
            der=utils.encode_dss_signature(int.from_bytes(sig[:32],"big"),int.from_bytes(sig[32:],"big"))
            key.verify(der,raw.encode(),ec.ECDSA(hashes.SHA256()))
            nonce,op,arg=json.loads(raw)
            if not isinstance(nonce,str) or not isinstance(op,str) or not isinstance(arg,dict):
                raise ValueError()
            if self.challenges.pop(nonce,0)<=time.monotonic():
                raise HTTPException(409,"Запрос истёк.")
            return hashlib.sha256(pub).hexdigest(),op,arg
        except (InvalidSignature, ValueError, KeyError, TypeError, RecursionError):
            raise HTTPException(403,"Запрос не подтверждён этим устройством.") from None

    async def stop(self, ident):
        viewer=self.live.pop(ident,None)
        if viewer:
            viewer.revoke()
            try:
                await viewer.ctx.close()
            except BrowserError:
                pass

    async def background_step(self):
        """One small, rights-checked read per device. Do not mint or extend grants here."""
        import app
        for ident in list(self.live):
            async with self.lock:
                viewer = self.live.get(ident)
                study = viewer and viewer.study
                if not study or not study.background_end:
                    continue
                if study.expired() or viewer.page.is_closed():
                    viewer.revoke()
                    continue
                if study.task and not study.task.done():
                    continue
                if not study.watch["busy"] and time.monotonic() < study.watch_due:
                    continue
                try:
                    item = app.get("shelf", study.knowledge["id"], False)
                    if not item or item.get("trashed") or study.knowledge.get("error"):
                        study.stop_watch("Сохранение недоступно. Фоновая проверка остановлена.")
                        continue
                    await asyncio.wait_for(study.poll_news(viewer.page), timeout=6)
                    if study.knowledge.get("error"):
                        study.stop_watch("Не удалось обновить карточку. Проверьте место на полке.")
                except Exception:
                    # A failure on one page must never terminate housekeeping for other devices.
                    study.stop_watch("Не удалось проверить канал. Откройте Telegram и повторите.")
                if study.expired():
                    viewer.revoke()

    async def cleanup(self, shutdown=False):
        async with self.lock:
            for ident,v in list(self.live.items()):
                if v.study and v.study.expired():
                    v.revoke()
                if shutdown or (not v.study and time.monotonic()-v.last>IDLE) or v.page.is_closed():
                    await self.stop(ident)
            if self.driver and not self.live:
                current,self.driver=self.driver,None
                await current.stop()

    async def handle(self, payload):
        ident,op,arg=self.verify(payload)
        async with self.lock:
            path=self.root/ident
            if self.root.is_symlink() or path.is_symlink():
                raise HTTPException(409,"Хранилище профилей недоступно.")
            viewer=self.live.get(ident)
            if op=="open":
                if viewer and viewer.page.is_closed():
                    await self.stop(ident)
                    viewer=None
                if not viewer:
                    self.root.mkdir(parents=True, mode=0o700, exist_ok=True)
                    if len(self.live)>=MAX_OPEN:
                        raise HTTPException(429,"Закройте одну личную вкладку и повторите.")
                    if not path.exists() and len(list(self.root.iterdir()))>=MAX_PROFILES:
                        raise HTTPException(429,"Достигнут лимит личных профилей на сервере.")
                    if shutil.disk_usage(self.root).free<60*1024**2:
                        raise HTTPException(507,"Недостаточно места для профиля Chromium.")
                    path.mkdir(mode=0o700,exist_ok=True)
                    if self.driver is None:
                        self.driver=await async_playwright().start()
                    viewer=await Viewer.open(self.driver,path,arg.get("mobile") is True)
                    self.live[ident]=viewer
                viewer.last=time.monotonic()
                viewer.view=secrets.token_hex(16)
                result={"view":viewer.view}
                study = viewer.study
                if study and study.background():
                    # Only the original signing device can reattach. Invalidate the old view.
                    study.ticket=secrets.token_hex(16)
                    result["background"] = dict(ticket=study.ticket, title=study.title,
                                                pauseMinutes=study.lease//60)
                else:
                    viewer.revoke()
            elif op=="forget" and arg.get("confirm") is True:
                await self.stop(ident)
                if path.exists():
                    await asyncio.to_thread(shutil.rmtree,path)
                result={"removed":True}
            elif not viewer or arg.get("view")!=viewer.view:
                raise HTTPException(410,"Личная вкладка закрыта или открыта в другом окне. Откройте её повторно.")
            elif op=="close":
                await self.stop(ident)
                result={}
            else:
                result=await viewer.perform(op,arg,self.infer)
        return {**result,"nonce":self.challenge()}


personal=PrivateBrowser(Path(os.getenv("MANGO_DB",Path(__file__).resolve().parent/"data"/"mango.sqlite")).parent/"personal-telegram-v1")


@router.post("/challenge")
async def challenge():
    return {"nonce": personal.challenge()}


@router.post("/view")
async def view(req:Request):
    body=await req.body()
    if len(body)>6144:
        raise HTTPException(413,"Слишком большой запрос.")
    try:
        data=json.loads(body)
    except (ValueError, RecursionError):
        raise HTTPException(400,"Неверный запрос.") from None
    try:
        return await personal.handle(data)
    except (BrowserError,OSError,RuntimeError,TimeoutError):
        raise HTTPException(502,"Сбой загрузки личной вкладки. Закройте и откройте её снова.") from None


async def housekeeping():
    cleanup_due = time.monotonic() + 30
    while True:
        active = any(v.study and v.study.background_end for v in personal.live.values())
        await asyncio.sleep(1 if active else 5)
        if active:
            await personal.background_step()
        if time.monotonic() >= cleanup_due:
            await personal.cleanup()
            cleanup_due = time.monotonic() + 30
