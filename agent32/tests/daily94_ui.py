"""An isolated UI smoke test. No accounts or external pages."""

import os
import sys
import time
import tempfile
import socket
import subprocess
import re
from contextlib import contextmanager
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
port = 3061
base = "http://127.0.0.1:3061/agent/"


@contextmanager
def server(folder):
    with socket.socket() as sock:
        assert sock.connect_ex(("127.0.0.1", port)) != 0
    proc = subprocess.Popen(
        [sys.executable, "run.py"],
        cwd=ROOT,
        env={
            **os.environ,
            "MANGO_DB": str(Path(folder) / "empty.sqlite"),
            "MANGO_WORKERS": "[]",
            "MANGO_PORT": str(port),
        },
    )
    try:
        for _ in range(150):
            with socket.socket() as sock:
                if not sock.connect_ex(("127.0.0.1", port)):
                    break
            assert proc.poll() is None
            time.sleep(0.2)
        else:
            raise TimeoutError
        yield
    finally:
        proc.terminate()
        try:
            proc.wait(30)
        except subprocess.TimeoutExpired:
            proc.kill()
            proc.wait()
            raise


def test():
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
        b = pw.chromium.launch(executable_path="/usr/bin/chromium")
        p = b.new_page(viewport=dict(width=1420, height=1000))
        p.set_default_timeout(14500)
        errors = []
        p.on(
            "pageerror",
            lambda e: (
                errors.append(str(e)),
                print("Error:", str(e)[:180], flush=True),
            ),
        )
        p.on("dialog", lambda d: d.accept())

        def fit(screen):
            for width in (1420, 390, 320, 800):
                p.set_viewport_size(dict(width=width, height=1000))
                p.wait_for_timeout(190)
                assert p.evaluate("document.documentElement.scrollWidth<=innerWidth"), (
                    width,
                    screen,
                )
                if width in (1420, 390):
                    p.screenshot(
                        path=ROOT / "work" / f"{screen}-{width}.png", full_page=True
                    )
            p.set_viewport_size(dict(width=1420, height=1000))

        with server(tmp):
            p.goto(base)
            p.wait_for_selector("#d94-task")
            expect(p.locator("#d94-check")).not_to_contain_text("Проверяю")
            fit("today94")
            p.fill("#d94-task", "Напиши короткое приветствие, до пяти слов.")
            p.check("#d94-keep")
            p.reload()
            expect(p.locator("#d94-task")).to_have_value(
                "Напиши короткое приветствие, до пяти слов."
            )
            p.uncheck("#d94-keep")
            assert p.evaluate("localStorage.getItem('mango.daily.draft')===null")
            p.select_option("#d94-agent", "pair")
            if os.getenv("MANGO_TEST_MODEL"):
                p.click("#d94-ask")
                p.wait_for_selector("#d94-stop", state="visible")
                p.wait_for_timeout(450)
                status = p.request.get(
                    base + "api/daily/status", headers={"X-Mango": "1"}
                ).json()
                assert status["agents"] == 2, status
                p.wait_for_selector("#d94-ask", timeout=220000)
                answer = p.inner_text("#d94-output")
                print("Dual local answer", answer[:180], flush=True)
                assert (
                    "Помощник" in answer
                    and "Редактор" in answer
                    and "не завершила" not in answer
                    and "прервана" not in answer
                )
                p.click("#d94-revise")
                assert "Предыдущий ответ" in p.input_value("#d94-task")
                p.fill("#d94-task", "Напиши короткое приветствие, до пяти слов.")
            p.click("#d94-search")
            expect(p.locator("#q")).to_have_value(
                "Напиши короткое приветствие, до пяти слов."
            )
            p.click("#new")
            expect(p.locator("#d94-task")).to_have_value(
                "Напиши короткое приветствие, до пяти слов."
            )
            p.click("#d94-layout")
            fixture = b.new_page(viewport=dict(width=830, height=510))
            fixture.set_content(
                "<style>body{font:26px sans-serif;margin:60px}button{border:none;border-radius:12px;background:#5048e9;color:white;padding:24px 60px;font:28px sans-serif}</style><h1>Mango Studio</h1><p>Пример страницы для проекта</p><button>Start now</button>"
            )
            shot = fixture.screenshot()
            fixture.close()
            p.set_input_files(
                "#d94-file", dict(name="test.png", mimeType="image/png", buffer=shot)
            )
            p.click("#d94-build")
            expect(p.locator("#d94-code")).to_be_visible(timeout=38000)
            html = p.input_value("#d94-code")
            print("Layout", p.inner_text("#d94-info"), flush=True)
            assert (
                "Mango" in html
                and "<button" in html
                and "Start now" in html
                and "base64" not in html
                and "background: rgb(" in html
            ), html[:650]
            fit("layout94")
            p.click("#d94-add")
            p.fill("#d94-text", "<script>abc()</script>")
            assert "<script>" not in p.input_value("#d94-code")
            with p.expect_download() as download:
                p.click("#d94-save")
            assert "&lt;script&gt;" in download.value.path().read_text()
            p.click("#d94-homebtn")
            p.click("#d94-mosaic")
            for i in (1, 2):
                p.click("[data-mx=demo]")
                expect(p.locator("#mx-grid img[src]")).to_have_count(i, timeout=30000)
            p.click("[data-mx=ai]")
            p.select_option("#mx-skill", "command")
            p.fill("#mx-prompt", "Нажми «Показать форматы»")
            p.click("[data-mx=preview]")
            expect(p.locator("#mx-answer")).to_have_text(
                re.compile("Готово.*Готово", re.S), timeout=45000
            )
            p.click("[data-mx=dismiss]")
            p.click("[data-mx=spaces]")
            p.fill("#mx-save input[maxlength]", "Набор")
            p.check("#mx-resume")
            p.click("#mx-save button")
            expect(p.locator("#mx-note")).to_contain_text("Сохранено")
            print("Batch commands and opt-in passed", flush=True)
        p.evaluate("window.dispatchEvent(new Event('online'))")
        expect(p.locator("#mx-recovery")).to_be_visible()
        with server(tmp):
            p.evaluate("window.dispatchEvent(new Event('online'))")
            expect(p.locator("#mx-grid img[src]")).to_have_count(2, timeout=40000)
            expect(p.locator("#mx-note")).to_contain_text("Восстановлено 2")
            p.reload()
            expect(p.locator("#mx-grid img[src]")).to_have_count(2, timeout=15000)
            p.wait_for_timeout(900)
            assert p.locator("#mx-grid article").count() == 2
            print(
                "Server restart, restore and reconnect without duplicates passed",
                flush=True,
            )
            p.locator(".mx-preview").first.dblclick()
            p.wait_for_selector("#screen")
            p.locator(".br-extra summary").first.click()
            p.locator(".br-extra").get_by_text("Снимок в код", exact=True).click()
            expect(p.locator("#d94-name")).to_contain_text("browser.jpg")
            p.click("#d94-homebtn")
            p.click("#d94-mosaic")
            expect(p.locator("#mx-grid img[src]")).to_have_count(2, timeout=20000)
            p.locator(".mx-preview").first.dblclick()
            p.wait_for_selector("#screen")
            key = p.evaluate("current.id")
            r = p.request.post(
                base + "api/jobs/" + key + "/cancel", data={}, headers={"X-Mango": "1"}
            )
            assert r.ok
            expect(p.locator("#feed4")).to_contain_text(
                "закрыта на сервере", timeout=22000
            )
            p.get_by_text("Открыть заново", exact=True).click()
            expect(p.locator("#feed4")).to_contain_text("В эфире", timeout=30000)
            assert p.evaluate("current.id") != key
            print("Browser screenshot and recovery without replay passed", flush=True)
        b.close()
        assert not errors, errors


if __name__ == "__main__":
    test()
