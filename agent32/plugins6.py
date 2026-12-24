"""Mango 7. Trusted built-ins and non-executable, versioned text packages."""

import asyncio
import time
import os
from collections import deque
import hashlib
import io
import re
from typing import Literal

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import Response
from pydantic import BaseModel, ConfigDict, Field, ValidationError, model_validator
from starlette.datastructures import UploadFile

import app as a
import diagnostics6
import documents as docs
import extensions as ext
import mango_unity as unity
import recent6
import workspace6 as work
import android91
from net import Problem

router = APIRouter(prefix="/agent/api/plugins")
# The last column identifies shortcuts. They inherit the existing service controls.
CATALOG = [
    ("dashboard", "Обзор", "Личное", "Состояние сервера, открытые вкладки, быстрый запуск и модели по задачам.", ""),
    ("office9", "Mango Office Studio", "Офис", "Визуальный редактор документов, слайдов и таблиц.", ""),
    ("room", "Pages Live", "Офис", "Совместные черновики между устройствами, сравнение и разрешение конфликтов.", ""),
    ("widgets", "Мои виджеты", "Личное", "Мобильная панель задач, избранные инструменты и виджет Android.", ""),
    ("autocut", "Автомонтаж", "Интернет", "Поиск пауз и проверка склеек. MP4 и проект для HyperFrames.", ""),
    ("tripo", "Tripo3D", "Разработка", "Создание 3D-моделей по тексту или фото, скачивание GLB и локальный просмотр GLB и OBJ.", ""),
    ("sculpt", "Sculta · генератор 3D", "Разработка", "Параметрические модели, материалы, экспорт GLB и переход в Forma 3D.", ""),
    ("assets", "Unity · проверка ресурсов", "Разработка", "Локальная проверка Assets и ZIP, GUID, зависимости и сравнение версий.", ""),
    ("javadesk", "Java · Linux", "Разработка", "Neovim и NvChad, подсказки jdtls, JADX, профили Hyprland и Waybar.", ""),
    ("builder", "Android Studio · проект", "Разработка", "Сборка тестового APK, проект Gradle и автономный Mango Offline.", ""),
    ("modelview", "Unity · просмотр 3D", "Разработка", "Локальная сцена для собственных моделей, материалов и анимаций.", ""),
    ("timeline", "Видеомонтажная шкала", "Интернет", "Поиск смены сцен, главы и экспорт таймкодов WebVTT.", ""),
    ("sync", "Синхронизация Drive", "Файлы и связь", "Пакетные копии, восстановление и перенос в CloudBox.", ""),
    ("store", "Магазин шаблонов", "Разработка", "Бесплатные пакеты MIT с просмотром и проверкой перед установкой.", ""),
    ("pages", "Pages", "Офис", "Страницы Markdown, рабочие пространства и история версий.", ""),
    (
        "office",
        "Office",
        "Офис",
        "Редактор документов с импортом текста и экспортом DOCX, ODT и PDF.",
        "",
    ),
    (
        "unity",
        "Unity",
        "Разработка",
        "Модели Forma 3D, текстуры и спрайты. Экспорт .unitypackage и ZIP для Unity Editor.",
        "",
    ),
    (
        "diagnostics",
        "Диагностика",
        "Разработка",
        "GPU и ИИ, совместимость .NET, время запросов, схема Python и редактор без сети.",
        "",
    ),
    (
        "android",
        "Mango Android",
        "Разработка",
        "Состав APK, сравнение сборок, разрешения, ресурсы и редактор XML.",
        "",
    ),
    (
        "routers",
        "Mango Router",
        "Интернет",
        "Mango Network · карта, камеры, Home Assistant, уведомления, DHCP, Wi-Fi, журналы и отчёты.",
        "",
    ),
    (
        "recent",
        "За 30 дней",
        "Интернет",
        "Обсуждения, вакансии и рынки по теме. Десять источников, группировка повторов и отчёт.",
        "",
    ),
    ("sheets", "Sheets", "Офис", "Таблицы CSV и XLSX, редактор Univer и итоги по столбцам.", ""),
    ("slides", "Slides", "Офис", "Соберите презентацию из текста и скачайте слайды PPTX.", ""),
    ("pdf", "PDF", "Офис", "Просмотр страниц, извлечение текста и сборка нескольких PDF.", ""),
    (
        "drive",
        "Drive",
        "Файлы и связь",
        "Библиотека файлов, поиск и подключение CloudBox по WebDAV.",
        "",
    ),
    (
        "mail",
        "Mail",
        "Файлы и связь",
        "Письма EML, входящие IMAP и отправка через SMTP с подтверждением.",
        "",
    ),
    (
        "developer",
        "Developer",
        "Разработка",
        "ИИ-автодополнение кода, правки проекта, план работ, Git и Playwright.",
        "",
    ),
    (
        "templates",
        "Templates",
        "Разработка",
        "Создавайте и устанавливайте плагины с полями для подстановки.",
        "",
    ),
    (
        "ai",
        "AI Platform",
        "Разработка",
        "Запросы к локальной модели, выбор GGUF или Ollama и счётчик вызовов.",
        "",
    ),
    ("health", "Health", "Личное", "Динамика шагов и сна из Open mHealth прямо в этом браузере.", ""),
    (
        "finance",
        "Finance",
        "Личное",
        "Доходы и расходы, итоги по категориям и импорт из Firefly III.",
        "",
    ),
    ("pets", "Pets", "Личное", "Питомец и таймер для работы с перерывами. Проект для Godot.", ""),
    ("web", "Web Agent", "Интернет", "Поиск и многошаговые задачи в Chromium.", "agent"),
    ("video", "Video Studio", "Интернет", "Разбор видео, кадров и звука на своём сервере.", "video"),
    (
        "creator",
        "Creator",
        "Интернет",
        "Статистика каналов, идеи публикаций и дизайн обложек.",
        "creator",
    ),
    (
        "links",
        "Интеграции",
        "Интернет",
        "GitHub, Gmail, автоматизация и другие подключения.",
        "integrations",
    ),
]
BUILT = {
    k: dict(id=k, name=n, group=g, summary=s, shortcut=mode, version="3.0.0" if k=="routers" else "9.3.0", license="MIT")
    for k, n, g, s, mode in CATALOG
}
BUILT["tripo"]["version"] = "1.0.0"
EDITORS = {"pages", "office", "developer", "slides", "sheets"}


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)


SLOT = re.compile(r"\{\{([a-z][a-z0-9_]{0,24})\}\}")


class Package(Strict):
    id: str = Field(pattern=r"^user-[a-z][a-z0-9-]{1,35}$")
    name: str = Field(min_length=1, max_length=55)
    summary: str = Field(min_length=1, max_length=180)
    version: str = Field(pattern=r"^(0|[1-9][0-9]{0,3})\.(0|[1-9][0-9]{0,3})\.(0|[1-9][0-9]{0,3})$")
    license: Literal["MIT", "Apache-2.0", "BSD-3-Clause", "CC0-1.0"]
    action: Literal["template"]
    template: str = Field(min_length=1, max_length=5000)

    @model_validator(mode="after")
    def valid(self):
        other = SLOT.sub("", self.template)
        if (
            "{{" in other
            or "}}" in other
            or not self.name.strip()
            or not self.summary.strip()
            or not 1 <= len(set(SLOT.findall(self.template))) <= 12
        ):
            raise ValueError("Укажите 1–12 полей вида {{topic}}. Имя начинается с латинской строчной буквы.")
        return self


class Install(Strict):
    package: Package
    digest: str
    approved: Literal[True]


class Settings(Strict):
    enabled: bool | None = None
    pinned: bool | None = None


class Values(Strict):
    values: dict[str, str]


def view(k):
    if k in BUILT:
        info = BUILT[k]
    else:
        pkg = a.get("package", k)
        info = dict(
            **pkg, group="Мои", shortcut="", fields=list(dict.fromkeys(SLOT.findall(pkg["template"])))
        )
    pref = a.get("plugpref", "pref-" + k, False) or {}
    return dict(**info, enabled=pref.get("enabled", True), pinned=pref.get("pinned", False))


def active(k):
    info = view(k)
    if not info["enabled"]:
        raise HTTPException(409, "Плагин выключен.")
    return info


@router.get("")
async def catalog():
    ids = [*BUILT, *(p["id"] for p in a.listing("package"))]
    return dict(
        version=6,  # Catalog format is stable across product releases.
        release="12.0.0-preview.2",routes=a.ai.routes,apk_ready=android91.ready(),
        local_box=work.localbox91.box.selected(),
        task_models={k: a.ai.route_status(k) for k in ("general", "mail", "code", "documents", "video")},
        items=[view(k) for k in ids],
        services=work.ready(),
        model=a.ai.ollama or a.ai.choice,
        engine="Ollama" if a.ai.ollama else "llama.cpp",
        available=a.ai.available,
        usage=a.get("statistics", "ai6", False) or {},
    )


# A capped transfer to this instance only. There is no target URL or stored payload.
_speed_checks = deque()
_probe = os.urandom(1048576)


def speed_quota():
    active("routers")
    now = time.monotonic()
    while _speed_checks and _speed_checks[0] <= now - 60:
        _speed_checks.popleft()
    if len(_speed_checks) >= 48:
        raise HTTPException(429, "Повторите замер через минуту.")
    _speed_checks.append(now)


@router.get("/routers/speed/{mode}")
async def download_probe(mode: Literal["ping", "down"]):
    speed_quota()
    return Response(b"" if mode == "ping" else _probe, media_type="application/octet-stream")


@router.post("/routers/speed/up")
async def upload_probe(request: Request):
    speed_quota()
    if request.headers.get("content-length") != "262144" or len(await request.body()) != 262144:
        raise HTTPException(400, "Неверный размер тестового блока.")
    return Response(b"", media_type="application/octet-stream")


@router.post("/review")
async def review(p: Package):
    old = a.get("package", p.id, False)
    if old and tuple(map(int, p.version.split("."))) <= tuple(map(int, old["version"].split("."))):
        raise HTTPException(409, "Для обновления увеличьте номер версии.")
    package = p.model_dump()
    digest = hashlib.sha256(a.dump([package, old]).encode()).hexdigest()
    return dict(
        package=package,
        previous=old and old["version"],
        digest=digest,
        fields=list(dict.fromkeys(SLOT.findall(p.template))),
        permissions=["Подстановка введённого текста"],
    )


@router.post("/install")
async def install(s: Install):
    data = await review(s.package)
    if data["digest"] != s.digest:
        raise HTTPException(409, "Пакет изменился. Повторите проверку.")
    if not data["previous"] and len(a.listing("package")) >= 50:
        raise Problem("Установлено уже 50 пакетов.")
    a.save("package", data["package"])
    return view(s.package.id)


@router.post("/{k}/settings")
async def settings(k: str, s: Settings):
    item = view(k)
    if item["shortcut"] and s.enabled is not None:
        raise Problem("Ярлык использует собственные настройки раздела.")
    pref = {key: item[key] for key in ("enabled", "pinned")}
    a.save("plugpref", dict(id="pref-" + k, **(pref | s.model_dump(exclude_none=True))))
    return view(k)


@router.delete("/{k}")
async def uninstall(k: str):
    a.get("package", k)
    a.delete("package", k)
    a.delete("plugpref", "pref-" + k)
    return dict(ok=True)


@router.post("/{k}/run")
async def render(k: str, body: Values):
    info = active(k)
    if "fields" not in info or set(body.values) != set(info["fields"]):
        raise Problem("Проверьте набор полей.")
    if any(len(v) > 4000 for v in body.values.values()):
        raise Problem("Значение длиннее 4000 символов.")
    total = sum(len(body.values[f]) for f in SLOT.findall(info["template"]))
    if total > 40000:
        raise Problem("Результат слишком большой.")
    return dict(text=SLOT.sub(lambda m: body.values[m[1]], info["template"]))


class Draft(Strict):
    id: str = ""
    revision: int = Field(default=0, ge=0)
    title: str = Field(min_length=1, max_length=110)
    space: str = Field(default="Личное", max_length=50)
    text: str = Field(max_length=90000)


def editor(k):
    if k not in EDITORS:
        raise Problem("Здесь нет редактора.")
    active(k)
    return "draft-" + k


@router.get("/{k}/drafts")
async def drafts(k: str):
    return a.listing(editor(k))


@router.get("/{k}/drafts/{key}")
async def read(k: str, key: str):
    kind = editor(k)
    return dict(**a.get(kind, key), **a.payload(kind, key))


@router.delete("/{k}/drafts/{key}")
async def remove(k: str, key: str, revision: int):
    kind = editor(k)
    if a.get(kind, key)["revision"] != revision:
        raise HTTPException(409, "Запись уже изменилась.")
    a.delete(kind, key)
    return dict(ok=True)


@router.post("/{k}/drafts")
async def save_draft(k: str, d: Draft):
    kind = editor(k)
    if not d.title.strip():
        raise Problem("Введите название.")
    if not d.id and len(a.listing(kind)) >= 50:
        raise Problem("В редакторе уже 50 записей.")
    old = await read(k, d.id) if d.id else {}
    if d.revision != old.get("revision", 0):
        raise HTTPException(409, "В другой вкладке сохранена новая версия. Сохраните свою как копию.")
    history = old.pop("history", [])
    item = dict(id=d.id or a.uid(), title=d.title, space=d.space, revision=d.revision + 1, updated=a.now())
    a.save(kind, item, dict(text=d.text, history=([old] + history)[:4] if old else []))
    return item


class Export(Strict):
    title: str = Field(min_length=1, max_length=110)
    text: str = Field(max_length=90000)
    fmt: Literal["pdf", "xlsx", "docx", "odt", "md", "csv"]
    store: bool = False


def deliver(title, fmt, raw, store, text=""):
    typ = docs.TYPES.get(fmt, "application/vnd.oasis.opendocument.text")
    name = (re.sub(r"[^\w .-]", "_", title).strip(". ") or "Mango") + "." + fmt
    if store:
        return ext.store_file(name, raw, typ, text, [])
    return Response(
        raw, media_type=typ, headers={"Content-Disposition": 'attachment; filename="Mango.' + fmt + '"'}
    )


@router.post("/{k}/export")
async def export(k: str, d: Export):
    editor(k)
    if d.fmt not in ({"csv", "xlsx"} if k == "sheets" else {"md", "docx", "pdf", "odt"}):
        raise Problem("Формат недоступен для этого плагина.")
    async with ext.service_lock:
        raw = await asyncio.to_thread(work.convert, d.title, d.text, d.fmt)
    return deliver(d.title, d.fmt, raw, d.store, d.text)


class Part(Strict):
    file: str
    pages: str = Field(default="", max_length=200)


class Merge(Strict):
    parts: list[Part] = Field(min_length=1, max_length=12)
    store: bool = False


@router.post("/pdf/assemble")
async def assemble(body: Merge):
    active("pdf")
    parts = []
    total = 0
    for p in body.parts:
        meta = a.get("file", p.file)
        total += meta["size"]
        if total > 24000000 or meta["type"] != "application/pdf":
            raise Problem("Нужны PDF до 24 МБ суммарно.")
        parts.append((ext.raw(p.file), p.pages))
    async with ext.service_lock:
        raw = await asyncio.to_thread(work.assemble, parts)
        text = (await asyncio.to_thread(docs.parse, "file.pdf", raw))[1] if body.store else ""
    return deliver("Mango", "pdf", raw, body.store, text)


@router.post("/sheets/import")
async def sheet(data: Part):
    active("sheets")
    f = a.get("file", data.file)
    if f["name"].lower().endswith(".xlsx"):
        return dict(text=await asyncio.to_thread(work.xlsx_csv, ext.raw(data.file)))
    if not f["name"].lower().endswith(".csv"):
        raise Problem("Выберите CSV или XLSX.")
    return dict(text=ext.raw(data.file).decode("utf-8-sig"))


class Prompt(Strict):
    question: str = Field(min_length=1, max_length=600)
    text: str = Field(max_length=15000)


@router.post("/{k}/ask")
async def ask(k: str, d: Prompt):
    active(k)
    if k not in {"ai", "developer", "mail", "recent"}:
        raise Problem("Запросы к модели здесь отключены.")
    active("ai")
    answer = await a.ai.ask(d.question, d.text, task={'developer':'code','mail':'mail'}.get(k,'general'))
    if not answer:
        raise Problem("Модель не вернула ответ.")
    stats = a.get("statistics", "ai6", False) or dict(id="ai6", calls=0, characters=0)
    stats["calls"] += 1
    stats["characters"] += len(d.text) + len(d.question)
    a.save("statistics", stats)
    return dict(answer=answer, usage=stats)


class Letter(Strict):
    to: str = Field(default="", max_length=254)
    title: str = Field(min_length=1, max_length=150)
    text: str = Field(min_length=1, max_length=24000)


@router.post("/mail/eml")
async def eml(d: Letter):
    active("mail")
    msg = work.mail(d.to, d.title, d.text)
    msg["X-Unsent"] = "1"
    return Response(
        msg.as_bytes(),
        media_type="message/rfc822",
        headers={"Content-Disposition": 'attachment; filename="Mango.eml"'},
    )


def check(k, service):
    active(k)
    if not work.ready().get(service):
        raise Problem("Подключение не настроено на сервере.")


async def request_external(fn, *args):
    try:
        if asyncio.iscoroutinefunction(fn):
            return await fn(*args)
        return await asyncio.to_thread(fn, *args)
    except Problem:
        raise
    except Exception:
        raise Problem("Сервис не подтвердил операцию. Проверьте состояние подключения.") from None


@router.get("/developer/git")
async def git():
    check("developer", "git")
    return dict(summary=await request_external(work.git))


@router.post("/mail/inbox")
async def inbox():
    check("mail", "imap")
    return await request_external(work.inbox)


@router.post("/finance/import")
async def finance():
    check("finance", "firefly")
    return await request_external(work.remote, "firefly")


# Explicit, single-use approval binds the entire outbound snapshot, never a mutable form.
pending = {}


def preview(kind, data):
    for key, (_, expires, _) in list(pending.items()):
        if expires <= a.now():
            pending.pop(key)
    if len(pending) >= 20:
        raise Problem("Подождите две минуты перед созданием нового запроса.")
    ticket = a.uid()
    pending[ticket] = (kind, a.now() + 120, data)
    return dict(ticket=ticket, **data)


@router.post("/drive/preview")
async def prepare_file(d: Part):
    check("drive", "cloudbox")
    f = a.get("file", d.file)
    if work.eco32.configured() or work.localbox91.box.selected():
        import suite9
        dest = suite9.destination()
        row = suite9.copy_row(f, dest)
        if a.get("copy9", row["id"], False):
            raise Problem("Эта версия уже в CloudBox. Скачайте её в разделе синхронизации.")
        return preview("drive", dict(**row, destination=dest))
    return preview("drive", dict(file=f["id"], name=f["name"], sha256=f["sha256"], size=f["size"]))


@router.post("/mail/preview")
async def prepare_mail(d: Letter):
    check("mail", "smtp")
    if not d.to:
        raise Problem("Укажите адрес получателя.")
    work.mail(d.to, d.title, d.text)
    return preview("mail", d.model_dump())


class Confirmation(Strict):
    ticket: str
    approved: Literal[True]


@router.post("/{k}/confirm")
async def confirm(k: str, d: Confirmation):
    kind, expires, data = pending.pop(d.ticket, (None, 0, None))
    if kind != k or expires <= a.now():
        raise Problem("Подтверждение больше не действует.")
    if k == "drive":
        check("drive", "cloudbox")
        raw = ext.raw(data["file"])
        if hashlib.sha256(raw).hexdigest() != data["sha256"]:
            raise Problem("Файл изменился.")
        if work.eco32.configured() or work.localbox91.box.selected() or "destination" in data:
            import suite9
            if data.get("destination") != suite9.destination() or not (work.eco32.configured() or work.localbox91.box.selected()):
                raise Problem("Повторите проверку хранилища.")
            result = await request_external(work.remote, "cloudbox", data["name"], raw)
            a.save("copy9", dict(**data, updated=a.now()))
            return result
        return await request_external(work.remote, "cloudbox", data["name"], raw)
    check("mail", "smtp")
    await request_external(work.send, data["to"], data["title"], data["text"])
    return dict(sent=True)


class CheckPage(Strict):
    url: str = Field(default=a.DEMO, max_length=1800)
    expected: str = Field(min_length=1, max_length=180)
    mobile: bool = False


checks = asyncio.Semaphore(1)


@router.post("/developer/check")
async def check_page(d: CheckPage):
    """Run a bounded text assertion using the existing public-page reader."""
    active("developer")
    if not d.expected.strip():
        raise Problem("Введите ожидаемый текст.")
    cmd = a.Command(mode="browser", urls=[d.url], ai=False).validate_task()
    async with checks:
        async with a.browser.page(cmd, {"mobile": d.mobile}) as tab:
            await tab.goto(cmd.urls[0])
            text = await tab.p.locator("body").inner_text(timeout=5500)
            expected = " ".join(d.expected.split()).casefold()
            return dict(
                passed=expected in " ".join(text.split()).casefold(),
                title=(await tab.p.title())[:220],
                mobile=d.mobile,
            )


class Space(Strict):
    space: str = Field(min_length=1, max_length=50)


@router.post("/pages/workspace")
async def workspace(s: Space):
    import zipfile

    active("pages")
    records = [d for d in a.listing("draft-pages") if d["space"] == s.space]
    if not records:
        raise Problem("В этом пространстве ещё нет сохранённых страниц.")
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as archive:
        for i, d in enumerate(records, 1):
            name = re.sub(r"[^\w .-]", "_", d["title"]).strip(". ")[:65] or "Страница"
            archive.writestr(f"{i:02d} {name}.md", a.payload("draft-pages", d["id"])["text"].encode())
    return Response(
        buf.getvalue(),
        media_type="application/zip",
        headers={"Content-Disposition": 'attachment; filename="Mango-Pages.zip"'},
    )


# Only one archive is decoded at a time. Form uploads are closed before conversion.
unity_slot = asyncio.Semaphore(1)


@router.get("/unity/sources")
async def unity_sources():
    active("unity")
    return {
        "samples": list(unity.samples()),
        "files": [
            {field: f[field] for field in ("id", "name", "size", "dims")}
            for f in a.listing("file")
            if f["type"] in ("image/png", "image/jpeg")
        ],
    }


@router.post("/unity/export/{fmt}")
async def unity_export(fmt: Literal["report", "unitypackage", "zip", "project"], request: Request):
    active("unity")
    async with unity_slot:
        async with request.form(max_files=unity.MAX_FILES, max_fields=1, max_part_size=8192) as form:
            try:
                config = form.get("options", "")
                if not isinstance(config, str):
                    raise Problem("Не удалось прочитать настройки.")
                options = unity.Options.model_validate_json(config)
            except ValidationError as err:
                raise Problem(
                    "Проверьте параметры набора. Название папки — до 48 латинских букв, цифр, дефисов и подчёркиваний."
                ) from err
            uploads = form.getlist("files")
            if any(not isinstance(f, UploadFile) for f in uploads) or set(form.keys()) - {
                "files",
                "options",
            }:
                raise Problem("Неверный формат загрузки.")
            if (options.source == "files") != bool(uploads) or (options.source == "drive") != bool(
                options.ids
            ):
                raise Problem("Выберите файлы только из указанного источника.")
            inputs = []
            if uploads:
                if sum(f.size or 0 for f in uploads) > unity.MAX_UPLOAD:
                    raise Problem("Общий размер файлов больше 40 МБ.")
                for f in uploads:
                    inputs.append((f.filename or "", await f.read()))
            if options.ids:
                items = [a.get("file", key) for key in options.ids]
                if sum(f["size"] for f in items) > unity.MAX_UPLOAD or any(
                    f["type"] not in ("image/png", "image/jpeg") for f in items
                ):
                    raise Problem("Из Drive доступны PNG и JPG до 40 МБ суммарно.")
                inputs = [(f["name"], ext.raw(f["id"])) for f in items]
        active("unity")
        bundle = await asyncio.to_thread(unity.prepare, options, inputs)
        if fmt == "report":
            return bundle.report
        payload = await asyncio.to_thread(bundle.bytes, fmt)
        name = "ExportedProject.zip" if fmt == "project" else f"Mango-{options.folder}.{fmt}"
        return Response(
            payload,
            media_type="application/zip" if fmt in ("zip", "project") else "application/octet-stream",
            headers={"Content-Disposition": f'attachment; filename="{name}"'},
        )


class PythonText(BaseModel):
    model_config = ConfigDict(extra="forbid")
    source: str = Field(min_length=1, max_length=48000)


@router.get("/diagnostics/system")
async def device():
    active("diagnostics")
    return await diagnostics6.system(a.ai)


@router.post("/diagnostics/source")
async def structure(body: PythonText):
    active("diagnostics")
    return await asyncio.to_thread(diagnostics6.source_map, body.source)


@router.post("/recent/search")
async def topic_search(d: recent6.Topic):
    active("recent")
    return await recent6.report(a.net, d)


class CodeRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    file: str = Field(min_length=1, max_length=160)
    prefix: str = Field("", max_length=8000)
    suffix: str = Field("", max_length=4000)
    selected: str = Field("", max_length=4000)
    related: str = Field("", max_length=5000)
    task: Literal["line", "function", "fix", "edit", "create"] = "line"
    instruction: str = Field("", max_length=600)


_code_slot = asyncio.Semaphore(1)


class SyntaxRequest(BaseModel):
    text: str = Field(min_length=1, max_length=30000)


@router.post("/developer/python-syntax")
async def check_python(req: SyntaxRequest):
    """Compile to bytecode without executing the supplied source."""
    active("developer")
    if not req.text.strip():
        raise Problem("Введите код Python.")
    try:
        compile(req.text, "<Mango Code>", "exec", dont_inherit=True)
    except SyntaxError as error:
        return dict(valid=False, line=error.lineno, column=error.offset, message=error.msg)
    except (ValueError, OverflowError, RecursionError, MemoryError):
        raise Problem("Слишком сложный файл для проверки.")
    return dict(valid=True)


@router.post("/developer/complete")
async def complete(req: CodeRequest, request: Request):
    active("developer")
    if req.task in ("fix", "edit") and not req.selected.strip():
        raise Problem("Выделите фрагмент для изменения.")
    if req.task in ("edit","create") and not req.instruction.strip():
        raise Problem("Опишите нужное изменение.")
    if not (req.prefix + req.suffix + req.selected + req.instruction).strip():
        raise Problem("Начните писать код или опишите задачу.")
    mode = {
        "line": "Complete only the unfinished line at <CURSOR>. Return only the missing characters. Do not repeat the prefix.",
        "function": "Complete the current function at <CURSOR>. Return only the missing code. Preserve indentation.",
        "fix": "Fix syntax and logic of SELECTED. Return its complete replacement only.",
        "create": "Write the complete source file from scratch as requested. Infer the language from its extension. Output only code, no Markdown or explanation.",
        "edit": "Edit SELECTED as requested. Return its complete replacement only.",
    }[req.task]
    prompt = mode + "\nFile: " + req.file + "\n" + req.instruction
    # Keep the nearest lines of the active file ahead of optional neighbouring files.
    context = (
        "SELECTED:\n"
        + req.selected
        + "\nACTIVE:\n"
        + req.prefix[-1800:]
        + "<CURSOR>"
        + req.suffix[:720]
        + "\nRELATED:\n"
        + req.related[:2500]
    )
    async with _code_slot:
        if await request.is_disconnected():
            raise HTTPException(499)
        route = a.ai.route_status('code')
        answer = await a.ai.ask(prompt, context, 96 if req.task == "line" else (1024 if req.task=="create" else 512), code=True)
    text = re.sub(r"^```[^\n]*\n|\n```\s*$", "", answer.strip()).replace("<CURSOR>", "")
    if req.task in ("line", "function"):
        current = req.prefix.split("\n")[-1]
        if req.prefix and text.startswith(req.prefix):
            text = text[len(req.prefix) :]
        elif current.strip() and text.startswith(current.lstrip()):
            text = text[len(current.lstrip()) :]
        if req.task == "line":
            text = text.partition("\n")[0]
        tail = req.suffix.partition("\n")[0]
        if tail and text.endswith(tail):
            text = text[: -len(tail)]
    if req.task in ("fix", "edit") and req.selected.endswith("\n") and text:
        text += "\n"
    return dict(suggestion=text, model=route["model"], engine=route["engine"])
