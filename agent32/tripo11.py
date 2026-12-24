"""Tripo v3 client for a private, single-owner Mango server."""
import asyncio
import io
import json
import os
import re
import struct

import aiohttp
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from PIL import Image, ImageOps
from starlette.datastructures import UploadFile
from yarl import URL

from net import check_dns, Problem

BASE = "https://openapi.tripo3d.ai/v3"
MODEL = "v3.1-20260211"
ID = re.compile(r"[A-Za-z0-9_-]{1,96}")
MAX_IMAGE = 480 * 1024
MAX_GLB = 48 * 1024**2
TERMINAL = {"success", "failed", "cancelled", "banned", "expired"}


async def enabled():
    from plugins6 import active
    active("tripo")


router = APIRouter(prefix="/agent/api/plugins/tripo", dependencies=[Depends(enabled)])


def key():
    return os.getenv("TRIPO_API_KEY", "").strip()


def bad_response():
    return HTTPException(502, "Tripo вернул неполный ответ. Проверьте задачу в личном кабинете.")


async def receive(response, limit):
    body = bytearray()
    async for chunk in response.content.iter_chunked(65536):
        if len(body) + len(chunk) > limit:
            raise HTTPException(413, "Файл или ответ слишком велик. Откройте результат в Tripo.")
        body.extend(chunk)
    return bytes(body)


async def call(method, endpoint, **opts):
    from app import net
    secret = key()
    if not secret:
        raise HTTPException(503, "На сервере Mango не задан TRIPO_API_KEY.")
    try:
        async with net.http.request(
            method, BASE + endpoint, headers={"Authorization": "Bearer " + secret},
            allow_redirects=False, timeout=aiohttp.ClientTimeout(total=35), **opts
        ) as reply:
            if reply.status in (401, 403):
                raise HTTPException(502, "Tripo отклонил доступ. Проверьте ключ и разрешения API.")
            if reply.status == 429:
                raise HTTPException(429, "Лимит запросов Tripo. Проверьте статус позже.")
            if reply.status == 402:
                raise HTTPException(402, "В Tripo недостаточно кредитов API.")
            if not 200 <= reply.status < 300:
                raise HTTPException(502, f"Ошибка Tripo (HTTP {reply.status}). Проверьте кабинет Tripo.")
            result = json.loads(await receive(reply, 512000))
    except (ValueError, RecursionError, aiohttp.ClientError, TimeoutError, OSError):
        raise bad_response() from None
    if not isinstance(result, dict) or result.get("code") != 0 or not isinstance(result.get("data"), dict):
        raise bad_response()
    return result["data"]


def picture(data):
    try:
        with Image.open(io.BytesIO(data), formats=["JPEG", "PNG"]) as src:
            if max(src.size) > 2048 or getattr(src, "is_animated", False):
                raise HTTPException(400, "Нужен один кадр до 2048 пикселей по каждой стороне.")
            image = ImageOps.exif_transpose(src).convert("RGBA" if src.format == "PNG" else "RGB")
            image.info.clear()
            clean = io.BytesIO()
            image.save(clean, format=src.format, quality=93)
            return clean.getvalue(), src.format.lower()
    except (OSError, ValueError, SyntaxError, Image.DecompressionBombError):
        raise HTTPException(400, "Не удалось прочитать изображение PNG или JPEG.") from None


@router.get("/config")
async def config():
    return {"configured": bool(key()), "model": MODEL}


@router.get("/check")
async def check():
    data = await call("GET", "/account/balance")
    if type(data.get("balance")) not in (int, float):
        raise bad_response()
    return {"connected": True}


@router.post("/generate")
async def generate(request: Request):
    if not key():
        raise HTTPException(503, "Для генерации нужен TRIPO_API_KEY на сервере Mango.")
    if not 0 < int(request.headers.get("content-length") or 0) <= 512000:
        raise HTTPException(413, "Слишком большой запрос.")
    async with request.form(max_files=1, max_fields=2, max_part_size=4096) as form:
        if form.get("confirm") != "yes":
            raise HTTPException(400, "Подтвердите отправку и расход кредитов.")
        text = form.get("prompt", "")
        image = form.get("file")
        if not isinstance(text, str) or bool(text.strip()) == (image is not None):
            raise HTTPException(400, "Выберите один способ генерации.")
        if image is None:
            if len(text.strip()) > 500:
                raise HTTPException(400, "Сократите описание до 500 символов.")
            mode, params = "text", {"prompt": text.strip()}
        else:
            if not isinstance(image, UploadFile) or not 0 < (image.size or 0) <= MAX_IMAGE:
                raise HTTPException(400, "Выберите изображение до 480 КиБ после подготовки.")
            raw, kind = await asyncio.to_thread(picture, await image.read())
            form_data = aiohttp.FormData()
            form_data.add_field("file", raw, filename="reference."+kind, content_type="image/"+kind)
            ref = (await call("POST", "/files", data=form_data)).get("file_token")
            if not isinstance(ref, str) or not ref or len(ref) > 512:
                raise bad_response()
            mode, params = "image", {"input": ref}
    # A timed-out POST can already have been billed. Never retry it automatically.
    created = await call("POST", f"/generation/{mode}-to-model", json={"model": MODEL, **params})
    ident = created.get("task_id")
    if not isinstance(ident, str) or not ID.fullmatch(ident):
        raise bad_response()
    return {"task_id": ident}


async def task(ident):
    if not ID.fullmatch(ident):
        raise HTTPException(400, "Некорректный номер задачи Tripo.")
    data = await call("GET", "/tasks/" + ident)
    if data.get("task_id") != ident or not isinstance(data.get("status"), str):
        raise bad_response()
    return data


@router.get("/tasks/{ident}")
async def progress(ident: str):
    data = await task(ident)
    status, value = data["status"], data.get("progress")
    if status not in TERMINAL | {"queued", "running"}:
        status = "unknown"
    percent = int(value) if type(value) in (int, float) and 0 <= value <= 100 else 0
    output = data.get("output")
    return dict(status=status, progress=100 if status == "success" else percent,
                ready=status == "success" and isinstance(output, dict) and bool(output.get("model_url")))


async def fetch_glb(raw):
    from app import net
    # Only follow the provider's own signed output on a public HTTPS host.
    # Do not forward the API key, accept a URL from the browser or follow a redirect.
    try:
        url = URL(raw, encoded=True)
        if url.scheme != "https" or not url.raw_host or url.user is not None or url.port != 443 or url.fragment:
            raise bad_response()
        await check_dns(url.raw_host)
        async with net.http.get(url, allow_redirects=False, timeout=aiohttp.ClientTimeout(total=75)) as r:
            if r.status != 200:
                raise HTTPException(502, "Ссылка Tripo недоступна. Проверьте срок хранения модели.")
            body = await receive(r, MAX_GLB)
    except (Problem, ValueError, TypeError, aiohttp.ClientError, TimeoutError, OSError):
        raise HTTPException(502, "Не удалось загрузить файл Tripo. Проверьте соединение.") from None
    if len(body) < 20 or struct.unpack_from("<4sII", body) != (b"glTF", 2, len(body)):
        raise HTTPException(502, "В ответе нет модели GLB 2.0.")
    return body


@router.get("/tasks/{ident}/model")
async def model(ident: str):
    data = await task(ident)
    output = data.get("output")
    if data["status"] != "success" or not isinstance(output, dict) or not isinstance(output.get("model_url"), str):
        raise HTTPException(409, "У этой задачи пока нет готовой модели.")
    return Response(await fetch_glb(output["model_url"]), media_type="model/gltf-binary",
                    headers={"Content-Disposition": f'attachment; filename="Tripo-{ident}.glb"'})
