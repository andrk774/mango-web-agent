"""Exercise the signed viewer, live updates and both document formats using only a fake feed."""

import os
from pathlib import Path
import sys
import tempfile

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from docx import Document
from pypdf import PdfReader
from playwright.sync_api import sync_playwright, expect
import personal93_test as fixture
from personal93_test import server, close_view, ROOT

fixture.port = 3057
base = "http://127.0.0.1:3057/agent/"
from channel93_test import FIXTURE, demo_infer

if sys.argv[1:] == ["serve"]:
    import uvicorn, app, personal93

    html = FIXTURE.replace(
        "(n===1?",
        """(n===15?'#Реклама https://promo.example.org/buy':n===14?'<a href="https://github.com/Example/Thermo/tree/main">Проект датчика</a><span hidden><a href="https://hidden.org/">скрыто</a></span>':n===1?""",
    )
    html = html.replace("Текст № '+n+", "Текст № '+(n===13?12:n)+")

    async def intercept(route):
        if route.request.url == personal93.URL:
            return await route.fulfill(status=200, content_type="text/html", body=html)
        await route.abort()

    original = personal93.Viewer.study_action

    async def publish(self, op, arg, infer):
        if op == "studyWatch" and arg.get("enable"):
            await self.page.evaluate("""() => {
              render(7);
              holder.lastChild.insertAdjacentHTML('beforebegin',
                '<div class="Message message-list-item allow-selection" data-message-id="17"><div class="text-content">Проект https://github.com/Example/Garden</div></div>');
              list.scrollTop=list.scrollHeight;
            }""")
        return await original(self, op, arg, infer)

    personal93.Viewer.study_action = publish
    personal93.restrict = intercept
    personal93.personal.infer = demo_infer
    os.umask(0o077)
    uvicorn.run(
        app.app,
        host="127.0.0.1",
        port=fixture.port,
        access_log=False,
        log_level="warning",
    )
    raise SystemExit


def test():
    with tempfile.TemporaryDirectory(dir=ROOT / "work") as tmp, sync_playwright() as pw:
        b = pw.chromium.launch(executable_path="/usr/bin/chromium")
        p = b.new_page(viewport={"width": 1280, "height": 940})
        errors = []
        p.on("pageerror", lambda e: errors.append(str(e)))
        p.set_default_timeout(12000)

        def export(ext):
            with p.expect_download(timeout=14000) as d:
                p.click('[data-doc="' + ext + '"]')
            f = d.value
            assert f.suggested_filename.endswith("." + ext)
            with f.path().open("rb") as stream:
                text = (
                    "\n".join(x.extract_text() for x in PdfReader(stream).pages)
                    if ext == "pdf"
                    else "\n".join(x.text for x in Document(stream).paragraphs)
                )
            assert (
                "Обзор канала" in text
                and "Конспект" in text
                and "example/garden" in text
            ), text[:640]
            assert all(
                x not in text
                for x in ("promo.example", "hidden.org", "Текст №", "ЛИЧНЫЙ ЧАТ")
            )
            print("Parsed", ext, "OK", flush=True)

        with server(Path(tmp), __file__):
            p.goto(base + "#personal-telegram")
            p.click("#pt-read", timeout=20000)
            expect(p.locator("#ch-curate")).to_be_checked()
            expect(p.locator("#ch-autosave")).not_to_be_checked()
            p.check("#ch-autosave")
            p.click("#ch-allow")
            expect(p.locator("#ch-answer")).to_contain_text(
                "Обзор канала", timeout=22000
            )
            expect(p.locator("#ch-counts")).to_contain_text("Повторы · 1")
            expect(p.locator("#ch-counts")).to_contain_text("реклама · 1")
            expect(p.locator("#ch-store-label")).to_contain_text("Сохранено")
            p.click("#ch-totals")
            expect(p.locator("#ch-links a")).to_have_count(1)
            expect(p.locator("#ch-links a")).to_have_attribute(
                "href", "https://github.com/example/thermo"
            )
            p.click("#ch-follow")
            expect(p.locator("#ch-watch-info")).to_contain_text(
                "добавлено — 1", timeout=11000
            )
            expect(p.locator("#ch-links a")).to_have_count(2)
            p.click("#ch-follow")
            p.click("#ch-deep")
            expect(p.locator("#ch-note")).to_contain_text("Конспект", timeout=11000)
            for w in (1280, 390):
                p.set_viewport_size({"width": w, "height": 940})
                p.locator("#pt-study").evaluate("el=>el.scrollTop=0")
                assert p.locator("#pt-study").evaluate(
                    "el=>el.scrollWidth<=el.clientWidth+1"
                )
                p.screenshot(path=str(ROOT / "work" / f"kb-view-{w}.png"))
            export("pdf")
            export("docx")
            p.click("#ch-material summary")
            p.uncheck("#ch-local-summary")
            p.set_input_files("#ch-upload",dict(name="comments.txt",mimeType="text/plain",buffer="Локальный комментарий".encode()))
            p.click("#ch-process")
            expect(p.locator("#ch-extracted")).to_have_value("Локальный комментарий")
            with p.expect_download() as result:
                p.click("#ch-material-txt")
            assert "Локальный комментарий" in result.value.path().read_text()
            p.click("#ch-hide-file")
            p.on("dialog", lambda d: d.accept())
            p.click("#ch-background")
            expect(p.locator("#ch-watch-info")).to_contain_text("Сервер проверяет")
            p.click("#ch-minimize")
            expect(p.locator("#pt-study")).to_have_count(0)
            p.goto(base + "#personal-telegram")
            expect(p.locator("#ch-minimize")).to_be_visible(timeout=16000)
            p.reload()
            expect(p.locator("#ch-minimize")).to_be_visible(timeout=16000)
            expect(p.locator("#ch-links a")).to_have_count(2)
            p.click("#ch-follow")
            expect(p.locator("#ch-minimize")).to_be_hidden()
            p.click("#ch-clear")
            close_view(p)
            p.goto("about:blank")
        print("Restart isolated service", flush=True)
        with server(Path(tmp), __file__):
            p.goto(base + "#shelf")
            card = p.locator("[data-card]")
            expect(card).to_have_count(1, timeout=14000)
            card.click()
            expect(p.locator("#s95-read")).to_contain_text("Конспект")
            expect(p.locator("#s95-find")).to_be_hidden()
            expect(p.locator("#s95-results")).to_contain_text("example/garden")
            export("docx")
            export("pdf")
            assert not errors, errors
        b.close()
        print("Isolated Telegram, live update, server restart, shelf and exports OK")


if __name__ == "__main__":
    test()
