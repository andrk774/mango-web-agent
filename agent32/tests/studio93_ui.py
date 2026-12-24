"""Verify Mango 9.3 in a fresh context. Also supports the private Forma companion."""

import io, os, json, zipfile, tempfile, subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

base = os.environ.get("MANGO93_URL", "http://127.0.0.1:3051/agent/")


def run(b):
    p = b.new_page(viewport={"width": 360, "height": 830}, accept_downloads=True)
    p.set_default_timeout(16000)
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.on("dialog", lambda d: d.accept())

    def fit():
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth"), (
            p.url,
            p.evaluate("document.documentElement.scrollWidth"),
        )
        assert not errors, errors

    def go(view, sel):
        p.goto("about:blank")
        p.goto(base + "#plugins/" + view)
        p.wait_for_selector(sel)
        fit()

    def get(sel):
        with p.expect_download(timeout=45000) as download:
            p.click(sel)
        return download.value.path().read_bytes()

    go("widgets", "#pins93 button")
    expect(p.locator("#clock93")).to_contain_text("Обновлено")
    assert get('a[download][href$=".apk"]') == Path("lab93/Mango-Widgets-debug.apk").read_bytes()
    p.click(".lab93 summary")
    p.uncheck("[data-pin=recent]")
    p.reload()
    expect(p.locator("#pins93 button")).to_have_count(5)
    fit()
    print("Mobile widgets, APK and preferences OK", flush=True)
    go("recent", "#r-go")
    assert p.locator(".dxSources input").count() == 10
    p.click("#r-demo")
    expect(p.locator("#r-digest details")).to_have_count(1)
    p.fill("#r-digest input", "abc123")
    expect(p.locator("#r-digest details")).to_have_count(0)
    p.fill("#r-digest input", "масштаб")
    assert len(json.loads(get("#r-json"))["digest"]) == 1
    assert (
        p.evaluate(
            """() => {let a=[{url:'https://example.org/a?utm_medium=1',title:'Два сообщения об одном',date:'2026-04-10'}],b=[{...a[0],url:'https://example.org/a',title:'Другое название'}];return research93(document.createElement('div'),[{items:a,name:'A'},{items:b,name:'B'}],'2026-04-01','2026-04-30')[0].refs.length}"""
        )
        == 2
    )
    fit()
    print("Research, filtering and dedup OK", flush=True)
    go("assets", "#fixture93")
    p.click("#fixture93")
    expect(p.locator("#issues93")).to_contain_text("GUID вне набора")
    previous = get("#auditSave93")
    assert len(json.loads(previous)["assets"]) == 3
    assert "Bench.obj" in get("#auditCsv93").decode()
    z = io.BytesIO()
    with zipfile.ZipFile(z, "w", zipfile.ZIP_DEFLATED) as h:
        h.writestr("P/Assets/a.mat", "%YAML 1.1\nMaterial: {}")
        h.writestr("P/Assets/a.mat.meta", "guid: " + "a" * 32)
        h.writestr("P/Assets/b.mat", "%YAML 1.1\nMaterial: {}")
        h.writestr("P/Assets/b.mat.meta", "guid: " + "a" * 32)
        h.writestr("P/Library/ignored", "data")
    p.set_input_files("#zip93", {"name": "a.zip", "mimeType": "application/zip", "buffer": z.getvalue()})
    expect(p.locator("#issues93")).to_contain_text("Повтор GUID")
    p.set_input_files("#base93", {"name": "prior.json", "mimeType": "application/json", "buffer": previous})
    expect(p.locator("#changes93")).to_contain_text("Изменений · 5")
    fit()
    print("Unity ZIP, GUID and snapshots OK", flush=True)
    go("autocut", "#example93")
    p.click("#example93")
    p.wait_for_selector("#edit93")
    p.click("#none93")
    p.fill("#add93 [name=from]", "1.110")
    p.fill("#add93 [name=to]", "1.221")
    p.locator("[data-delete]").evaluate_all("bs=>bs.reverse().forEach(b=>b.click())")
    while p.locator("[data-delete]").count():
        p.locator("[data-delete]").first.click()
    p.fill("#add93 [name=from]", "1")
    p.fill("#add93 [name=to]", "2")
    p.click("#add93 button")
    p.click("#render93")
    expect(p.locator("#download93")).to_be_visible(timeout=45000)
    assert get("#download93")[4:8] == b"ftyp"
    with zipfile.ZipFile(io.BytesIO(get("#pack93"))) as z:
        assert json.loads(z.read("Mango/edits.json"))["keep"] == [[0, 1], [2, 4]]
        assert b'data-media-start="2.000"' in z.read("Mango/index.html")
    p.click("#none93")
    expect(p.locator("#download93")).to_be_hidden()
    fit()
    print("MP4, undo and project OK", flush=True)
    go("sculpt", "#make93")
    p.fill("#description93", "зелёная ваза")
    p.click("#prompt93 button")
    if os.environ.get("MANGO93_NO_SCULTA"):
        return
    expect(p.locator("#output93")).to_be_visible()
    assert get("#glb93")[:4] == b"glTF"
    assert json.loads(get("#file93"))["materials"][0]["color"] == "33af89"
    fit()
    print("Sculta GLB, PNG and Forma JSON OK", flush=True)
    if p.locator("#forma93").is_visible():
        p.click("#forma93")
        p.wait_for_url("**/forma/", timeout=25000)
        expect(p.locator("#title")).to_have_text("Импорт", timeout=20000)
        expect(p.locator("#source")).to_have_text("Файл Forma")
        assert not errors, errors
        print("Forma bridge displayed generated model", flush=True)
    p.set_viewport_size(dict(width=1350, height=860))
    for k, sel in [
        ("widgets", "#clock93"),
        ("assets", "#zip93"),
        ("sculpt", "#make93"),
        ("autocut", "#scan93"),
        ("recent", "#r-go"),
        ("dashboard", "#state9"),
    ]:
        go(k, sel)
    print("Desktop 9.3 and dashboard OK", flush=True)
    p.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(
            headless=True,
            executable_path=os.environ.get("CHROME_PATH", "/usr/bin/chromium"),
            args=["--enable-unsafe-swiftshader"],
        )
        run(browser)
        browser.close()
