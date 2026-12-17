"""Chromium end-to-end validation of diagnostic tools on the isolated Mango instance."""

import hashlib
import json
import os
from pathlib import Path

from playwright.sync_api import sync_playwright

out = Path("work")
out.mkdir(exist_ok=True)
base = "http://127.0.0.1:3051/agent/"


def upload(sel, name, content):
    p.set_input_files(sel, dict(name=name, mimeType="text/plain", buffer=content.encode()))


def export(sel):
    with p.expect_download() as info:
        p.click(sel)
    return json.loads(info.value.path().read_text())


def fit():
    assert p.evaluate("document.documentElement.scrollWidth<=innerWidth"), p.url


def goto(k):
    p.goto("about:blank")
    p.goto(base + "#plugins/" + k)
    p.wait_for_selector("#p6tool > *")
    fit()


def capture(name):
    p.screenshot(path=out / (name + ("-mobile" if w < 500 else "") + ".png"))


with sync_playwright() as driver:
    browser = driver.chromium.launch(
        headless=True,
        executable_path=os.getenv("CHROME_PATH", "/usr/bin/chromium"),
        args=["--enable-unsafe-swiftshader"],
    )
    for w in (1330, 360):
        p = browser.new_page(viewport={"width": w, "height": 945})
        p.set_default_timeout(6500)
        errors = []
        p.on("pageerror", lambda e, log=errors: log.append(str(e)))
        p.on("console", lambda msg: print(msg.text[:180]) if msg.type == "error" else None)
        p.on("dialog", lambda d: d.accept())
        goto("diagnostics")
        p.wait_for_selector("#d-system table")
        fit()
        capture("diagnostics")
        r = export("#d-json")
        assert r["schema"] == "mango-device/1"
        r["runtimes"] = [dict(name="Microsoft.NETCore.App", version="8.0.10")]
        upload("#d-local", "device.json", json.dumps(r))
        p.wait_for_selector('#d-title:has-text("Ваш")')
        upload(
            "#d-dot",
            "app.runtimeconfig.json",
            '{"runtimeOptions":{"framework":{"name":"Microsoft.NETCore.App","version":"8.0.2"}}}',
        )
        p.wait_for_selector('#d-match:has-text("Есть подходящая")')
        upload(
            "#d-proj",
            "demo.csproj",
            "<Project><PropertyGroup><PublishAot>true</PublishAot><RuntimeIdentifier>linux-x64</RuntimeIdentifier></PropertyGroup></Project>",
        )
        p.wait_for_selector('#d-aot:has-text("Запрошена публикация")')
        assert "linux-x64" in p.inner_text("#d-aot")
        upload(
            "#d-proj",
            "profile.pubxml",
            '<Project><PropertyGroup Condition="Release"><PublishAot>true</PublishAot></PropertyGroup></Project>',
        )
        p.wait_for_selector('#d-aot:has-text("Проверьте условия")')
        fit()
        p.click('[data-dtab="paper"]')
        d = p.frame_locator("#d-desk")
        d.locator("#text").fill("abc")
        d.locator("summary").click()
        d.locator("#digest").click()
        p.wait_for_timeout(300)
        assert hashlib.sha256(b"abc").hexdigest() in d.locator("#hash").inner_text(), d.locator(
            "#note"
        ).inner_text()
        d.locator("#new").click()
        d.locator("#text").fill("abd")
        d.locator("#compare").click()
        assert "abc" in d.locator("#hash").inner_text()
        f = p.frame(url=base + "desk6.html")
        assert f.evaluate("window.origin") == "null"
        assert f.evaluate("async()=>{try{await fetch('/agent/');return false}catch{return true}}")
        assert f.evaluate("document.documentElement.scrollWidth<=innerWidth")
        fit()
        p.click('[data-dtab="python"]')
        p.click("#d-sample")
        p.click("#d-build")
        p.wait_for_selector(".dxBranch")
        assert "report" in p.inner_text("#d-flow")
        p.click("#d-next")
        assert "2" in p.inner_text("#d-step")
        fit()
        p.click('[data-dtab="qa"]')
        p.click("#d-qaSample")
        assert export("#d-qaSave")["tests"]["failures"] == 1
        fit()
        p.click('[data-dtab="speed"]')
        upload(
            "#d-har",
            "time.har",
            '{"log":{"entries":[{"time":12,"response":{"status":503},"request":{"url":"private"}}]}}',
        )
        p.wait_for_selector("#d-timing progress")
        r = export("#d-summary")
        assert r["p95Ms"] == 12 and r["errors"] == 1 and "private" not in str(r)
        fit()
        print("Diagnostics passed", w)
        goto("recent")
        p.click("#r-demo")
        capture("recent")
        assert export("#r-json")["demo"]
        p.fill("#r-title", "My video")
        p.fill("#r-text", "subtitle text")
        p.fill("#r-date", p.locator("#r-date").get_attribute("max"))
        p.click("#r-add")
        assert export("#r-json")["sections"][-1]["items"][0]["text"] == "subtitle text"
        fit()
        print("Recent passed", w)
        goto("unity")
        p.click("#u-inspect > summary")
        p.click("#ua-demo")
        try:
            p.wait_for_selector("#ua-preview canvas")
            p.wait_for_function("document.querySelector('#ua-time').value>0")
            p.select_option("#ua-clip", "1")
            p.click("#ua-play")
            assert p.inner_text("#ua-play") == "Играть"
            assert len(export("#ua-save")["tracks"]) == 2
            fit()
            p.eval_on_selector("#u-inspect", "(el)=>el.scrollIntoView()")
            p.wait_for_timeout(400)
            capture("viewer")
            upload("#ua-file", "test.obj", "v 0 0 0\nv 0 1 0\nv 1 0 0\nf 1 2 3\n")
            p.wait_for_selector('#ua-info:has-text("клипов — 0")')
            p.set_input_files("#ua-file", "public/icon-192.png")
            p.wait_for_selector("#ua-preview img")
            assert "192" in p.inner_text("#ua-info")
            upload(
                "#ua-file",
                "asset.json",
                json.dumps(
                    dict(
                        schema="mango-assets/1",
                        items=[dict(name="model", size=22, kind="Mesh", guid="")],
                    )
                ),
            )
            p.wait_for_selector('#ua-rows:has-text("Mesh")')
            fit()
        finally:
            print("Viewer", w, p.inner_text("#ua-info"), errors)
        assert not errors, errors
        p.close()
    browser.close()
