"""Local-only Mango launcher and supervisor. No cloud profile transfer."""

from __future__ import annotations
import argparse
import http.client
import json
import os
import re
import shutil
import signal
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent
NAME = re.compile("[a-z][a-z0-9_-]{0,29}")
SITES = {
    "extensions": "chrome://extensions/",
    "home": "http://127.0.0.1:3092/agent/",
    "youtube": "https://www.youtube.com/",
    "photos": "https://photos.google.com/",
    "telegram": "https://web.telegram.org/a/",
}


def profiles():
    return Path.home() / ".mango" / "chromium"


def executable():
    for name in (
        "chromium",
        "chromium-browser",
        "chrome",
        "google-chrome",
        "/Applications/Chromium.app/Contents/MacOS/Chromium",
        str(
            Path(os.getenv("LOCALAPPDATA", str(Path.home())))
            / "Chromium/Application/chrome.exe"
        ),
        str(
            Path(os.getenv("PROGRAMFILES", str(Path.home())))
            / "Google/Chrome/Application/chrome.exe"
        ),
    ):
        path = shutil.which(name)
        if path:
            return path
    raise ValueError("Установите Chromium для запуска профилей.")


def command(name, site, extensions=()):
    if (
        not NAME.fullmatch(name)
        or name in {"nul", "con", "aux", "prn"}
        or re.fullmatch("(lpt|com)[0-9]", name)
    ):
        raise ValueError("Укажите простое имя профиля латиницей.")
    exe = executable()
    directory = profiles() / name
    if directory.is_symlink():
        raise ValueError("Профиль не может быть ссылкой.")
    directory.mkdir(mode=0o700, parents=True, exist_ok=True)
    args = [
        exe,
        "--user-data-dir=" + str(directory),
        "--restore-last-session",
        "--no-first-run",
        "--no-default-browser-check",
    ]
    paths = []
    for path in extensions:
        path = Path(path).resolve()
        if "," in str(path) or not (path / "manifest.json").is_file():
            raise ValueError("Выберите папку распакованного расширения.")
        paths.append(str(path))
    if paths:
        args.append("--load-extension=" + ",".join(paths))
    if site:
        args.append(SITES[site])
    return args


def launch(name, site, extensions=()):
    return subprocess.Popen(
        command(name, site, extensions),
        stdin=subprocess.DEVNULL,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )


def healthy(port):
    conn = http.client.HTTPConnection("127.0.0.1", port, timeout=5)
    try:
        conn.request("GET", "/agent/api/daily/status", headers={"X-Mango": "1"})
        response = conn.getresponse()
        return (
            response.status == 200
            and json.loads(response.read(2048)).get("database") is True
        )
    except (OSError, ValueError, http.client.HTTPException):
        return False
    finally:
        conn.close()


def supervise(desktop):
    import threading
    import socket

    stop = threading.Event()
    for sig in (signal.SIGTERM, signal.SIGINT):
        signal.signal(sig, lambda *_: stop.set())
    port = int(os.getenv("MANGO_PORT", "3092"))
    with socket.socket() as sock:
        if sock.connect_ex(("127.0.0.1", port)) == 0:
            raise RuntimeError("Порт Mango занят.")
    env = dict(os.environ, MANGO_DESKTOP="1" if desktop else "0", MANGO_PORT=str(port))
    if desktop and port != 3092:
        raise ValueError("Для режима рабочего стола нужен порт 3092.")
    delay = 2
    opened = False
    while not stop.is_set():
        proc = subprocess.Popen([sys.executable, "run.py"], cwd=ROOT, env=env)
        start = time.monotonic()
        failures = 0
        ready = False
        try:
            while proc.poll() is None and not stop.wait(0.5 if not ready else 10):
                if healthy(port):
                    failures = 0
                    if not ready:
                        print(
                            "Mango ready at http://127.0.0.1:" + str(port) + "/agent/",
                            flush=True,
                        )
                    ready = True
                    if desktop and not opened:
                        import webbrowser

                        webbrowser.open(SITES["home"])
                        opened = True
                    if time.monotonic() - start > 120:
                        delay = 2
                elif ready or time.monotonic() - start > 45:
                    failures += 1
                    if failures >= 4:
                        break
        finally:
            if proc.poll() is None:
                proc.terminate()
                try:
                    proc.wait(25)
                except subprocess.TimeoutExpired:
                    proc.kill()
                    proc.wait()
        if not stop.is_set():
            print("Mango unavailable. Restart in", delay, "seconds", flush=True)
            stop.wait(delay)
            delay = min(delay * 2, 60)


def service():
    if not sys.platform.startswith("linux"):
        raise SystemExit("Для службы нужен Linux с systemd.")
    for path in (sys.executable, str(ROOT)):
        if any(ch in path for ch in ("\n", "\r", '"', "\\", "%", "$")):
            raise ValueError("Выберите простой путь для установки.")
    return f"""[Unit]
Description=Mango Web Agent personal server
After=network.target

[Service]
Type=simple
WorkingDirectory={ROOT}
ExecStart="{sys.executable}" "{ROOT}/desktop94.py" --server
Restart=on-failure
RestartSec=10
TimeoutStopSec=40
UMask=0077

[Install]
WantedBy=default.target"""


if __name__ == "__main__":
    os.umask(0o077)
    parser = argparse.ArgumentParser()
    modes = parser.add_mutually_exclusive_group()
    modes.add_argument(
        "--server",
        action="store_true",
        help="Only the loopback server with health monitoring",
    )
    modes.add_argument("--unit", action="store_true", help="Print a systemd user unit")
    modes.add_argument(
        "--profile",
        help="Open a local named Chromium profile without starting a server",
    )
    parser.add_argument("--site", choices=SITES)
    parser.add_argument(
        "--extension",
        action="append",
        default=[],
        help="Trusted unpacked extension directory",
    )
    args = parser.parse_args()
    if args.profile:
        launch(args.profile, args.site, args.extension)
    elif args.site or args.extension:
        parser.error("Specify --profile")
    elif args.unit:
        print(service())
    else:
        supervise(not args.server)
