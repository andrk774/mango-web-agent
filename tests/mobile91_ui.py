"""Exercise the signed offline HTML and the builder on an isolated mobile-size page."""

import base64, io, os, zipfile
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

base = "http://127.0.0.1:3051/agent/"


def apk_test(browser, base):
    errors = []
    p = browser.new_page(viewport=dict(width=360, height=860))
    p.set_default_timeout(10000)
    p.on("dialog", lambda d: d.accept())
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.goto(base + "#plugins/builder")
    with p.expect_download() as ev:
        p.click("#offline91")
    archive = Path("mobile91/Mango-Offline-debug.apk").read_bytes()
    assert ev.value.path().read_bytes() == archive
    assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
    if p.locator("#build91").count():
        p.fill("#p6name", "Пример & Mango")
        p.fill("#p6text", "Тест <hello> @55% бета 🎨")
        with p.expect_download(timeout=90000) as ev:
            p.click("#build91")
        raw = ev.value.path().read_bytes()
        with zipfile.ZipFile(io.BytesIO(raw)) as z:
            assert z.testzip() == None and "classes.dex" in z.namelist()
        expect(p.locator("#buildStatus91")).to_contain_text("Подпись проверена")
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
        p.goto(base + "?t=android#plugins/android")
        p.set_input_files(
            "#apk-main", dict(name="hi.apk", mimeType="application/vnd.android.package-archive", buffer=raw)
        )
        expect(p.locator("#apk-info")).to_contain_text("app.mango.hello")
        print("Android builder APK checked in Mango", len(raw), flush=True)
    p.goto(base + "?t=mail#plugins/mail")
    p.fill("#p6text", "Текст с <b>разметкой</b>")
    p.fill("#p6title", "Тестовое письмо")
    p.click("#newDraft91")
    expect(p.locator("#mailNote91")).to_contain_text("Сохранено")
    p.reload()
    p.click("#loadDraft91")
    assert p.input_value("#p6text") == "Текст с <b>разметкой</b>"
    p.fill("#p6text", "Правки")
    p.click("#updateDraft91")
    p.reload()
    p.click("#loadDraft91")
    assert p.input_value("#p6text") == "Правки"
    p.click("#dropDraft91")
    expect(p.locator("#loadDraft91")).to_be_disabled()
    assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
    p.close()
    print("Draft CRUD across reloads OK", flush=True)
    p = browser.new_page(viewport=dict(width=360, height=860), offline=True)
    p.set_default_timeout(7000)
    p.on("dialog", lambda d: d.accept())
    p.on("pageerror", lambda e: errors.append(str(e)))
    with zipfile.ZipFile(io.BytesIO(archive)) as z:
        assert z.testzip() is None
        p.set_content(z.read("assets/index.html").decode())
    p.evaluate("window.MangoFiles={exportFile(name,data){window.saved=data},printPage(){}}")
    p.wait_for_selector("#o9-paper")
    for tab, control, expected in [
        ("doc", "docx", "word/document.xml"),
        ("sheet", "xlsx", "xl/worksheets/sheet1.xml"),
        ("deck", "pptx", "ppt/presentation.xml"),
    ]:
        p.evaluate("window.saved=null")
        p.click("#o9-tab-" + tab)
        p.click("#o9-" + control)
        for _ in range(90):
            if p.evaluate("!!window.saved"):
                break
            p.wait_for_timeout(100)
        else:
            raise AssertionError("No file returned by " + control)
        with zipfile.ZipFile(io.BytesIO(base64.b64decode(p.evaluate("window.saved")))) as z:
            assert expected in z.namelist()
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth"), tab
    p.click("[data-local=android]")
    p.set_input_files(
        "#apk-main",
        dict(name="offline.apk", mimeType="application/vnd.android.package-archive", buffer=archive),
    )
    expect(p.locator("#apk-info")).to_contain_text("app.mango.offline")
    p.click("[data-local=routers]")
    p.wait_for_selector("#p6tool button")
    assert not errors, errors
    p.close()
    print("Offline APK embedded HTML — Office x3, Android, Router OK")


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(
            headless=True, executable_path=os.environ.get("CHROME_PATH", "/usr/bin/chromium")
        )
        apk_test(browser, base)
        browser.close()
