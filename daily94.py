"""Daily assistant, local health and screenshot layout extraction."""

import asyncio
import os
import shutil
import subprocess
import io
import secrets
import time
from pathlib import Path
from typing import Literal
from fastapi import APIRouter, UploadFile, Request
from pydantic import BaseModel, Field, ConfigDict
import psutil
from ai import Assistant, WEIGHTS
from net import Problem

ROOT = Path(__file__).resolve().parent
BOOT = secrets.token_hex(12)
router = APIRouter(prefix="/agent/api")
second = Assistant()
slots = asyncio.Semaphore(1)
vision = asyncio.Semaphore(1)
expiry = None
active = 0


class Task(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    role: Literal["assistant", "review", "plan", "summary", "shelf"]
    question: str = Field(min_length=1, max_length=600)
    text: str = Field("", max_length=12000)


def capacity():
    available = psutil.virtual_memory().available
    try:
        root = Path("/sys/fs/cgroup")
        available = min(
            available,
            int((root / "memory.max").read_text())
            - int((root / "memory.current").read_text()),
        )
    except (ValueError, OSError):
        pass
    return available


async def cool():
    await asyncio.sleep(18 if capacity()<2600*1024**2 else 60)
    async with slots:
        await second.unload()


async def close():
    if expiry:
        expiry.cancel()
        await asyncio.gather(expiry, return_exceptions=True)
    await second.unload()


@router.get("/daily/status")
async def status(request: Request):
    import app

    try:
        app.db.execute("SELECT 1").fetchone()
        db_ok = True
    except Exception:
        db_ok = False
    names = []
    if local_desktop(request):
        import desktop94

        folder = desktop94.profiles()
        if folder.is_dir():
            names = sorted(
                p.name
                for p in folder.iterdir()
                if p.is_dir()
                and not p.is_symlink()
                and desktop94.NAME.fullmatch(p.name)
            )[:80]
    return dict(
        desktop=bool(local_desktop(request)),
        profiles=names,
        boot=BOOT,
        database=db_ok,
        backup=getattr(request.app.state, "cloud_backup", None),
        tabs=len(app.tabs),
        processes=len(app.workers),
        agents=active,
        ocr=bool(shutil.which("tesseract")),
        model=WEIGHTS.is_file(),
        extra=bool(second.model),
        ram=round(psutil.Process().memory_info().rss / 1048576),
        space=shutil.disk_usage(ROOT).free // 1048576,
        parallel=bool(second.model) or capacity() > 2000 * 1024**2,
    )


@router.post("/daily/ask")
async def ask(task: Task, request: Request):
    import app

    global active, expiry
    if active >= 4:
        raise Problem("ИИ занят. Дождитесь завершения текущих задач.")
    if not WEIGHTS.is_file():
        raise Problem("Установите локальную модель Qwen через настройки Mango.")
    directions = dict(
        shelf="Ответь на вопрос по-русски в 2–4 предложениях, только по отрывкам из карточек. Укажи номера карточек в квадратных скобках. Если сведений не хватает, скажи об этом. Вопрос пользователя —",
        assistant="Помоги выполнить повседневную задачу. Дай конкретный готовый ответ.",
        review="Ты редактор. Предложи свой улучшенный вариант ответа на запрос, с учётом ограничений.",
        plan="Ты планировщик. Предложи короткий пошаговый план с приоритетами.",
    )
    summary = task.role == "summary"
    prompt = (
        "Дай краткую справку по теме «" + task.question[:180] + "» на русском языке. "
        "Передай смысл первого содержательного фрагмента в двух предложениях. "
        "Переведи его, если он на другом языке. Не добавляй сведений от себя. "
        "Когда есть пронумерованные источники, укажи их номера в квадратных скобках."
        if summary
        else directions[task.role] + " " + task.question
    )

    async def generate(engine):
        # No route to external services, even if a remote model is configured for other tools.
        import threading

        stop = threading.Event()
        try:
            loop = asyncio.get_running_loop()
            future = loop.run_in_executor(
                engine.pool,
                engine.respond,
                prompt,
                task.text,
                stop,
                195 if summary or task.role == "shelf" else 300,
                False,
                WEIGHTS.name,
                False,
                not summary and task.role != "shelf",
            )
            deadline = time.monotonic() + 205
            while not future.done():
                await asyncio.wait([future], timeout=0.65)
                if time.monotonic() > deadline or await request.is_disconnected():
                    raise Problem("Генерация прервана. Сократите запрос и повторите.")
            answer = future.result()
            if not answer:
                raise Problem("ИИ вернул пустой ответ. Попробуйте уточнить задачу.")
            return dict(answer=answer, role=task.role)
        except Problem:
            raise
        except Exception:
            raise Problem("Модель не завершила задачу. Проверьте доступную память.")
        finally:
            stop.set()

    active += 1
    try:
        if (
            task.role == "review"
            and (second.model or capacity() > 2000 * 1024**2)
            and not slots.locked()
        ):
            async with slots:
                if expiry:
                    expiry.cancel()
                try:
                    return await generate(second)
                finally:
                    expiry = asyncio.create_task(cool())
        return await generate(app.ai)
    finally:
        active -= 1


def color(values):
    return "#%02x%02x%02x" % tuple(map(int, values))


def layout(raw):
    from PIL import Image, ImageOps
    import numpy as np

    try:
        with Image.open(io.BytesIO(raw), formats=["PNG", "JPEG", "WEBP"]) as src:
            if src.width * src.height > 5000000 or min(src.size) < 24:
                raise ValueError
            pic = ImageOps.exif_transpose(src).convert("RGB")
            pic.thumbnail((1800, 1800))
    except Exception:
        raise Problem("Нужен снимок PNG, JPEG или WebP до 5 мегапикселей.")
    w, h = pic.size
    img = np.asarray(pic)
    # Detect solid rectangular panels on a small quantized grid. Require overlapping
    # runs of the same colour and at least 60% coverage to discard photographs.
    small = pic.copy()
    small.thumbnail((320, 320))
    sw, sh = small.size
    a = np.asarray(small).astype("int32") // 16
    mask = a[:, :, 0] * 256 + a[:, :, 1] * 16 + a[:, :, 2]
    bg = int(np.bincount(mask.ravel()).argmax())
    background = color(np.median(np.asarray(small)[mask == bg], axis=0))
    runs = {}
    candidates = []
    for y, row in enumerate(mask):
        edges = [0, *list(np.flatnonzero(np.diff(row)) + 1), sw]
        for start_x, r in zip(edges, edges[1:]):
            if r - start_x < max(8, sw // 18) or row[start_x] == bg:
                continue
            key = (int(row[start_x]), round(start_x / 3), round(r / 3))
            old = runs.get(key)
            if old is None or y - old[3] > max(
                12, min(sh // 5, int((r - start_x) * 0.24))
            ):
                old = [int(start_x), y, int(r), y, int(row[start_x])]
                runs[key] = old
                candidates.append(old)
            old[3] = y + 1
    boxes = []
    for start_x, t, r, b, c in sorted(
        candidates, key=lambda v: -(v[2] - v[0]) * (v[3] - v[1])
    ):
        if (
            b - t < 5
            or (r - start_x) * (b - t) < 90
            or np.mean(mask[t:b, start_x:r] == c) < 0.6
        ):
            continue
        left, top, right, bottom = [
            round(v) for v in (start_x * w / sw, t * h / sh, r * w / sw, b * h / sh)
        ]
        box = dict(
            x=left,
            y=top,
            w=right - left,
            h=bottom - top,
            bg=color(np.median(np.asarray(small)[t:b, start_x:r], axis=(0, 1))),
        )
        # A label splits the background of a button into several runs.
        pad = round(4 * w / sw)
        if any(
            z["bg"] == box["bg"]
            and left >= z["x"] - pad
            and top >= z["y"] - pad
            and right <= z["x"] + z["w"] + pad
            and bottom <= z["y"] + z["h"] + pad
            for z in boxes
        ):
            continue
        boxes.append(box)
        if len(boxes) >= 50:
            break
    # Remove flat dark backgrounds for OCR, keeping text aligned to source pixels.
    gray = np.asarray(pic.convert("L"))
    raster = gray.copy() if np.median(gray) > 128 else 255 - gray
    for box in boxes:
        x, y, bw, bh = [box[k] for k in ("x", "y", "w", "h")]
        region = gray[y : y + bh, x : x + bw]
        level = int(np.median(region))
        contrast = (
            region.astype("int16") - level
            if level < 140
            else level - region.astype("int16")
        )
        pad = min(10, round(4 * w / sw))
        if bw > 30 and bh > 16:
            raster[max(0, y - pad) : y + bh + pad, max(0, x - pad) : x + bw + pad] = 255
        raster[y : y + bh, x : x + bw] = np.clip(255 - contrast * 2, 0, 255)
    buf = io.BytesIO()
    Image.fromarray(raster).save(buf, "PNG")
    args = ["tesseract", "stdin", "stdout", "--psm", "11", "-l", "eng"]
    models = ROOT / "models"
    if (models / "rus.traineddata").exists():
        args[-1] = "rus+eng" if (models / "eng.traineddata").exists() else "rus"
        args += ["--tessdata-dir", str(models)]
    lines = []
    warning = ""
    try:
        # A tessdata directory may contain only traineddata files, without configs/tsv.
        p = subprocess.run(
            args + ["-c", "tessedit_create_tsv=1"],
            input=buf.getvalue(),
            timeout=30,
            capture_output=True,
            check=True,
            env={**os.environ, "OMP_THREAD_LIMIT": "2"},
        )
        prior = None
        for row in p.stdout.decode(errors="replace").splitlines()[1:]:
            v = row.split("\t", 11)
            if len(v) != 12 or v[0] != "5" or float(v[10]) < 28 or not v[11].strip():
                continue
            x, y, bw, bh = map(int, v[6:10])
            if not bw or not bh:
                continue
            if (
                lines
                and v[1:5] == prior
                and x - lines[-1]["x"] - lines[-1]["w"] < bh * 2
            ):
                line = lines[-1]
                line["h"] = max(y + bh, line["y"] + line["h"]) - min(y, line["y"])
                line["y"] = min(y, line["y"])
                line["w"] = max(line["w"], x + bw - line["x"])
                line["text"] += " " + v[11]
            else:
                patch = img[y : y + bh, x : x + bw].reshape((-1, 3)).astype("float32")
                diff = np.abs(patch - np.median(patch, axis=0)).sum(axis=1)
                ink = color(np.median(patch[diff >= np.percentile(diff, 90)], axis=0))
                lines.append(dict(x=x, y=y, w=bw, h=bh, text=v[11], ink=ink))
            prior = v[1:5]
            if len(lines) >= 160:
                warning = "Показаны первые 160 строк."
                break
    except (OSError, subprocess.SubprocessError, ValueError):
        warning = "OCR недоступен. Можно поправить оформление и добавить текст вручную."
    if not lines and not warning:
        warning = "Не удалось распознать текст. Добавьте строки вручную."
    for line in lines:
        for box in boxes:
            if (
                abs(box["x"] + box["w"] / 2 - line["x"] - line["w"] / 2)
                < box["w"] * 0.1
                and abs(box["y"] + box["h"] / 2 - line["y"] - line["h"] / 2)
                < box["h"] * 0.18
                and 1.2 * line["h"] < box["h"] < 5 * line["h"]
                and box["w"] > line["w"]
            ):
                line["button"] = True
                break
    return dict(
        width=w, height=h, bg=background, boxes=boxes, lines=lines, warning=warning
    )


@router.post("/plugins/daily/layout")
async def screenshot(file: UploadFile):
    if vision.locked():
        raise Problem("Уже обрабатывается снимок. Повторите через несколько секунд.")
    async with vision:
        data = await file.read(490001)
        if len(data) > 490000:
            raise Problem("Уменьшите размер изображения.")
        return await asyncio.to_thread(layout, data)


def local_desktop(request):
    return (
        os.getenv("MANGO_DESKTOP") == "1"
        and request.client
        and request.client.host == "127.0.0.1"
        and request.headers.get("host") == "127.0.0.1:3092"
    )


class OpenProfile(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: str = Field(pattern=r"^[a-z][a-z0-9_-]{0,29}$")
    site: Literal["home", "youtube", "photos", "telegram", "extensions"]


@router.post("/daily/desktop")
async def open_profile(request: Request, profile: OpenProfile):
    if (
        not local_desktop(request)
        or request.headers.get("origin") != "http://127.0.0.1:3092"
    ):
        raise Problem("Запустите Mango на своём компьютере через desktop94.py.")
    import desktop94

    try:
        process = desktop94.launch(profile.name, profile.site)
    except ValueError as e:
        raise Problem(str(e))
    except OSError:
        raise Problem("Не удалось открыть локальный Chromium.")

    async def reap():
        while process.poll() is None:
            await asyncio.sleep(2)

    asyncio.create_task(reap())
    await asyncio.sleep(0.3)
    if process.poll() not in (0, None):
        raise Problem("Не удалось открыть окно. Проверьте установку Chromium.")
    return dict(started=True)
