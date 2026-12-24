"""Local dashboard, module integrity checks and versioned opt-in device sync."""

import asyncio
import hashlib
import json
import shutil
import time
from pathlib import Path
from typing import Annotated, Literal
import psutil
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, ConfigDict, Field, model_validator

# The release checker can hash the UI without importing the web server.
# Import the runtime only when a handler actually needs it.

root = Path(__file__).resolve().parent
router = APIRouter(prefix="/agent/api/plugins/control")
KEY = "workspace102"
cache = {}
lock = asyncio.Lock()


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, allow_inf_nan=False)


class Score(Strict):
    lang: Literal["py", "js", "sql", "java", "cpp", "cs", "go", "php"]
    kind: Literal[
        "median",
        "threshold",
        "streak",
        "window",
        "pairs",
        "balance",
        "pick",
        "groups",
        "top",
    ]
    id: int = Field(ge=0, le=4294967295)
    time: int = Field(ge=0, le=10**14)
    ok: bool
    passed: int = Field(ge=0, le=6)
    exam: bool = False


Color = Annotated[str, Field(pattern="^#[a-fA-F0-9]{6}$")]
Position = Annotated[float, Field(ge=0, le=16384)]


class Rect(Strict):
    x: Position
    y: Position
    w: Position = 0
    h: Position
    bg: Color


class Line(Strict):
    x: Position
    y: Position
    w: Position = 0
    h: Position
    text: str = Field(max_length=4096)
    ink: Color
    button: bool = False
    action: Literal["", "theme", "toggle"] = ""
    target: int = Field(default=0, ge=0, le=320)


class Project(Strict):
    name: str = Field(min_length=1, max_length=60)
    width: int = Field(gt=0, le=16384)
    height: int = Field(gt=0, le=16384)
    bg: Color
    lines: list[Line] = Field(max_length=260)
    boxes: list[Rect] = Field(max_length=60)


class Snapshot(Strict):
    compact: bool
    projects: list[Project] = Field(max_length=12)
    history: list[Score] = Field(max_length=200)

    @model_validator(mode="after")
    def size(self):
        if len(self.model_dump_json().encode()) > 480000:
            raise ValueError("Слишком много данных")
        return self


class Upload(Strict):
    version: int = Field(ge=0)
    data: Snapshot


def version():
    import app as a

    return a.get(KEY, KEY, False) or {
        "id": KEY,
        "version": 0,
        "updated": 0,
        "data": None,
    }


@router.get("/sync")
async def download():
    return version()


@router.post("/sync")
async def upload(body: Upload):
    import app as a

    # One writer, including the version comparison. Do not yield in the transaction.
    a.db.execute("BEGIN IMMEDIATE")
    try:
        old = version()
        if old["version"] != body.version:
            raise HTTPException(
                409,
                "На другом устройстве появились изменения. Сначала объедините версии.",
            )
        if old["version"]:
            a.save(KEY, {**old, "id": KEY + "-previous"})
        result = dict(
            id=KEY,
            version=body.version + 1,
            updated=a.now(),
            data=body.data.model_dump(),
        )
        a.save(KEY, result)
        a.db.commit()
        return dict(version=result["version"], updated=result["updated"])
    except BaseException:
        a.db.rollback()
        raise


groups = {
    "suite9.js": "dashboard room store sync builder timeline",
    "studio93.js": "widgets autocut sculpt",
    "desk92.js": "javadesk",
    "assets93.js": "assets",
    "office9.js": "office9",
    "modelview9.js": "modelview",
    "tripo11.js modelview9.js plugins6.css": "tripo",
    "android8.js": "android",
    "router7.js network8.js network93.js": "routers",
    "recent6.js": "recent",
    "diagnostics6.js diagnostics6.css": "diagnostics",
    "unity6.js": "unity",
    "pdf.min.mjs pdf.worker.min.mjs": "pdf",
    "sheet6.js sheet6.html univer.full.umd.js": "sheets",
    "pptxgen.bundle.js": "slides",
    "video.js": "video",
    "creator.js": "creator",
    "connections93.js": "links",
    "ui.js terminal11.js browser93.js browser93.css media12.js media12.css activity102.js start102.css valley102.svg tabagent.js Mango-YouTube.zip control102.js control102.css": "web",
    "tools6.js": "mail drive ai finance pets developer health templates pages office",
}


def dependencies():
    return {
        key: set(("ui.js plus.js plugins6.js tools6.js " + files).split()) | ({"team11.js","team11.css","models11.json"} if key=="dashboard" else set())
        for files, keys in groups.items()
        for key in keys.split()
    }


def hashes():
    result = {}
    for name in set().union(*dependencies().values()):
        try:
            with (root / "public" / name).open("rb") as file:
                result[name] = hashlib.file_digest(file, "sha256").hexdigest()
        except OSError:
            result[name] = None
    return result


def inspect():
    try:
        known = json.loads((root / "modules102.json").read_text())
    except (OSError, ValueError):
        known = {}
    return {k for k, h in hashes().items() if not h or h != known.get(k)}


async def monitor():
    while True:
        await integrity()
        await asyncio.sleep(300)


async def integrity(refresh=False):
    async with lock:
        if not cache or time.monotonic() - cache["stamp"] > (5 if refresh else 300):
            broken = await asyncio.to_thread(inspect)
            cache.update(stamp=time.monotonic(), broken=broken, checked=int(time.time()))


@router.get("/health")
async def health(refresh: bool = False):
    import app as a
    import daily94
    import plugins6

    await integrity(refresh)
    dep = dependencies()
    rows = []
    for key, desc in plugins6.BUILT.items():
        try:
            enabled = plugins6.view(key)["enabled"]
            issue = sorted(dep[key] & cache["broken"])
        except Exception:
            enabled = False
            issue = ["Регистрация модуля"]
        rows.append(
            dict(
                id=key,
                name=desc["name"],
                group=desc["group"],
                enabled=enabled,
                issues=issue,
            )
        )
    return dict(
        items=rows,
        checked=cache["checked"],
        disk=shutil.disk_usage(root).free,
        ram=daily94.capacity(),
        rss=psutil.Process().memory_info().rss,
        tabs=len(a.tabs),
        database=a.db.execute("PRAGMA quick_check(1)").fetchone()[0] == "ok",
    )


@router.get("/jobs")
async def jobs():
    import brain10
    import daily94

    pending = brain10.active()
    ids = {j["id"] for j in pending}
    recent = [j for j in brain10.rows(brain10.JOB, 12) if j["id"] not in ids]
    return dict(
        items=[
            dict(**brain10.friendly(j), warning=j.get("warning", False))
            for j in pending + recent[:6]
        ],
        running=len(brain10.current),
        waiting=sum(j["state"] == "waiting" for j in pending),
        daily=daily94.active,
        parallel=daily94.capacity() > 2000 * 1024**2,
    )
