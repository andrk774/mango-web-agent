"""Analysis of a file explicitly selected by the user. No access to browser storage."""
import asyncio
import shutil
import tempfile
from pathlib import Path

from fastapi import APIRouter, File, Form, UploadFile
from net import Problem
import documents

router = APIRouter(prefix="/agent/api/knowledge")
MAX = 24 * 1024**2
AUDIO = {".ogg": "ogg", ".oga": "ogg", ".opus": "ogg", ".wav": "wav", ".mp3": "mp3", ".m4a": "mov"}
VIDEO = {".mp4", ".mov", ".webm"}
gate = asyncio.Lock()


def read_material(path, ext):
    """Return plain text only, never raw frame or sound data."""
    if ext[1:] in documents.TYPES:
        if path.stat().st_size > 10 * 1024**2:
            raise Problem("Документы и изображения принимаются до 10 МиБ.")
        data = path.read_bytes()
        _, text, dimensions = documents.parse("material" + ext, data)
        if dimensions:
            text = documents.ocr(data)
        return text.strip(), "Распознавание изображения" if dimensions else "Извлечённый текст · до 120 000 знаков, для PDF до 40 страниц"
    import video_local as video
    if ext in AUDIO:
        flags = ["-v","error","-protocol_whitelist","file","-f",AUDIO[ext]]
        pcm = video.invoke(video.ff(path, flags, 0) + [
            "-map","0:a:0","-vn","-t","120","-ac","1","-ar","16000","-f","s16le","pipe:1"
        ])
        samples = video.np.frombuffer(pcm, dtype="<i2").astype(video.np.float32) / 32768
        if not len(samples) or video.rms(samples) < -61:
            raise Problem("Запись почти беззвучна. Речь не распознана.")
        if not (documents.ROOT/"models/ggml-tiny.bin").is_file():
            raise Problem("Модель Whisper Tiny не установлена.")
        speech = video.transcript(samples, 0, len(samples) / 16000)
        return timed(speech), "Whisper · первые 120 секунд"
    if ext not in VIDEO:
        raise Problem("Неизвестный формат файла.")
    result = video.process(path, "inspect", 0, 0, 4, True, True, "", video.vision_available())
    rows = []
    for frame in result["frames"]:
        info = " · ".join(filter(None, [", ".join(frame["labels"]),frame["text"]]))
        if info:
            rows.append(f'{frame["time"]:.1f} с · {info}')
    if result["speech"]:
        rows.append("Речь\n" + timed(result["speech"]))
    detail = "Видео · до 4 кадров и первые 120 секунд. Метки изображения приблизительны."
    return "\n".join(rows), " ".join([detail, *result["notes"]])


def timed(rows):
    return "\n".join(f'{r["start"]:.1f} с · {r["text"]}' for r in rows)


def excerpt(text):
    if len(text) <= 1650:
        return text
    return "\n…\n".join(text[i:i+540] for i in (0, len(text)//2-270, len(text)-540))


@router.post("/material")
async def material(file: UploadFile = File(...), summarize: bool = Form(True)):
    import app
    ext = Path(file.filename or "").suffix.lower()
    if ext not in VIDEO and ext not in AUDIO and ext[1:] not in documents.TYPES:
        raise Problem("Выберите видео, звук, изображение или документ из списка.")
    if not file.size or file.size > MAX:
        raise Problem("Нужен непустой файл до 24 МиБ.")
    if gate.locked():
        raise Problem("Разбор другого вложения ещё идёт. Повторите чуть позже.")
    if shutil.disk_usage(app.DB.parent).free < 256*1024**2 + 3*file.size:
        raise Problem("Недостаточно места для временного файла.")
    async with gate:
        with tempfile.TemporaryDirectory(dir=app.DB.parent, prefix=".material-") as folder:
            path = Path(folder) / "upload"
            try:
                with path.open("xb") as out:
                    while data := await file.read(1024**2):
                        out.write(data)
                await file.close()
                text, detail = await asyncio.to_thread(read_material, path, ext)
            except Problem:
                raise
            except Exception:
                raise Problem("Не удалось прочитать вложение. Проверьте формат или выберите другой файл.") from None
        if not text:
            raise Problem("Не удалось извлечь текст, речь или подписи кадров. " + detail)
        text = text[:120000]
        answer = ""
        if summarize:
            try:
                answer = await app.ai.private_summary(
                    "Составь краткий конспект выбранного вложения по фрагментам. Выдели выводы и неопределённость.",
                    excerpt(text))
            except Exception:
                detail += " Локальная модель не завершила конспект. Извлечённые данные доступны."
        return dict(text=text, detail=detail, summary=answer, partial=len(text)>1650)
