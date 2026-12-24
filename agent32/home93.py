"""Read-only Home Assistant integration for the owner's Mango Network panel."""

import asyncio
import base64
import hmac
import json
import os
import re
import time
from collections import deque
from urllib.parse import urlsplit

import aiohttp
from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import StreamingResponse

import plugins6

router = APIRouter(prefix="/agent/api/plugins/routers/home")
ENTITY = re.compile(r"(?:camera|binary_sensor|sensor|device_tracker)\.[a-z0-9_]{1,65}")
MAX_FRAME = 2 * 1024 * 1024
failures = deque(maxlen=10)
channels = asyncio.Semaphore(2)


def settings():
    """Only the operator can choose the server and entities. Never accept a URL from the browser."""
    base = os.getenv("MANGO_HA_URL", "").strip().rstrip("/")
    token = os.getenv("MANGO_HA_TOKEN", "").strip()
    key = os.getenv("MANGO_HA_ACCESS", "")
    ids = tuple(
        dict.fromkeys(
            x.strip()
            for x in os.getenv("MANGO_HA_ENTITIES", "").split(",")
            if x.strip()
        )
    )
    try:
        url = urlsplit(base)
        if (
            not url.hostname
            or url.username is not None
            or url.path
            or url.query
            or url.fragment
        ):
            return
        if url.scheme != "https" and not (
            url.scheme == "http" and url.hostname in ("127.0.0.1", "::1", "localhost")
        ):
            return
        if url.port == 0 or any(c in base for c in "\r\n\\"):
            return
    except ValueError:
        return
    if (
        not token
        or not 16 <= len(key) <= 256
        or key == token
        or not 1 <= len(ids) <= 32
        or not all(ENTITY.fullmatch(i) for i in ids)
    ):
        return
    return base, token, key, ids


@router.get("/status")
async def status():
    plugins6.active("routers")
    return {"configured": bool(settings())}


async def access(request, camera=False):
    plugins6.active("routers")
    config = settings()
    if not config:
        raise HTTPException(409, "Home Assistant не подключён к этому серверу Mango.")
    base, token, key, ids = config
    raw = await request.body()
    try:
        if len(raw) > 2048:
            raise ValueError
        data = json.loads(raw)
        if not isinstance(data, dict) or set(data) != (
            {"access", "entity"} if camera else {"access"}
        ):
            raise ValueError
    except (ValueError, RecursionError):
        raise HTTPException(400, "Проверьте параметры запроса.") from None
    now = time.monotonic()
    while failures and failures[0] < now - 60:
        failures.popleft()
    if len(failures) >= failures.maxlen:
        raise HTTPException(429, "Повторите подключение через минуту.")
    given = data["access"]
    if not isinstance(given, str) or not hmac.compare_digest(
        given.encode(errors="replace"), key.encode()
    ):
        failures.append(now)
        raise HTTPException(403, "Проверьте код доступа Mango Network.")
    if camera:
        entity = data["entity"]
        if entity not in ids or not entity.startswith("camera."):
            raise HTTPException(403, "Камера не подключена к Mango.")
        ids = (entity,)
    return base, token, ids


def client(token, streaming=False):
    return aiohttp.ClientSession(
        headers={"Authorization": "Bearer " + token},
        timeout=aiohttp.ClientTimeout(
            total=900 if streaming else 7, sock_connect=4, sock_read=12
        ),
        trust_env=False,
        cookie_jar=aiohttp.DummyCookieJar(),
        auto_decompress=False,
        skip_auto_headers={"Accept-Encoding"},
        connector=aiohttp.TCPConnector(limit=6),
    )


async def read_state(session, base, entity):
    try:
        async with session.get(
            base + "/api/states/" + entity, allow_redirects=False
        ) as res:
            if res.status != 200:
                return {
                    "entity_id": entity,
                    "error": "access"
                    if res.status in (401, 403)
                    else "missing"
                    if res.status == 404
                    else "source",
                }
            raw = bytearray()
            async for chunk in res.content.iter_chunked(8192):
                raw.extend(chunk)
                if len(raw) > 131072:
                    raise ValueError
            data = json.loads(raw)
            if (
                not isinstance(data, dict)
                or data.get("entity_id") != entity
                or not isinstance(data.get("state"), str)
            ):
                raise ValueError
            attrs = data.get("attributes")
            attrs = attrs if isinstance(attrs, dict) else {}
            # Do not relay HA camera URLs, credentials, location or attributes unrelated to this panel.
            safe = {
                k: attrs[k][:80]
                for k in ("friendly_name", "device_class", "unit_of_measurement")
                if isinstance(attrs.get(k), str)
            }
            return {
                "entity_id": entity,
                "state": data["state"][:80],
                "attributes": safe,
            }
    except (
        ValueError,
        RecursionError,
        asyncio.TimeoutError,
        aiohttp.ClientError,
        OSError,
    ):
        return {"entity_id": entity, "error": "source"}


@router.post("/states")
async def states(request: Request):
    base, token, ids = await access(request)
    async with client(token) as session:
        rows = await asyncio.gather(*(read_state(session, base, i) for i in ids))
    if all("error" in row for row in rows):
        reason = rows[0]["error"]
        raise HTTPException(
            502,
            {
                "access": "Home Assistant отклонил доступ. Проверьте токен на сервере.",
                "missing": "Проверьте идентификаторы устройств на сервере.",
                "source": "Нет связи с Home Assistant.",
            }[reason],
        )
    return {"items": rows}


def event(**payload):
    return json.dumps(payload, ensure_ascii=False).encode() + b"\n"


async def frames(base, token, entity, stopping=lambda: False):
    """MJPEG only. Stream bounded images to the viewing tab, never write them to disk."""
    if channels.locked():
        yield event(error="Два просмотра уже открыты. Закройте один из них.")
        return
    async with channels:
        try:
            async with client(token, True) as session:
                async with session.get(
                    base + "/api/camera_proxy_stream/" + entity, allow_redirects=False
                ) as res:
                    if (
                        res.status != 200
                        or res.content_type != "multipart/x-mixed-replace"
                    ):
                        yield event(
                            error="Нет видеопотока MJPEG. Проверьте камеру и доступ в Home Assistant."
                        )
                        return
                    stream = aiohttp.MultipartReader(res.headers, res.content)
                    last = 0
                    while not stopping():
                        part = await stream.next()
                        if not isinstance(part, aiohttp.BodyPartReader):
                            break
                        buf = bytearray()
                        while not part.at_eof():
                            chunk = await part.read_chunk(32768)
                            if not chunk and not part.at_eof():
                                raise ValueError
                            buf.extend(chunk)
                            if len(buf) > MAX_FRAME:
                                raise ValueError
                        if not buf.startswith(b"\xff\xd8") or not buf.rstrip().endswith(
                            b"\xff\xd9"
                        ):
                            raise ValueError
                        if time.monotonic() - last >= 0.2:
                            yield event(jpeg=base64.b64encode(buf).decode("ascii"))
                            last = time.monotonic()
        except (
            ValueError,
            AssertionError,
            LookupError,
            RuntimeError,
            asyncio.TimeoutError,
            aiohttp.ClientError,
            OSError,
        ):
            yield event(error="Поток прервался. Нужен MJPEG с кадрами до 2 МиБ.")
            return
    yield event(error="Камера завершила поток. Откройте просмотр снова.")


@router.post("/view")
async def view(request: Request):
    base, token, ids = await access(request, camera=True)
    return StreamingResponse(
        frames(base, token, ids[0], request.app.state.stopping),
        media_type="application/x-ndjson",
        headers={"X-Accel-Buffering": "no"},
    )
