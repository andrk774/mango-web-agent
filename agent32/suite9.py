"""Mango 9 — native projects, local inference, personal mail and versioned copies."""

import asyncio
import email
import hashlib
import io
import os
import re
import time
import zipfile
from typing import Literal
from xml.sax.saxutils import escape

from fastapi import APIRouter, Response, Request
from pydantic import Field
import app as a
import engines
import extensions as ext
import plugins6 as plugins
import workspace6 as work
from net import Problem

router = APIRouter(prefix="/agent/api/plugins")
started = time.monotonic()


@router.get("/dashboard/runtime")
async def runtime():
    plugins.active("dashboard")
    return {
        "uptime": int(time.monotonic() - started),
        "tabs": len(a.tabs),
        "live": [j["id"] for j in a.recent_jobs() if j["state"] == "live" and j["id"] in a.tabs],
        "database": a.db.execute("SELECT 1").fetchone()[0] == 1,
    }


class Route(plugins.Strict):
    task: Literal["general", "code", "documents", "video", "mail"]
    engine: Literal["default", "local", "ollama"]
    model: str = Field(default="", max_length=180)


@router.post("/ai/route")
async def configure(d: Route):
    plugins.active("ai")
    if d.engine == "ollama":
        await engines.check(d.model)
    elif d.engine == "local" and d.model not in ext.models():
        raise Problem("Модель не установлена.")
    routes = dict(a.ai.routes)
    if d.engine == "default":
        routes.pop(d.task, None)
    else:
        routes[d.task] = [d.engine, d.model]
    a.save("model9", {"id": "model9", "routes": routes})
    a.ai.routes = routes
    return routes


class Project(plugins.Strict):
    package: str = Field(pattern=r"^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$", max_length=120)
    name: str = Field(min_length=1, max_length=64)
    text: str = Field(min_length=1, max_length=1800)
    color: str = Field(pattern=r"^#[a-fA-F0-9]{6}$")
    minimum: Literal[23, 26, 29, 31] = 26


def string(text):
    if not text.strip() or re.search(r"[\x00-\x08\x0b-\x1f\ufffe\uffff]", text):
        raise Problem("Проверьте текст приложения.")
    return (
        '"'
        + escape(
            text.strip().replace("\\", "\\\\").replace('"', '\\"').replace("'", "\\'").replace("\n", "\\n")
        )
        + '"'
    )


@router.post("/builder/project")
async def project(d: Project):
    plugins.active("builder")
    return generate_project(d)


def generate_project(d: Project):
    if set(d.package.split(".")) & set(
        "abstract assert boolean break byte case catch char class const continue default do double else enum extends final finally float for goto if implements import instanceof int interface long native new package private protected public return short static strictfp super switch synchronized this throw throws transient try void volatile while true false null".split()
    ):
        raise Problem("В имени пакета есть зарезервированное слово Java.")
    files = {
        "settings.gradle": """pluginManagement { repositories { google(); mavenCentral(); gradlePluginPortal() } }
dependencyResolutionManagement { repositories { google(); mavenCentral() } }
rootProject.name = 'MangoApp'
include ':app'
""",
        "build.gradle": "plugins { id 'com.android.application' version '8.7.3' apply false }\n",
        "app/build.gradle": f"""plugins {{ id 'com.android.application' }}
android {{
    namespace '{d.package}'
    compileSdk 35
    defaultConfig {{
        applicationId '{d.package}'
        minSdk {d.minimum}
        targetSdk 35
        versionCode 1
        versionName '1.0'
    }}
}}
""",
        "app/src/main/AndroidManifest.xml": """<manifest xmlns:android="http://schemas.android.com/apk/res/android">
  <application android:theme="@android:style/Theme.Material.Light.NoActionBar" android:allowBackup="false" android:label="@string/app_name">
    <activity android:name=".MainActivity" android:exported="true">
      <intent-filter>
        <action android:name="android.intent.action.MAIN"/>
        <category android:name="android.intent.category.LAUNCHER"/>
      </intent-filter>
    </activity>
  </application>
</manifest>
""",
        "app/src/main/java/" + d.package.replace(".", "/") + "/MainActivity.java": f"""package {d.package};
public class MainActivity extends android.app.Activity {{
    @Override public void onCreate(android.os.Bundle state) {{
        super.onCreate(state);
        setContentView(R.layout.main);
    }}
}}
""",
        "app/src/main/res/values/strings.xml": f"""<resources>
   <string name="app_name" formatted="false">{string(d.name)}</string>
   <string name="welcome" formatted="false">{string(d.text)}</string>
   <color name="accent">{d.color}</color>
</resources>
""",
        "app/src/main/res/layout/main.xml": """<ScrollView xmlns:android="http://schemas.android.com/apk/res/android"
 android:layout_width="match_parent" android:layout_height="match_parent" android:background="#FAFAFF" android:fillViewport="true">
 <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:padding="28dp" android:orientation="vertical" android:gravity="center_vertical">
  <TextView android:layout_width="match_parent" android:layout_height="wrap_content" android:textSize="32sp" android:textStyle="bold" android:textColor="@color/accent" android:text="@string/app_name"/>
  <TextView android:layout_width="match_parent" android:layout_height="wrap_content" android:paddingTop="14dp" android:textSize="18sp" android:textColor="#232337" android:text="@string/welcome"/>
 </LinearLayout>
</ScrollView>
""",
        "build-debug.sh": '#!/bin/sh\nset -eu\ncd "$(dirname "$0")"\nexec gradle :app:assembleDebug\n',
        "build-debug.bat": '@echo off\r\ncd /d "%~dp0"\r\ncall gradle :app:assembleDebug\r\n',
        "README.txt": "Mango · Android\nJDK 17, Android SDK 35, Gradle 8.9 в PATH. Укажите ANDROID_HOME.\nДля первой сборки нужен доступ к Google Maven и Maven Central.\nЗапустите sh build-debug.sh или build-debug.bat в Windows.\nМожно создать обёртку командой gradle wrapper --gradle-version 8.9 и открыть каталог в Android Studio.\nРезультат — app/build/outputs/apk/debug/app-debug.apk. Ключ выпуска не требуется.\n",
    }
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        for name, body in files.items():
            z.writestr("MangoApp/" + name, body)
    return Response(
        buf.getvalue(),
        media_type="application/zip",
        headers={"Content-Disposition": "attachment; filename=MangoApp.zip"},
    )


@router.post("/builder/apk")
async def build_apk(d: Project):
    """Build only the generated project, without running an uploaded build script."""
    import android91

    result = await project(d)
    binary = await android91.build(result.body, d)
    return Response(
        binary,
        media_type="application/vnd.android.package-archive",
        headers={
            "Content-Disposition": 'attachment; filename="MangoApp-debug.apk"',
            "X-Mango-APK-SHA256": hashlib.sha256(binary).hexdigest(),
        },
    )


def letter(raw):
    if not raw or len(raw) > 450000:
        raise Problem("Выберите письмо EML до 450 КБ.")
    try:
        msg = email.message_from_bytes(raw, policy=work.default)
        text = ""
        attachments = []
        for part in msg.walk():
            if part.get_filename() or part.get_content_disposition() == "attachment":
                attachments.append(str(part.get_filename() or "Вложение")[:180])
            elif not text and part.get_content_type() == "text/plain":
                text = part.get_content()[:30000]
        if not (msg["From"] or msg["Subject"]):
            raise ValueError()
        return {
            "subject": str(msg["Subject"] or "")[:160],
            "sender": work.parseaddr(str(msg["From"] or ""))[1][:254],
            "date": str(msg["Date"] or "")[:100],
            "text": text,
            "attachments": attachments[:40],
        }
    except Exception:
        raise Problem("Не получилось прочитать письмо.") from None


@router.post("/mail/eml/read")
async def read_letter(request: Request):
    plugins.active("mail")
    return await asyncio.to_thread(letter, await request.body())


def read_inbox(uid):
    with work.imaplib.IMAP4_SSL(
        os.environ["MANGO_IMAP_HOST"], 993, ssl_context=work.ssl.create_default_context(), timeout=15
    ) as server:
        server.login(os.environ["MANGO_MAIL_USER"], os.environ["MANGO_MAIL_PASSWORD"])
        if server.select("INBOX", readonly=True)[0] != "OK":
            raise ValueError()
        ok, entries = server.uid("FETCH", uid, "(BODY.PEEK[]<0.450001>)")
        if ok != "OK":
            raise ValueError()
        return letter(next(e[1] for e in entries if isinstance(e, tuple)))


@router.post("/mail/message/{uid}")
async def message(uid: str):
    plugins.check("mail", "imap")
    if not re.fullmatch("[1-9][0-9]{0,9}", uid):
        raise Problem("Некорректный номер письма.")
    return await plugins.request_external(read_inbox, uid)


class Selection(plugins.Strict):
    files: list[str] = Field(min_length=1, max_length=20)


def selected(d):
    rows = [a.get("file", k) for k in dict.fromkeys(d.files)]
    if sum(f["size"] for f in rows) > 32 * 1024**2:
        raise Problem("Выберите файлы общим размером до 32 МиБ.")
    return rows


def destination():
    if work.eco32.configured():
        return hashlib.sha256(("folder32:" + str(work.eco32.folder())).encode()).hexdigest()
    if os.getenv("MANGO_CLOUDBOX_SESSION"):
        return hashlib.sha256(("session32:" + os.getenv("MANGO_CLOUDBOX_DAV", "")+"|"+os.environ["MANGO_CLOUDBOX_SESSION"]).encode()).hexdigest()
    box = work.localbox91.box
    if box.selected():
        return hashlib.sha256(b"local91:" + (box.folder / "enabled").read_bytes()).hexdigest()
    return hashlib.sha256(
        (os.getenv("MANGO_CLOUDBOX_DAV", "") + "\n" + os.getenv("MANGO_CLOUDBOX_USER", "")).encode()
    ).hexdigest()


def copy_row(f, dest):
    name = re.sub(r"[^\w. -]", "_", f["name"]).strip(" .")
    if not name or len(name.encode()) > 180:
        raise Problem("Сократите имя файла до 180 байт.")
    ident = "copy9-" + hashlib.sha256((dest + name + f["sha256"]).encode()).hexdigest()
    return dict(
        id=ident, file=f["id"], name=f["sha256"][:16] + "-" + name, sha256=f["sha256"], size=f["size"]
    )


@router.post("/sync/plan")
async def plan(d: Selection):
    plugins.active("sync")
    plugins.check("drive", "cloudbox")
    dest = destination()
    todo = []
    for f in selected(d):
        row = copy_row(f, dest)
        if not a.get("copy9", row["id"], False) and not any(r["id"] == row["id"] for r in todo):
            todo.append(row)
    return plugins.preview("sync", dict(rows=todo, destination=dest)) if todo else dict(rows=[])


@router.post("/sync/send")
async def send(d: plugins.Confirmation):
    plugins.active("sync")
    plugins.check("drive", "cloudbox")
    kind, expires, data = plugins.pending.pop(d.ticket, (None, 0, None))
    if kind != "sync" or expires <= a.now() or data["destination"] != destination():
        raise Problem("Обновите план синхронизации.")
    results = []
    for row in data["rows"]:
        try:
            raw = ext.raw(row["file"])
            if hashlib.sha256(raw).hexdigest() != row["sha256"]:
                raise Problem("Содержимое изменилось.")
            await plugins.request_external(work.remote, "cloudbox", row["name"], raw)
            a.save("copy9", dict(**row, updated=a.now(), destination=data["destination"]))
            status = "Сохранено"
        except (Problem, plugins.HTTPException) as e:
            status = getattr(e, "detail", str(e))
        results.append(dict(name=row["name"], status=status))
    return results


def local_destination():
    plugins.active("sync")
    plugins.check("drive", "cloudbox")
    if not (work.eco32.configured() or work.localbox91.box.selected()):
        raise Problem("Эта операция доступна в отдельном CloudBox.")
    return destination()


@router.get("/sync/copies")
async def copies():
    dest = local_destination()
    return [
        dict(id=r["id"], name=r["name"], size=r["size"], sha256=r["sha256"])
        for r in a.listing("copy9")
        if r["destination"] == dest
    ]


@router.get("/sync/copies/{copy_id}")
async def download_copy(copy_id: str):
    dest = local_destination()
    row = a.get("copy9", copy_id)
    if row["destination"] != dest:
        raise Problem("Копия относится к другому хранилищу.")
    raw = await plugins.request_external(work.remote, "cloudbox", row["name"])
    if len(raw) != row["size"] or hashlib.sha256(raw).hexdigest() != row["sha256"]:
        raise Problem("Копия не прошла проверку целостности.")
    return Response(
        raw,
        media_type="application/octet-stream",
        headers={"Content-Disposition": 'attachment; filename="Mango-Drive.bin"'},
    )
