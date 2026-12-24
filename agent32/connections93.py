"""Personal connections. One process, per-tab capabilities, no provider credentials on disk."""
import asyncio
import base64
import hashlib
import html
import json
import os
import re
import secrets
import stat
from pathlib import Path
import time
from dataclasses import dataclass, field
from datetime import datetime, timezone
from email.message import EmailMessage
from urllib.parse import quote, urlencode, urlsplit
from urllib.request import getproxies

import aiohttp
from fastapi import APIRouter, Request

from net import Problem

router = APIRouter(prefix="/agent/api/integrations/connect")
GOOGLE = "https://www.googleapis.com/auth/"
SCOPES = {
    "drive": "drive.file",
    "catalog": "drive.metadata.readonly",
    "sheets": "spreadsheets",
    "gmail": "gmail.send",
    "calendar": "calendar.events.readonly",
    "photos": "photospicker.mediaitems.readonly",
    "youtube": "youtube.readonly",
}
GITHUB = "https://api.github.com"
PICKER = "https://photospicker.googleapis.com/v1"
SHEETS = "https://sheets.googleapis.com/v4/spreadsheets/"
PROVIDERS = {"telegram", "google", "github"}
TTL = 3600
MAX_BYTES = 2_500_000


@dataclass(repr=False)
class Account:
    token: str
    label: str
    until: float
    chat: str = ""
    scopes: list = field(default_factory=list)
    picker: str = ""
    photo_page: str = ""
    images: dict = field(default_factory=dict)
    listener: asyncio.Task | None = None
    note: str = ""
    alias: str = ""


@dataclass(repr=False)
class Tab:
    accounts: dict = field(default_factory=dict)
    drafts: dict = field(default_factory=dict)
    oauth: dict = field(default_factory=dict)
    busy: set = field(default_factory=set)
    touched: float = field(default_factory=time.monotonic)


tabs = {}


def close_account(tab, provider):
    old = tab.accounts.pop(provider, None)
    if old and old.listener:
        old.listener.cancel()
    for key, data in list(tab.drafts.items()):
        if data[1] == provider:
            del tab.drafts[key]
    if provider == "google":
        tab.oauth.clear()


def sweep():
    now = time.monotonic()
    for key, tab in list(tabs.items()):
        for provider, account in list(tab.accounts.items()):
            if account.until <= now:
                close_account(tab, provider)
        if tab.oauth.get("until", 0) <= now:
            tab.oauth.clear()
        for ticket, draft in list(tab.drafts.items()):
            if draft[0] <= now:
                del tab.drafts[ticket]
        if not tab.busy and not tab.accounts and not tab.oauth and tab.touched < now - 60:
            del tabs[key]


async def housekeeping():
    try:
        while True:
            await asyncio.sleep(15)
            sweep()
    finally:
        tasks = []
        for tab in tabs.values():
            for c in tab.accounts.values():
                if c.listener:
                    c.listener.cancel()
                    tasks.append(c.listener)
        tabs.clear()
        await asyncio.gather(*tasks, return_exceptions=True)


def connection(tab, provider):
    c = tab.accounts.get(provider)
    if not c or c.until <= time.monotonic():
        raise Problem("Подключите сервис заново. Срок подключения мог истечь.")
    return c


def string(d, key, limit, required=True):
    v = d.get(key, "")
    if not isinstance(v, str) or len(v) > limit or (required and not v.strip()):
        raise Problem("Заполните поле «" + key + "» (до " + str(limit) + " символов).")
    return v.strip()


def checked(value, pat, message):
    if not isinstance(value, str) or not re.fullmatch(pat, value):
        raise Problem(message)
    return value


def credential(value):
    return checked(value, r"[!-~]{8,4096}", "Нужен действующий токен без пробелов.")


async def remote(url, token="", method="GET", *, image=False, **kwargs):
    """Call only provider endpoints constructed below. Never forward credentials on redirects."""
    import app
    host = urlsplit(url).hostname
    if app.net.allowed and not any(host == d or host.endswith("." + d) for d in app.net.allowed):
        raise Problem("Домен сервиса не разрешён в настройках Mango.")
    headers = {"User-Agent": "MangoWebAgent/9.3"}
    if host == "oauth.reddit.com":
        headers["User-Agent"] = "web:github.com/andrk774/mango-web-agent:12.0 (read-only)"
    if host == "api.github.com":
        headers.update({"Accept": "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28"})
    if token:
        headers["Authorization"] = "Bearer " + token
    try:
        async with aiohttp.ClientSession(
            proxy=getproxies().get("https"), timeout=aiohttp.ClientTimeout(total=32, connect=9),
            cookie_jar=aiohttp.DummyCookieJar()
        ) as session:
            async with session.request(method, url, headers=headers, allow_redirects=False, **kwargs) as r:
                if not 200 <= r.status < 300:
                    reason = {
                        400: "Проверьте параметры запроса и права приложения.",
                        401: "Подключите аккаунт заново.",
                        403: "Проверьте разрешения, включённые API и квоту.",
                        404: "Ресурс не найден или доступ к нему закрыт.",
                        409: "Конфликт. Для Telegram проверьте webhook и другие запущенные копии бота.",
                        429: "Исчерпан лимит запросов. Повторите позднее.",
                    }.get(r.status, "Сервис не принял запрос.")
                    if r.status==403:
                        if host=="photospicker.googleapis.com":
                            reason="Проверьте Google Photos Picker API и заново разрешите выбор фотографий."
                        elif host.endswith(".googleusercontent.com"):
                            reason="Ссылка на миниатюру могла устареть. Загрузите список выбранного заново."
                        elif host=="www.googleapis.com" and "/youtube/v3/" in url:
                            reason="Проверьте YouTube Data API v3, квоту и доступ к YouTube в подключении Google."
                        elif host=="oauth.reddit.com":
                            reason="Для Reddit нужен одобренный доступ к Data API и право read."
                    if r.status==403 and host in ("www.googleapis.com", "photospicker.googleapis.com"):
                        try:
                            problem=json.loads(await r.content.read(16384))["error"]
                            causes={v.get("reason") for name in ("details","errors") for v in problem.get(name,[]) if isinstance(v,dict)}
                            if causes & {"quotaExceeded","dailyLimitExceeded","rateLimitExceeded","RATE_LIMIT_EXCEEDED"}:
                                reason="Google ограничил число запросов. Проверьте квоту проекта и повторите позже."
                            elif causes & {"SERVICE_DISABLED","accessNotConfigured"}:
                                reason="Google пока не активировал этот API. Проверьте проект и повторите через несколько минут."
                            elif causes & {"ACCESS_TOKEN_SCOPE_INSUFFICIENT","insufficientPermissions"}:
                                reason="Не хватает права чтения. Подключите Google заново и подтвердите выбранное разрешение."
                        except (ValueError,KeyError,TypeError,AttributeError,RecursionError):
                            pass
                    raise Problem(f"HTTP {r.status}. {reason}")
                raw = bytearray()
                async for chunk in r.content.iter_chunked(65536):
                    raw.extend(chunk)
                    if len(raw) > MAX_BYTES:
                        raise Problem("Ответ слишком большой. Сузьте запрос.")
                if image:
                    if r.content_type not in ("image/jpeg", "image/webp", "image/png"):
                        raise Problem("Формат миниатюры не поддерживается.")
                    return "data:" + r.content_type + ";base64," + base64.b64encode(raw).decode()
                data = json.loads(raw) if raw else {}
                if host == "api.telegram.org":
                    if not data.get("ok"):
                        raise Problem("Telegram отклонил запрос.")
                    return data["result"]
                return data
    except aiohttp.ClientHttpProxyError as exc:
        raise Problem(f"Сеть Cloud не установила соединение с {host} (HTTP {exc.status}).") from None
    except (aiohttp.ClientError, OSError, ValueError, TimeoutError):
        raise Problem("Нет ответа сервиса. Перед повторной отправкой проверьте результат у получателя.") from None


async def telegram(token, action, **values):
    return await remote(f"https://api.telegram.org/bot{token}/{action}", method="POST", json=values)


MEDIA_SCOPES = ("photos", "youtube")


def media_client():
    """Only the installed Cloud API or an explicit private file may use this dedicated client."""
    path = os.getenv("MANGO_GOOGLE_MEDIA_FILE")
    if not path:
        if (os.getenv("MANGO_CLOUD_BACKUP") != "1" or
                os.getenv("MANGO_GIT_DIR") != str(Path(__file__).resolve().parent)):
            return None
        path = Path(os.getenv("MANGO_CLOUD_ROOT", "/workspace/.mango-cloud")) / "private/mango-web-agent/google.json"
    try:
        p = Path(path)
        if not p.is_absolute() or not hasattr(os,"O_NOFOLLOW") or not hasattr(os,"getuid"):
            return None
        parent = p.parent.stat()
        if parent.st_uid != os.getuid() or parent.st_mode & 0o077 or p.parent.is_symlink():
            return None
        fd = os.open(p, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
        with os.fdopen(fd,"rb") as file:
            meta = os.fstat(fd)
            if (not stat.S_ISREG(meta.st_mode) or meta.st_nlink != 1 or meta.st_uid != os.getuid()
                    or meta.st_mode & 0o077 or meta.st_size > 16384):
                return None
            settings = json.loads(file.read(16385))["web"]
        client, secret = settings["client_id"], settings["client_secret"]
        (uri,) = settings["redirect_uris"]
        u = urlsplit(uri)
        if (u.scheme != "https" or not u.hostname or u.netloc != u.hostname or u.query or u.fragment
                or u.path != "/agent/google-return.html" or uri != "https://" + u.hostname + u.path
                or not re.fullmatch(r"[a-z0-9-]+\.apps\.googleusercontent\.com", client)
                or not re.fullmatch(r"[a-zA-Z0-9_-]{16,512}", secret)):
            return None
        return client, secret, uri
    except (OSError, KeyError, ValueError, TypeError, AttributeError, RecursionError):
        return None


def default_google():
    return all(os.getenv("MANGO_GOOGLE_" + k) for k in ("CLIENT_ID","CLIENT_SECRET","REDIRECT_URI"))


def info(tab):
    media = media_client()
    return dict(accounts={k: dict(label=v.label, chat=v.chat, scopes=v.scopes,
                                seconds=max(0, int(v.until - time.monotonic())),
                                listening=bool(v.listener and not v.listener.done()), note=v.note)
                          for k, v in tab.accounts.items()},
                oauthConfigured=bool(media) or default_google(),
                mediaRedirect=media[2] if media else "",
                otherGoogleConfigured=default_google())


async def connect(tab, service, d):
    token = credential(string(d, "token", 4096))
    end = time.monotonic() + TTL
    if service == "telegram":
        checked(token, r"[0-9]{5,16}:[\w-]{20,120}", "Проверьте токен бота из BotFather.")
        chat = checked(string(d, "chat", 22), r"-?[1-9]\d{0,18}", "Укажите числовой ID чата.")
        me = await telegram(token, "getMe")
        dest = await telegram(token, "getChat", chat_id=chat)
        if str(dest.get("id")) != chat or not me.get("is_bot"):
            raise Problem("Проверьте ID чата и настройки бота.")
        name = dest.get("title") or dest.get("first_name") or chat
        c = Account(token, "@" + me["username"] + " → " + name, end, chat=chat,
                    alias=str(me["id"]) if dest.get("type") == "private" else "")
    elif service == "github":
        me = await remote(GITHUB + "/user", token)
        c = Account(token, me["login"], end)
    else:
        raise Problem("Для Google используйте вход OAuth.")
    close_account(tab, service)
    tab.accounts[service] = c
    return info(tab)


def oauth_start(tab, d):
    origin = string(d, "redirect", 512)
    url = urlsplit(origin)
    if (url.path != "/agent/google-return.html" or url.query or url.fragment or not url.hostname
            or url.username is not None or url.password is not None or "\\" in origin
            or not (url.scheme == "https" or
                    (url.scheme == "http" and url.hostname in {"localhost", "127.0.0.1"}))):
        raise Problem("Откройте личную HTTPS-ссылку Mango или localhost.")
    keys = d.get("scopes")
    if not isinstance(keys, list) or not keys or any(k not in SCOPES for k in keys):
        raise Problem("Выберите нужные разрешения Google.")
    keys = list(dict.fromkeys(keys))
    media = media_client()
    if media and set(keys).issubset(MEDIA_SCOPES):
        client, secret, expected = media
        if origin != expected:
            raise Problem("Откройте Google из личной ссылки Mango, указанной при настройке приложения.")
    elif default_google():
        if origin != os.environ["MANGO_GOOGLE_REDIRECT_URI"]:
            raise Problem("Адрес возврата не совпадает с настройками сервера.")
        client = os.environ["MANGO_GOOGLE_CLIENT_ID"]
        secret = os.environ["MANGO_GOOGLE_CLIENT_SECRET"]
    else:
        client = string(d, "client", 240)
        secret = string(d, "secret", 512)
    checked(client, r"[a-zA-Z0-9_-]+\.apps\.googleusercontent\.com", "Нужен OAuth Client ID веб-приложения Google.")
    if media and client == media[0] and not set(keys).issubset(MEDIA_SCOPES):
        raise Problem("Этот клиент Google предназначен для Фото и YouTube. Для других сервисов нужен отдельный клиент.")
    state = secrets.token_urlsafe(32)
    verifier = secrets.token_urlsafe(48)
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b"=").decode()
    tab.oauth = dict(state=state, client=client, secret=secret, redirect=origin, verifier=verifier,
                     scopes=keys, until=time.monotonic()+600)
    args = dict(client_id=client, redirect_uri=origin, response_type="code", state=state,
                scope="openid email " + " ".join(GOOGLE + SCOPES[k] for k in keys), code_challenge=challenge,
                code_challenge_method="S256", access_type="online", prompt="select_account consent")
    return {"url": "https://accounts.google.com/o/oauth2/v2/auth?" + urlencode(args)}


async def oauth_finish(tab, d):
    pending = tab.oauth
    state = string(d, "state", 128)
    if not pending or pending["until"] <= time.monotonic() or not secrets.compare_digest(state, pending["state"]):
        raise Problem("Запрос входа устарел. Начните подключение в этой вкладке.")
    tab.oauth = {}
    if d.get("error"):
        raise Problem("Google не предоставил доступ. Можно выбрать другие разрешения.")
    data = await remote("https://oauth2.googleapis.com/token", method="POST", data={
        "code": string(d, "code", 4096), "client_id": pending["client"],
        "client_secret": pending["secret"], "redirect_uri": pending["redirect"],
        "grant_type": "authorization_code", "code_verifier": pending["verifier"],
    })
    scopes = [k for k in pending["scopes"] if GOOGLE + SCOPES[k] in data["scope"].split()]
    if not scopes:
        raise Problem("Нет выбранных разрешений Google.")
    ttl = min(TTL, int(data["expires_in"])) - 15
    if ttl < 10:
        raise Problem("Срок доступа Google истёк.")
    token = credential(data["access_token"])
    profile = await remote("https://openidconnect.googleapis.com/v1/userinfo", token)
    if not profile.get("email_verified"):
        raise Problem("Подтвердите адрес аккаунта Google.")
    c = Account(token, profile["email"], time.monotonic()+ttl, scopes=scopes)
    close_account(tab, "google")
    tab.accounts["google"] = c
    return info(tab)


def repository(d):
    name = string(d, "repo", 200).removeprefix("https://github.com/").rstrip("/")
    return checked(name, r"[a-zA-Z0-9][a-zA-Z0-9-]{0,38}/[a-zA-Z0-9_-][a-zA-Z0-9_.-]{0,99}",
                   "Укажите owner/repository или адрес репозитория GitHub.")


async def github(tab, d):
    c = tab.accounts.get("github")
    token = c.token if c else ""
    view = d.get("view")
    if view == "repos":
        connection(tab, "github")
        items = await remote(GITHUB + "/user/repos", token, params={"sort": "updated", "per_page": 30})
        return dict(rows=[dict(Репозиторий=x["full_name"], Ветка=x["default_branch"],
                               Доступ="Закрытый" if x["private"] else "Публичный") for x in items])
    repo = repository(d)
    suffix = {"issues": "/issues", "pulls": "/pulls", "commits": "/commits", "runs": "/actions/runs"}.get(view)
    if not suffix:
        raise Problem("Выберите список GitHub.")
    path = GITHUB + "/repos/" + repo
    args = {"per_page": 20}
    if view in ("issues", "pulls"):
        args["state"] = "open"
    items = await remote(path + suffix, token, params=args)
    base = "https://github.com/" + repo
    rows = []
    if view == "runs":
        for x in items["workflow_runs"]:
            rows.append(dict(Процесс=x["name"], Ветка=x["head_branch"], Итог=x["conclusion"] or x["status"],
                             url=base + "/actions/runs/" + str(x["id"])))
    elif view == "commits":
        for x in items:
            rows.append(dict(Коммит=x["sha"][:8], Сообщение=x["commit"]["message"][:500],
                             url=base + "/commit/" + x["sha"]))
    else:
        for x in items:
            if view == "issues" and "pull_request" in x:
                continue
            number = x["number"]
            rows.append(dict(Номер=number, Название=x["title"], Автор=(x.get("user") or {}).get("login", ""),
                             url=base + ("/pull/" if view == "pulls" else "/issues/") + str(number)))
    return dict(rows=rows, label=repo)


def google(tab, key):
    c = connection(tab, "google")
    if key not in c.scopes and not (key == "drive" and "catalog" in c.scopes):
        raise Problem("Подключите Google с правом на это действие.")
    return c


def sheet(d):
    raw = string(d, "sheet", 512)
    if raw.startswith("https://docs.google.com/spreadsheets/d/"):
        raw = raw.split("/")[5]
    doc = checked(raw, r"[a-zA-Z0-9_-]{10,150}", "Проверьте ID таблицы.")
    name = string(d, "page", 80, False)
    if any(k in name for k in "[]:*?/\\\r\n"):
        raise Problem("Проверьте имя листа.")
    prefix = "'" + name.replace("'", "''") + "'!" if name else ""
    return doc, prefix + "A1"


async def read_google(tab, d):
    op = d["view"]
    c = google(tab, op)
    if op == "drive":
        q = string(d, "query", 120, False).replace("\\", "\\\\").replace("'", "\\'")
        data = await remote("https://www.googleapis.com/drive/v3/files", c.token, params=dict(
            q="trashed=false" + (f" and name contains '{q}'" if q else ""),
            orderBy="modifiedTime desc", pageSize=30, fields="files(id,name,modifiedTime,mimeType)"))
        return dict(rows=[dict(Файл=f["name"], Изменён=f["modifiedTime"], Тип=f["mimeType"],
                               url="https://drive.google.com/open?id=" + quote(f["id"], safe="")) for f in data["files"]])
    if op == "sheets":
        doc, a1 = sheet(d)
        data = await remote(SHEETS + doc + "/values/" + quote(a1 + ":J20", safe=""), c.token)
        return dict(rows=[{chr(i+65): str(v)[:2000] for i, v in enumerate(row)}
                          for row in data.get("values", [])], label=data["range"])
    if op == "calendar":
        data = await remote("https://www.googleapis.com/calendar/v3/calendars/primary/events", c.token,
                            params=dict(timeMin=datetime.now(timezone.utc).isoformat(), singleEvents="true",
                                        orderBy="startTime", maxResults=20, fields="items(summary,start,end)"))
        return dict(rows=[dict(Событие=f.get("summary", "Занято"),
                               Начало=f["start"].get("dateTime") or f["start"].get("date"),
                               Конец=f["end"].get("dateTime") or f["end"].get("date")) for f in data["items"]])
    raise Problem("Выберите Диск, Таблицы или Календарь.")


async def youtube(tab,d):
    account=google(tab,"youtube")
    view=d["view"]
    path,title={"subscriptions":("subscriptions","Подписки YouTube"),
                "liked":("videos","Понравившиеся видео"),
                "playlists":("playlists","Мои плейлисты")}[view]
    params=dict(part="snippet",maxResults=50)
    if view=="liked": params["myRating"]="like"
    else: params["mine"]="true"
    page=string(d,"page",1000,False)
    if page:params["pageToken"]=page
    result=await remote("https://www.googleapis.com/youtube/v3/"+path,account.token,params=params)
    rows=[]
    for item in result.get("items",[]):
        s=item.get("snippet",{})
        if view=="subscriptions":
            uid=s.get("resourceId",{}).get("channelId","")
            part="channel/"
        else:
            uid=item.get("id","")
            part="watch?v=" if view=="liked" else "playlist?list="
        row={"Название":s.get("title",""),"Канал":s.get("channelTitle","") if view!="subscriptions" else ""}
        row["Дата подписки" if view=="subscriptions" else "Дата публикации"]=s.get("publishedAt","")[:10]
        if re.fullmatch(r"[a-zA-Z0-9_-]{1,120}",uid): row["url"]="https://www.youtube.com/"+part+uid
        rows.append({k:v for k,v in row.items() if v})
    return dict(rows=rows,label=title,page=result.get("nextPageToken",""),view=view)


async def youtube_videos(tab, d):
    """Public videos only. Personal collections use the separate signed YouTube actions."""
    query = string(d, "query", 100, False)
    page = string(d, "page", 512, False)
    params = dict(part="snippet", maxResults=12)
    if page:
        params["pageToken"] = checked(page, r"[\w=-]+", "Откройте первую страницу результатов заново.")
    if query:
        params.update(type="video", q=query)
        endpoint = "search"
    else:
        params.update(chart="mostPopular")
        endpoint = "videos"
    account = google(tab, "youtube")
    data = await remote("https://www.googleapis.com/youtube/v3/" + endpoint, account.token, params=params)
    rows = []
    for item in data["items"]:
        uid = item.get("id")
        if isinstance(uid, dict):
            uid = uid.get("videoId")
        if not isinstance(uid, str) or not re.fullmatch(r"[A-Za-z0-9_-]{11}", uid):
            continue
        snippet = item.get("snippet", {})
        rows.append(dict(title=html.unescape(snippet.get("title", "")),
                         text=snippet.get("channelTitle", ""), when=snippet.get("publishedAt", "")[:10],
                         url="https://www.youtube.com/watch?v=" + uid))
    return dict(items=rows, note="YouTube · " + ("Результаты поиска" if query else "Популярное"),
                nextPage=data.get("nextPageToken", ""))


async def media_search(tab, d):
    """Do not store a Reddit token or include it in a URL."""
    from media12 import canonical
    if d.get("site") == "youtube":
        return await youtube_videos(tab, d)
    query=string(d,"query",100)
    rows=[]
    if d.get("site")=="reddit" and d.get("approved") is True:
        token=credential(string(d,"token",4096))
        data=await remote("https://oauth.reddit.com/search",token,
                          params=dict(q=query,sort="relevance",limit=15,raw_json=1,type="link"))
        for item in data["data"]["children"]:
            if item.get("kind")!="t3":
                continue
            post=item["data"]
            url=canonical("reddit","https://www.reddit.com/comments/"+str(post.get("id",""))+"/")
            if url:
                rows.append(dict(title=str(post.get("title",""))[:250],
                                 text=str(post.get("selftext",""))[:600],url=url))
        return dict(items=rows,note="Reddit Data API · результаты поиска")
    raise Problem("Выберите источник и подтвердите доступ.")


async def photos(tab, d):
    c = google(tab, "photos")
    action = d["view"]
    if action == "select":
        data = await remote(PICKER + "/sessions", c.token, "POST", json={})
        uri = data["pickerUri"]
        if (urlsplit(uri).scheme != "https" or urlsplit(uri).netloc != "photospicker.google.com"
                or any(ord(ch)<33 or ch==chr(92) for ch in uri)):
            raise Problem("Проверьте адрес выбора Google Фото.")
        c.picker = data["id"]
        c.photo_page = ""
        c.images.clear()
        config=data.get("pollingConfig", {})
        def seconds(field, default):
            value=config.get(field,"")
            return float(value[:-1]) if isinstance(value,str) and re.fullmatch(r"[0-9]{1,8}(?:[.][0-9]{1,9})?s",value) else default
        return dict(picker=uri,interval=max(3,seconds("pollInterval",5)),timeout=min(300,seconds("timeoutIn",180)))
    if not c.picker:
        raise Problem("Сначала откройте выбор Google Фото.")
    if action == "image":
        url = c.images.get(string(d, "key", 64), "")
        if not url:
            raise Problem("Повторите выбор фотографии.")
        return dict(image=await remote(url + "=w640-h640", c.token, image=True))
    if action not in ("list","more","pending") or (action=="more" and not c.photo_page):
        raise Problem("Выберите действие Google Фото.")
    ready = await remote(PICKER + "/sessions/" + quote(c.picker, safe=""), c.token)
    if not ready.get("mediaItemsSet"):
        if action=="pending":
            return dict(waiting=True)
        raise Problem("Завершите выбор в Google Фото и вернитесь сюда.")
    rows, images = [], {}
    args = dict(sessionId=c.picker, pageSize=100)
    if action=="more":args["pageToken"]=c.photo_page
    for _ in range(10):
        data = await remote(PICKER + "/mediaItems", c.token, params=args)
        for item in data.get("mediaItems", []):
            f = item.get("mediaFile", {})
            url = f.get("baseUrl", "")
            host = urlsplit(url)
            row = dict(Дата=item.get("createTime", ""), Файл=f.get("filename", ""), Тип=f.get("mimeType", ""))
            if (item.get("type") == "PHOTO" and host.scheme == "https" and host.hostname
                    and host.hostname.endswith(".googleusercontent.com") and not host.username
                    and not host.password and not host.port and "\\" not in url):
                key = secrets.token_urlsafe(16)
                images[key] = url
                row["imageKey"] = key
            rows.append(row)
        if not data.get("nextPageToken"):
            break
        args["pageToken"] = data["nextPageToken"]
    c.images = images
    rows.sort(key=lambda r: r["Дата"], reverse=True)
    c.photo_page=data.get("nextPageToken","")
    return dict(rows=rows,label="Выбор Google Фото",view="photos",more=bool(c.photo_page))


def preview(tab, d):
    kind = d.get("kind")
    provider = {"telegram": "telegram", "issue": "github", "gmail": "google",
                "sheets": "google", "drive": "google", "docs": "google"}.get(kind)
    if not provider:
        raise Problem("Выберите получателя.")
    c = connection(tab, provider)
    if provider == "google" and ("drive" if kind == "docs" else kind) not in c.scopes:
        raise Problem("Не хватает прав Google для записи.")
    text = string(d, "text", 12000)
    title = " ".join(string(d, "title", 120, False).split()) or "Mango"
    if kind == "telegram":
        if len(text.encode("utf-16-le")) > 8192:
            raise Problem("Разделите сообщение на части до 4096 символов.")
        dest, title = c.chat, ""
    elif kind == "issue":
        dest = repository(d)
    elif kind == "gmail":
        dest = checked(string(d, "email", 250), r"[a-zA-Z0-9_.+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,30}",
                       "Укажите один адрес Gmail или другой почты.")
    elif kind == "sheets":
        sid, a1 = sheet(d)
        dest, title = sid + " / " + a1, ""
        text = [line.split("\t") for line in text.splitlines()]
        if len(text) > 200 or any(len(row) > 30 for row in text):
            raise Problem("До 200 строк и 30 столбцов за раз.")
    else:
        dest = "Мой диск"
        if kind == "drive":
            title += ".txt"
    if len(tab.drafts) >= 12:
        raise Problem("Подождите две минуты или отмените открытые черновики.")
    ticket = secrets.token_urlsafe(24)
    snapshot = dict(kind=kind, destination=dest, title=title, body=text, account=c.label)
    tab.drafts[ticket] = (time.monotonic()+120, provider, snapshot)
    return dict(ticket=ticket, **snapshot)


async def send(tab, d):
    if d.get("approved") is not True or set(d) != {"approved", "ticket"}:
        raise Problem("Подтвердите именно показанный вариант.")
    entry = tab.drafts.pop(string(d, "ticket", 64), None)
    if not entry or entry[0] <= time.monotonic():
        raise Problem("Запрос истёк или уже использован. Проверьте черновик заново.")
    _, provider, draft = entry
    c = connection(tab, provider)
    dest, title, body = draft["destination"], draft["title"], draft["body"]
    kind = draft["kind"]
    if kind == "telegram":
        result = await telegram(c.token, "sendMessage", chat_id=dest, text=body,
                                link_preview_options={"is_disabled": True})
        return dict(receipt="Telegram · сообщение №" + str(result["message_id"]))
    if kind == "issue":
        result = await remote(GITHUB + "/repos/" + dest + "/issues", c.token, "POST",
                              json={"title": title, "body": body})
        return dict(receipt="GitHub · задача №" + str(result["number"]),
                    url="https://github.com/" + dest + "/issues/" + str(result["number"]))
    if kind == "gmail":
        msg = EmailMessage()
        msg["To"], msg["Subject"] = dest, title
        msg.set_content(body)
        raw = base64.urlsafe_b64encode(msg.as_bytes()).decode()
        await remote("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", c.token, "POST",
                     json={"raw": raw})
        return dict(receipt="Gmail принял письмо для " + dest)
    if kind == "sheets":
        sid, a1 = dest.split(" / ", 1)
        result = await remote(SHEETS + sid + "/values/" + quote(a1, safe="") + ":append", c.token, "POST",
                              params=dict(valueInputOption="RAW", insertDataOption="INSERT_ROWS"),
                              json={"values": body})
        return dict(receipt="Записано строк · " + str(result["updates"]["updatedRows"]),
                    url="https://docs.google.com/spreadsheets/d/" + sid + "/edit")
    data = aiohttp.MultipartWriter("related")
    meta = {"name": title}
    if kind == "docs":
        meta["mimeType"] = "application/vnd.google-apps.document"
    data.append_json(meta)
    data.append(body.encode(), {"Content-Type": "text/plain; charset=utf-8"})
    result = await remote("https://www.googleapis.com/upload/drive/v3/files", c.token, "POST",
                          params={"uploadType": "multipart", "fields": "id"}, data=data)
    return dict(receipt="На Диске создан файл «" + title + "»",
                url="https://drive.google.com/open?id=" + quote(result["id"], safe=""))


def bot_reply(c, msg, started):
    """Only this personal chat can ask for status or job names."""
    import app
    sender, chat = msg.get("from", {}), msg.get("chat", {})
    stamp = msg.get("date", 0)
    if (chat.get("type") != "private" or str(sender.get("id")) != c.chat or sender.get("is_bot")
            or str(chat.get("id")) != c.chat or not started <= stamp <= time.time()+5
            or time.time() - stamp > 90 or msg.get("forward_origin")):
        return None
    text = msg.get("text", "").strip()
    if text == "/status":
        n = sum(j.get("state") in ("queued", "running", "live") for j in app.listing("job"))
        return f"Mango работает. Активных задач · {n}"
    if text == "/jobs":
        return "\n".join(f"{j['state']} · {j['title'][:100]}" for j in app.listing("job")[:5]) or "Задач нет."
    if text in ("/help", "/start"):
        return "/status — состояние Mango\n/jobs — последние пять задач"


async def poll(c, started):
    offset = 0
    try:
        while time.monotonic() < c.until:
            updates = await telegram(c.token, "getUpdates", offset=offset, timeout=18,
                                     allowed_updates=["message"], limit=25)
            for update in updates:
                offset = update["update_id"] + 1
                reply = bot_reply(c, update.get("message", {}), started)
                if reply and time.monotonic() < c.until:
                    await telegram(c.token, "sendMessage", chat_id=c.chat, text=reply,
                                   link_preview_options={"is_disabled": True})
            await asyncio.sleep(.5)
    except asyncio.CancelledError:
        raise
    except Exception:
        c.note = "Опрос остановлен. Проверьте связь, срок доступа и другие экземпляры бота."


async def listen(tab, d):
    c = connection(tab, "telegram")
    if d.get("enabled") is False:
        if c.listener:
            c.listener.cancel()
            await asyncio.gather(c.listener, return_exceptions=True)
        c.note = ""
    elif d.get("enabled") is True and d.get("approved") is True and c.alias:
        hook = await telegram(c.token, "getWebhookInfo")
        if hook.get("url"):
            raise Problem("Бот уже использует webhook. Подключите отдельного бота для Mango.")
        if any(x.alias == c.alias and x.listener and not x.listener.done()
               for t in tabs.values() for x in t.accounts.values()):
            raise Problem("Опрос уже работает. Остановите его в исходной вкладке.")
        connection(tab, "telegram")
        c.note = ""
        c.listener = asyncio.create_task(poll(c, int(time.time())+1))
    else:
        raise Problem("Команды доступны после подтверждения в личном чате с ботом.")
    return info(tab)


async def dispatch(tab, op, d):
    import app
    if op == "status":
        return info(tab)
    if op == "connect":
        return await connect(tab, d.get("service"), d)
    if op == "disconnect":
        if d["service"] not in PROVIDERS:
            raise Problem("Проверьте сервис.")
        close_account(tab, d["service"])
        return info(tab)
    if op == "oauth":
        return oauth_start(tab, d)
    if op == "return":
        return await oauth_finish(tab, d)
    if op == "read":
        if d["view"] in ("subscriptions","liked","playlists"):
            return await youtube(tab,d)
        if d["view"] in ("drive", "sheets", "calendar"):
            return await read_google(tab, d)
        return await github(tab, d)
    if op == "media-search":
        return await media_search(tab,d)
    if op == "photos":
        return await photos(tab, d)
    if op == "listen":
        return await listen(tab, d)
    if op == "report":
        import documents
        key = string(d, "job", 100)
        j = app.get("job", key)
        if j["state"] != "done":
            raise Problem("Выберите завершённую задачу.")
        body = documents.report(j, app.payload("job", key))
        return dict(title=j["title"][:120], text=body[:12000], truncated=len(body) > 12000)
    if op == "preview":
        return preview(tab, d)
    if op == "cancel":
        tab.drafts.pop(string(d, "ticket", 64), None)
        return dict(ok=True)
    if op == "send":
        return await send(tab, d)
    raise Problem("Такой операции нет.")


@router.post("/{op}")
async def handle(op: str, request: Request):
    # Parse directly so validation messages never include user credentials.
    try:
        if request.headers.get("content-type", "").split(";")[0].strip() != "application/json":
            raise Problem("Требуется JSON.")
        raw = await request.body()
        if len(raw) > 59000:
            raise Problem("Сократите текст и повторите.")
        data = json.loads(raw)
        if not isinstance(data, dict):
            raise Problem("Проверьте запрос.")
        key = checked(data.pop("tab", ""), r"[a-f0-9]{64}", "Откройте страницу подключений заново.")
        sweep()
        if key not in tabs and op == "status":
            return info(Tab())
        if key not in tabs and len(tabs) >= 48:
            raise Problem("Слишком много вкладок. Подождите минуту.")
        tab = tabs.setdefault(key, Tab())
        tab.touched = time.monotonic()
        if op == "status":
            return info(tab)
        if tab.busy:
            raise Problem("Дождитесь окончания предыдущего действия.")
        tab.busy.add(op)
        try:
            return await dispatch(tab, op, data)
        finally:
            tab.busy.discard(op)
    except (TypeError, ValueError, AttributeError, KeyError, IndexError, RecursionError):
        raise Problem("Проверьте параметры и ответ сервиса. Секретные поля скрыты.") from None
