"""Exercise only disposable local profiles and a temporary, loopback-only server."""

from pathlib import Path
from unittest.mock import patch
import os
import sys
import socket
import time
import tempfile
import subprocess
import psutil
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import desktop94  # noqa: E402


def available(port):
    for _ in range(110):
        if desktop94.healthy(port):
            return
        time.sleep(0.3)
    raise AssertionError("cannot reach Mango")


def check():
    port = 3063
    with tempfile.TemporaryDirectory() as tmp:
        with socket.socket() as s:
            assert s.connect_ex(("127.0.0.1", port)) != 0
        env = dict(
            os.environ,
            MANGO_PORT=str(port),
            MANGO_DB=str(Path(tmp) / "test.sqlite"),
            MANGO_WORKERS="[]",
        )
        proc = subprocess.Popen(
            [sys.executable, "desktop94.py", "--server"], cwd=ROOT, env=env
        )
        try:
            available(port)
            monitor = psutil.Process(proc.pid)

            def child():
                return next(
                    x for x in monitor.children() if x.cmdline()[-1] == "run.py"
                )

            old = child()
            old.terminate()
            for i in range(90):
                if not old.is_running():
                    break
                time.sleep(0.2)
            available(port)
            assert child().pid != old.pid
            print("Local supervisor restarted its own test server", flush=True)
            with (
                patch("desktop94.profiles", return_value=Path(tmp) / "profiles"),
                sync_playwright() as pw,
            ):
                try:
                    desktop94.command("../temp", "home")
                except ValueError:
                    pass
                else:
                    raise AssertionError
                for name, expected in [("work", None), ("home", None), ("work", "ru")]:
                    args = desktop94.command(name, None)
                    ctx = pw.chromium.launch_persistent_context(
                        str(desktop94.profiles() / name),
                        headless=True,
                        executable_path=args[0],
                        args=args[2:],
                    )
                    p = ctx.pages[0]
                    p.goto(f"http://127.0.0.1:{port}/agent/")
                    p.wait_for_selector("#d94-task")
                    assert (
                        p.evaluate("localStorage.getItem('testLanguage')") == expected
                    )
                    p.evaluate("localStorage.setItem('testLanguage','ru')")
                    status = p.request.get(
                        f"http://127.0.0.1:{port}/agent/api/daily/status",
                        headers={"X-Mango": "1"},
                    ).json()
                    assert not status["desktop"] and not status["profiles"]
                    assert (
                        p.request.post(
                            f"http://127.0.0.1:{port}/agent/api/daily/desktop",
                            data={"name": "work", "site": "home"},
                            headers={"X-Mango": "1"},
                        ).status
                        == 400
                    )
                    import json

                    assert (
                        json.loads(
                            (ROOT / "shortcuts94" / "manifest.json").read_text()
                        )["manifest_version"]
                        == 3
                    )
                    p.goto(desktop94.command(name, "extensions")[-1])
                    assert p.url == "chrome://extensions/"
                    from lxml import html

                    links = html.fromstring(
                        (ROOT / "shortcuts94" / "popup.html").read_text()
                    ).xpath("//a/@href")
                    assert desktop94.SITES["home"] + "#layout" in links
                    assert all(x.startswith(desktop94.SITES["home"]) for x in links)
                    p.goto("about:blank")
                    ctx.close()
            print(
                "Two isolated local profiles, persistence, extension manager, popup links and cloud separation passed"
            )
        finally:
            proc.terminate()
            proc.wait(35)


if __name__ == "__main__":
    check()
