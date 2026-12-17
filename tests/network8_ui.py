"""No uploads to external services. Use a disposable local Mango instance."""

import io, json, struct, zipfile
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from pypdf import PdfReader
from PIL import Image


def binary_manifest():
    # Minimal independent fixture in the documented Android resource XML format
    words = [
        "manifest",
        "package",
        "com.mango.example",
        "versionName",
        "2.0",
        "http://schemas.android.com/apk/res/android",
        "uses-permission",
        "name",
        "android.permission.INTERNET",
    ]
    pack = struct.pack
    offsets = b""
    strings = b""
    for word in words:
        offsets += pack("<I", len(strings))
        strings += bytes([len(word), len(word)]) + word.encode() + b"\0"
    strings += b"\0" * (-len(strings) % 4)
    pool = (
        pack("<HHIIIIII", 1, 28, 28 + len(offsets) + len(strings), len(words), 0, 256, 28 + len(offsets), 0)
        + offsets
        + strings
    )
    null = 0xFFFFFFFF

    def node(start, tag, attrs=()):
        data = pack("<II", null, tag)
        if start:
            data += pack("<HHHHHH", 20, 20, len(attrs), 0, 0, 0)
            for ns, key, value in attrs:
                data += pack("<IIIHBBI", ns, key, value, 8, 0, 3, value)
        return pack("<HHIII", 0x102 if start else 0x103, 16, 16 + len(data), 1, null) + data

    tree = (
        pool
        + node(True, 0, [(null, 1, 2), (5, 3, 4)])
        + node(True, 6, [(5, 7, 8)])
        + node(False, 6)
        + node(False, 0)
    )
    return pack("<HHI", 3, 8, 8 + len(tree)) + tree


def package(new):
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED if new else zipfile.ZIP_STORED) as z:
        z.writestr(
            "AndroidManifest.xml",
            binary_manifest()
            if new
            else '<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="com.mango.example" android:versionName="1.0"><uses-sdk android:targetSdkVersion="34"/><application><activity android:name=".Sample"/></application></manifest>',
        )
        z.writestr("classes.dex", "test-file")
        z.writestr("lib/arm64-v8a/libsample.so", "fixture")
        z.writestr("res/drawable/sample.png", "fixture")
        if new:
            z.writestr("classes2.dex", "test")
    return buf.getvalue()


out = Path("work")
url = "http://127.0.0.1:3051/agent/"
with sync_playwright() as pw:
    browser = pw.chromium.launch(headless=True, executable_path="/usr/bin/chromium")
    page = browser.new_page(viewport=dict(width=1360, height=920))
    page.set_default_timeout(7500)
    errors = []
    requests = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("dialog", lambda d: d.accept())
    page.on("request", lambda r: requests.append((r.method, r.url)))

    def upload(k, name, raw, mime="application/octet-stream"):
        page.set_input_files("#" + k, dict(name=name, mimeType=mime, buffer=raw))

    def download(sel):
        with page.expect_download() as d:
            page.click(sel)
        return d.value.path().read_bytes()

    def tab(key):
        page.click(f'[data-rt-tab="{key}"]')

    def fit():
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"), page.evaluate(
            "[innerWidth,document.documentElement.scrollWidth]"
        )

    try:
        page.goto(url + "#plugins/routers")
        page.click("#rt-try")
        tab("map")
        expect(page.locator("[data-device]")).to_have_count(6)
        page.click("#rt-collapse")
        expect(page.locator("[data-device]")).to_have_count(1)
        page.click("#rt-expand")
        page.locator("#plugins6").screenshot(path=out / "network8.png")
        tab("wifi")
        assert page.locator(".n8-freq i").count() == 25
        assert "100 · 40" in page.inner_text("#rt-5g")
        tab("history")
        page.click("#rt-save")
        page.wait_for_selector("[data-snap]")
        page.check("#rt-auto")
        tab("devices")
        page.locator("[data-rt-action=edit]").first.click()
        page.fill("[name=room]", "Прихожая 2")
        b = io.BytesIO()
        Image.new("RGB", (9, 9), "teal").save(b, "PNG")
        upload("rt-photo", "demo.png", b.getvalue(), "image/png")
        page.wait_for_selector("#rt-thumb img")
        page.click("#rt-entry [type=submit]")
        tab("history")
        expect(page.locator("[data-snap]")).to_have_count(2)
        page.locator('[data-op="1"]').last.click()
        expect(page.locator("#rt-changes")).to_contain_text("Прихожая 2")
        doc = json.loads(download("#rt-json"))
        assert doc["devices"][0]["photo"].startswith("data:image/jpeg")
        tab("events")
        upload("rt-log", "report.log", b"01:10:20 DHCP ready\n02:20:30 DNS error\n03:31:01 WAN link down")
        expect(page.locator("#rt-logrows")).to_contain_text("DNS 1")
        tab("advice")
        assert "192.168" not in page.inner_text("#rt-context")
        assert "DHCP ready" not in page.inner_text("#rt-context")
        tab("services")
        upload("rt-ha", "sample.json", b'[{"entity_id":"sensor.temp","state":"22.1"}]')
        expect(page.locator("#rt-sensors")).to_contain_text("22.1")
        assert b"mango_devices 6" in download("#rt-prom")
        page.click("#rt-send")
        expect(page.locator("#rt-sent")).to_contain_text("Mango Drive")
        tab("stats8")
        assert "814" in page.inner_text("#rt-traffic")
        page.click("#rt-speed")
        page.wait_for_selector("#rt-result strong")
        assert page.locator("#rt-result strong").count() == 3
        page.evaluate("window.print=()=>{}")
        page.click("#rt-print")
        raw = page.pdf()
        text = " ".join(p.extract_text() for p in PdfReader(io.BytesIO(raw)).pages)
        assert "Mango Router" in text and "192.168.1.110" in text, text[:300]
        for width in [320, 390, 768, 1360]:
            page.set_viewport_size(dict(width=width, height=850))
            for key in [
                "devices",
                "lan",
                "wifi",
                "stats8",
                "map",
                "events",
                "advice",
                "history",
                "services",
                "diff",
            ]:
                tab(key)
                fit()
        page.goto(url + "?tool=routers")
        tab("history")
        expect(page.locator("[data-snap]")).to_have_count(2)
        page.locator('[data-op="0"]').first.click()
        expect(page.locator(".rt-device")).to_have_count(6)
        assert page.locator(".rt-device img").count() == 1
        page.click("#rt-clear")
        upload("rt-file", "old.json", b'{"format":"mango-router/1","devices":[{"ip":"10.0.0.1"}]}')
        expect(page.locator(".rt-device")).to_have_count(1)
        upload("rt-file", "openwrt.leases", b"1700000000 02:00:00:00:00:01 10.0.0.6 test-device *")
        expect(page.locator("#rt-rows")).to_contain_text("test-device")
        upload(
            "rt-file",
            "mikrotik.csv",
            b"address,mac-address,host-name,rx-bytes\n10.0.0.2,020000000001,desktop,1048576",
        )
        expect(page.locator("#rt-rows")).to_contain_text("desktop")
        assert json.loads(download("#rt-json"))["devices"][0]["rx"] == 1
        upload(
            "rt-file",
            "loop.json",
            b'[{"role":"ap","ip":"10.0.0.1","parent":"10.0.0.2"},{"role":"ap","ip":"10.0.0.2","parent":"10.0.0.1"}]',
        )
        expect(page.locator("#rt-rows")).to_contain_text("Кольцо связей")
        print(
            "Map, Wi-Fi, archives, photos, local logs, sensors, Drive, speed test, PDF, layouts and vendor exports passed"
        )
        page.goto(url + "?tool=android")
        page.wait_for_selector("#apk-main")
        requests.clear()
        upload("apk-main", "before.apk", package(False))
        expect(page.locator("#apk-info")).to_contain_text("arm64-v8a")
        upload("apk-next", "after.apk", package(True))
        expect(page.locator("#apk-diff")).to_contain_text("1.0 → 2.0")
        info = json.loads(download("#apk-json"))
        assert info["next"]["permissions"] == ["android.permission.INTERNET"]
        assert info["next"]["dex"] == ["classes.dex", "classes2.dex"]
        assert len(info["changes"]) == 2
        page.select_option("#apk-group", "res/")
        expect(page.locator("#apk-tree")).to_contain_text("1 из 1")
        page.locator("#plugins6").screenshot(path=out / "android8.png")
        upload("apk-next", "invalid.apk", b"not an archive")
        expect(page.locator("#apk-status")).to_contain_text("Не удалось")
        assert not page.inner_text("#apk-diff")
        upload("apk-source", "strings.xml", b"<resources/>")
        page.fill(
            "#apk-editor", '<resources><string name="a">A</string><string name="a">B</string></resources>'
        )
        page.click("#apk-check")
        expect(page.locator("#apk-note")).to_contain_text("повторяющиеся")
        page.fill("#apk-editor", '<resources><string name="title">Тест</string></resources>')
        assert "Тест" in download("#apk-save").decode()
        page.click("#apk-readlines")
        page.fill("#apk-value", "Hello & Mango")
        page.click("#apk-apply")
        assert "Hello &amp; Mango" in page.input_value("#apk-editor")
        page.click("#apk-restore")
        page.click("#apk-demo")
        assert page.locator("#apk-key option").count() == 2
        assert not any(method == "POST" for method, _ in requests)
        for width in (320, 390, 1100):
            page.set_viewport_size(dict(width=width, height=850))
            fit()
        print(
            "APK binary and plain XML, comparisons, resource editor, invalid input and local processing passed"
        )
        page.evaluate("Promise.race([navigator.serviceWorker.ready.then(()=>true),new Promise((_,reject)=>setTimeout(()=>reject(Error()),8000))])")
        page.context.set_offline(True)
        page.goto(url + "?tool=routers")
        page.wait_for_selector("#offline8")
        page.click("#rt-try")
        page.click("[data-local=android]")
        page.wait_for_selector("#apk-main")
        upload("apk-main", "offline.apk", package(True))
        expect(page.locator("#apk-info")).to_contain_text("arm64-v8a")
        page.click("[data-local=office9]")
        page.wait_for_selector("#o9-paper")
        assert download("#o9-docx").startswith(b"PK")
        assert not errors, errors
        print("Service worker and offline tools passed")
    except Exception:
        print("UI errors", errors, page.locator("body").inner_text()[-750:])
        page.screenshot(path=out / "network8-error.png")
        raise
    finally:
        browser.close()
