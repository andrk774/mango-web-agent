"""Exercise the real shelf UI and Tesseract in an isolated copy, no personal data."""

import tempfile
from playwright.sync_api import sync_playwright, expect
from daily94_ui import server, base


def test():
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
        b = pw.chromium.launch(executable_path="/usr/bin/chromium")
        img = b.new_page(viewport=dict(width=660, height=240))
        img.set_content(
            '<body style="background:#e8faf3;color:#003c32;font:38px sans-serif;padding:26px"><b>Raspberry Pi</b><p>Home Assistant</p></body>'
        )
        shot = img.screenshot()
        img.close()
        p = b.new_page(viewport=dict(width=1420, height=1000))
        p.set_default_timeout(14500)
        errors = []
        p.on("dialog", lambda d: d.accept())
        p.on(
            "pageerror",
            lambda e: (errors.append(str(e)), print(str(e)[:180], flush=True)),
        )

        def fit(shots=False):
            for w in (320, 800, 1420, 390):
                p.set_viewport_size(dict(width=w, height=1000))
                p.wait_for_timeout(200)
                assert p.evaluate("document.documentElement.scrollWidth<=innerWidth"), w
                if shots and w in (1420, 390):
                    p.screenshot(path="work/shelf95-" + str(w) + ".png")

        with server(tmp):
            p.goto(base + "#shelf")
            p.wait_for_selector("#s95-sample")
            fit()
            p.click("#s95-sample")
            p.uncheck("#s95-online")
            p.click("#s95-submit")
            expect(p.locator("#s95-name")).to_have_value("Practical Networking")
            p.fill(
                "#s95-note",
                "Основы сетей. Разобраться, как передаются данные между устройствами.",
            )
            p.fill("#s95-tags", "Обучение")
            p.click("#s95-save")
            expect(p.locator("#s95-saved")).to_have_text("Сохранено")
            p.click("#s95-back")
            p.fill("#s95-title", "https://demo.mango.example/")
            expect(p.locator("#s95-url")).to_have_value("https://demo.mango.example/")
            p.fill("#s95-title", "Пример страницы Mango")
            p.click("#s95-submit")
            expect(p.locator("#s95-message")).to_have_text("Сохранено", timeout=28000)
            p.click("#s95-detail .s95-url")
            p.wait_for_selector("#screen", timeout=35000)
            p.locator(".br-extra summary").first.click()
            p.locator(".br-extra").get_by_text("Сохранить на полку", exact=True).click()
            expect(p.locator("#s95-url")).to_have_value("https://demo.mango.example/")
            p.fill("#s95-title", "")
            p.click("#s95-image")
            p.set_input_files(
                "#s95-file", dict(name="photo.png", mimeType="image/png", buffer=shot)
            )
            p.click("#s95-submit")
            expect(p.locator("#s95-read")).to_contain_text("Assistant", timeout=25000)
            expect(p.locator("#s95-name")).to_have_value("Raspberry Pi")
            p.click("#s95-pin")
            expect(p.locator("#s95-saved")).to_have_text("Сохранено")
            with p.expect_download() as d:
                p.click("#s95-original")
            assert d.value.path().read_bytes() == shot
            with p.expect_download() as d:
                p.click("#s95-export")
            assert "Assistant" in d.value.path().read_text()
            fit()
            p.click("#s95-back")
            expect(p.locator("[data-card]")).to_have_count(3)
            p.fill("#s95-q", "assistant")
            expect(p.locator("[data-card]")).to_have_count(1)
            p.fill("#s95-q", "")
            expect(p.locator("[data-card]")).to_have_count(3)
            p.reload()
            expect(p.locator("[data-card]")).to_have_count(3)
            fit(True)
            p.click("#s95-stars")
            expect(p.locator("[data-card]")).to_have_count(1)
            p.click("[data-card]")
            p.click("#s95-layout")
            p.wait_for_selector("#d94-build")
            p.click("#d94-shelf")
            expect(p.locator("#s95-filename")).to_have_text("photo.png")
            p.goto("about:blank")
        with server(tmp):
            p.goto(base + "#today")
            p.click("#main [data-id=shelf]")
            expect(p.locator("[data-card]")).to_have_count(3)
            p.fill("#s95-q", "обучение")
            expect(p.locator("[data-card]")).to_have_count(1)
            p.click("[data-card]")
            expect(p.locator("#s95-note")).to_have_value(
                "Основы сетей. Разобраться, как передаются данные между устройствами."
            )
            p.click("#s95-remove")
            expect(p.locator("#s95-count")).to_contain_text("0")
            p.click("#s95-sample")
            expect(p.locator("[data-card]")).to_have_count(2)
        b.close()
        assert not errors, errors
        print(
            "OK shelf UI, links, OCR, files, search, favourites, restart and responsive design"
        )


if __name__ == "__main__":
    test()
