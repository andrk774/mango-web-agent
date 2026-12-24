"""Mango single-user Java desk. Only fixed, noninteractive operations are exposed."""

import asyncio, errno, io, json, os, shutil, signal, subprocess, tempfile, zipfile
from pathlib import Path
from typing import Literal

from fastapi import APIRouter, Response
from pydantic import Field
import android91
import plugins6
from net import Problem

ROOT = Path(__file__).resolve().parent
PROFILE = ROOT / "java92"
SHARED = ROOT.parent / "mango-java-desk/runtime"
TOOLS = Path(
    os.environ.get("MANGO_JAVA_TOOLS", SHARED if SHARED.is_dir() else ROOT / "work/java92")
).resolve()
NVIM = TOOLS / "nvim/bin/nvim"
JADX = TOOLS / "jadx/lib/jadx-1.5.3-all.jar"
router = APIRouter(prefix="/agent/api/plugins/javadesk")
work = ROOT / "work"


def active():
    plugins6.active("javadesk")


def env(tmp):
    java = android91.java_bin("java")
    if not java:
        raise Problem("Не найден JDK 21.")
    return dict(
        HOME=str(tmp),
        PATH=str(java.parent) + ":/usr/bin:/bin",
        TMPDIR=str(tmp),
        LANG="C.UTF-8",
        MANGO_JAVA_TOOLS=str(TOOLS),
        MANGO_NVM_WORKER=str(PROFILE),
    )


class Edit(plugins6.Strict):
    source: str = Field(min_length=1, max_length=48000)
    op: Literal["indent", "format", "complete", "hover", "check"]
    line: int = Field(ge=0, le=48000, default=0)
    column: int = Field(ge=0, le=96000, default=0)


class Profile(plugins6.Strict):
    theme: Literal["onedark", "nord", "catppuccin"] = "onedark"
    layout: Literal["dwindle", "master"] = "dwindle"
    gap: int = Field(default=8, ge=0, le=24)
    position: Literal["top", "bottom"] = "top"
    cpu: bool = True
    memory: bool = True
    clock: bool = True


@router.get("/status")
async def status():
    active()
    return dict(
        nvim=NVIM.is_file() and (TOOLS / "plugins/NvChad/lua/nvchad/options.lua").is_file(),
        jdtls=(TOOLS / "jdtls/config_linux/config.ini").is_file() and bool(android91.java_bin("java")),
        javac=bool(android91.java_bin("javac")),
        jadx=JADX.is_file() and bool(android91.java_bin("java")),
        waybar=bool(shutil.which("waybar")),
        hyprland=bool(shutil.which("Hyprland")),
        wayland=bool(os.getenv("WAYLAND_DISPLAY")),
        running=worker.alive(),
    )


class Worker:
    def __init__(self):
        self.p = self.tmp = self.idle = None
        self.gate = asyncio.Lock()

    def alive(self):
        return self.p is not None and self.p.returncode is None

    async def close(self):
        if self.idle:
            self.idle.cancel()
            self.idle = None
        p = self.p
        self.p = None
        if p:
            p.stdin.close()
            try:
                await asyncio.wait_for(p.wait(), 5)
            except asyncio.TimeoutError:
                try:
                    os.killpg(p.pid, signal.SIGTERM)
                except ProcessLookupError:
                    pass
                try:
                    await asyncio.wait_for(p.wait(), 3)
                except asyncio.TimeoutError:
                    pass
            try:
                os.killpg(p.pid, signal.SIGKILL)
            except ProcessLookupError:
                pass
            await p.wait()
        if self.tmp:
            # Let pending filesystem writes from the JVM settle before removing its workspace.
            for attempt in range(5):
                try:
                    self.tmp.cleanup()
                    break
                except OSError as exc:
                    if exc.errno != errno.ENOTEMPTY or attempt == 4:
                        raise
                    await asyncio.sleep(0.10 * (attempt + 1))
            self.tmp = None

    async def stop_idle(self, p):
        async with self.gate:
            if self.p is p and self.idle is None:
                await self.close()

    def expire(self, p):
        self.idle = None
        asyncio.create_task(self.stop_idle(p))

    async def transact(self, d):
        if not self.alive():
            await self.close()
            self.tmp = tempfile.TemporaryDirectory(dir=work)
            tmp = Path(self.tmp.name)
            (tmp / "project").mkdir()
            (tmp / "project/Main.java").touch()
            (tmp / "config").mkdir()
            shutil.copyfile(TOOLS / "jdtls/config_linux/config.ini", tmp / "config/config.ini")
            self.p = await asyncio.create_subprocess_exec(
                NVIM,
                "-u",
                "NONE",
                "-i",
                "NONE",
                "-n",
                "-l",
                PROFILE / "worker.lua",
                cwd=tmp,
                env=env(tmp),
                start_new_session=True,
                stdin=-1,
                stdout=-1,
                stderr=subprocess.DEVNULL,
                limit=1_200_000,
            )
        self.p.stdin.write((json.dumps(d.model_dump(), ensure_ascii=False) + "\n").encode())
        await self.p.stdin.drain()
        result = json.loads(await self.p.stdout.readline())
        if result.get("failed"):
            raise ValueError()
        return result

    async def request(self, d):
        if self.gate.locked():
            raise Problem("Редактор занят. Дождитесь окончания запроса.")
        async with self.gate:
            if self.idle:
                self.idle.cancel()
            self.idle = None
            try:
                result = await asyncio.wait_for(self.transact(d), 62)
            except (OSError, ValueError, asyncio.TimeoutError):
                await self.close()
                raise Problem(
                    "Не удалось получить ответ Neovim или jdtls. Проверьте установку Java 21."
                ) from None
            except BaseException:
                await self.close()
                raise
            self.idle = asyncio.get_running_loop().call_later(180, self.expire, self.p)
            return result


worker = Worker()
batch = asyncio.Lock()


def cli(op, source):
    with tempfile.TemporaryDirectory(dir=work) as folder:
        tmp = Path(folder)
        e = env(tmp)
        args = dict(
            cwd=tmp,
            env=e,
            stdin=subprocess.DEVNULL,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            timeout=35,
            encoding="utf-8",
            errors="replace",
        )
        if op == "check":
            (tmp / "Main.java").write_text(source)
            res = subprocess.run(
                [
                    android91.java_bin("javac"),
                    "-J-Xmx192m",
                    "-J-XX:ActiveProcessorCount=2",
                    "-J-Duser.home=" + folder,
                    "-proc:none",
                    "-encoding",
                    "UTF-8",
                    "-classpath",
                    ".",
                    "-sourcepath",
                    ".",
                    "-Xmaxerrs",
                    "15",
                    "-Xmaxwarns",
                    "10",
                    "-Xlint:all",
                    "Main.java",
                ],
                **args,
            )
            return dict(ok=res.returncode == 0, output=res.stdout[:9000], engine="javac")
        if not JADX.is_file():
            raise Problem("Установите JADX.")
        res = subprocess.run(
            [
                android91.java_bin("java"),
                "-Xmx320m",
                "-XX:ActiveProcessorCount=2",
                "-Duser.home=" + folder,
                "-cp",
                JADX,
                "jadx.cli.JadxCLI",
                "--no-res",
                "--threads-count",
                "1",
                "-d",
                "out",
                ROOT / "mobile91/Mango-Offline-debug.apk",
            ],
            **args,
        )
        main = tmp / "out/sources/app/mango/offline/MainActivity.java"
        if not main.is_file():
            raise Problem("JADX не вернул MainActivity.")
        return dict(
            engine="JADX 1.5.3",
            source=main.read_text(),
            original=(ROOT / "mobile91/MainActivity.java").read_text(),
            warning=bool(res.returncode),
        )


async def job(op, source=""):
    if batch.locked():
        raise Problem("Дождитесь завершения текущей проверки.")
    async with batch:
        try:
            return await asyncio.to_thread(cli, op, source)
        except (OSError, subprocess.SubprocessError, TypeError):
            raise Problem("Инструмент не установлен или не завершил работу вовремя.") from None


@router.post("/edit")
async def edit(d: Edit):
    active()
    if "\x00" in d.source or "\r" in d.source:
        raise Problem("Используйте текст с переносами LF.")
    lines = d.source.split("\n")
    if d.line >= len(lines) or d.column > len(lines[d.line].encode("utf-16-le")) // 2:
        raise Problem("Проверьте положение курсора.")
    if d.op == "check":
        return await job("check", d.source)
    return await worker.request(d)


@router.post("/sample")
async def sample():
    active()
    plugins6.active("builder")
    return await job("sample")


@router.post("/close")
async def close():
    active()
    async with worker.gate:
        await worker.close()
    return dict(closed=True)


def profile(d):
    accent = {"onedark": "61afff", "nord": "88c0d0", "catppuccin": "cba6f7"}[d.theme]
    right = [i for i in ("cpu", "memory", "clock") if getattr(d, i)]
    bar = {
        "layer": "top",
        "position": d.position,
        "height": 34,
        "spacing": 14,
        "modules-left": ["hyprland/workspaces"],
        "modules-center": ["hyprland/window"],
        "modules-right": right,
        "cpu": {"format": "CPU {usage}%"},
        "memory": {"format": "RAM {percentage}%"},
        "clock": {"format": "{:%H:%M}"},
    }
    conf = f"""# Hyprland · Hyprlang
monitor = ,preferred,auto,1
exec-once = waybar -c "$MANGO_DESK/waybar/config.jsonc" -s "$MANGO_DESK/waybar/style.css"
general {{
  gaps_in = {d.gap}
  gaps_out = {d.gap * 2}
  border_size = 2
  col.active_border = rgb({accent})
  layout = {d.layout}
}}
decoration {{
  rounding = 10
}}
input {{
  kb_layout = us,ru
  kb_options = grp:alt_shift_toggle
}}
bind = SUPER, Return, exec, foot
bind = SUPER, N, exec, foot sh "$MANGO_DESK/editor" "$MANGO_DESK/Main.java"
bind = SUPER, J, exec, sh "$MANGO_DESK/runtime/jadx/bin/jadx-gui"
bind = SUPER, Q, killactive,
bind = SUPER SHIFT, E, exit,
bind = SUPER, F, fullscreen, 0
bindm = SUPER, mouse:272, movewindow
bindm = SUPER, mouse:273, resizewindow
"""
    for n in range(1, 6):
        conf += f"bind = SUPER, {n}, workspace, {n}\nbind = SUPER SHIFT, {n}, movetoworkspace, {n}\n"
    css = """* {font-family: monospace; font-size: 14px;}
window#waybar { background: #171c29; color: #e6ecff; padding: 0 12px; }
#workspaces button {color: #c2cbe5; padding: 0 10px;}
#workspaces button.active, #clock { color: #ACCENT; }
#clock {margin-right: 14px;}
""".replace("ACCENT", accent)
    return {
        "hyprland.conf": conf,
        "waybar/config.jsonc": json.dumps(bar, indent=2, ensure_ascii=False),
        "waybar/style.css": css,
        "init.lua": (PROFILE / "init.lua")
        .read_text()
        .replace(
            "nv.ui.tabufline.enabled = false",
            f'nv.base46.theme = "{d.theme}"\nnv.ui.tabufline.enabled = false',
        ),
        "editor": """#!/bin/sh
set -eu
root=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
export MANGO_JAVA_TOOLS="$root/runtime" XDG_CONFIG_HOME="$root/user/config" XDG_CACHE_HOME="$root/user/cache" XDG_STATE_HOME="$root/user/state" XDG_DATA_HOME="$root/user/data"
exec "$root/runtime/nvim/bin/nvim" -u "$root/init.lua" -- "$@"
""",
        "desktop": """#!/bin/sh
set -eu
MANGO_DESK=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
export MANGO_DESK
for bin in Hyprland waybar foot; do command -v "$bin" >/dev/null || { echo "Требуется $bin"; exit 1; }; done
exec Hyprland --config "$MANGO_DESK/hyprland.conf"
""",
    }


@router.post("/profile")
async def download(d: Profile):
    active()
    contents = profile(d)
    for name in ["plugins.json", "install.py", "Main.java", "README.md"]:
        contents[name] = (PROFILE / name).read_text()
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        for path, data in contents.items():
            z.writestr("Mango-Java/" + path, data)
    return Response(
        out.getvalue(),
        media_type="application/zip",
        headers={"Content-Disposition": 'attachment; filename="Mango-Java.zip"'},
    )
