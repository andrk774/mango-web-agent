"""Use a disposable Mango instance on 127.0.0.1:3051. Writes one test file to Drive."""

import io
import os
import tarfile
import zipfile
from pathlib import Path

from playwright.sync_api import sync_playwright

root = "http://127.0.0.1:3051/agent/"
out = Path("work")
out.mkdir(exist_ok=True)


def check_package(raw):
    with tarfile.open(fileobj=io.BytesIO(raw), mode="r:gz") as z:
        return {
            z.extractfile(item).read().decode(): z.extractfile(
                item.name.split("/")[0] + "/asset.meta"
            ).read()
            for item in z.getmembers()
            if item.name.endswith("/pathname")
        }


def shot(name):
    p.wait_for_timeout(200)
    p.screenshot(path=out / (name + ".png"), full_page=True)
    assert p.evaluate("document.documentElement.scrollWidth<=innerWidth"), name


def save(selector):
    with p.expect_download(timeout=55000) as event:
        p.locator(selector).first.click()
    d = event.value
    assert d.failure() is None
    return d.path().read_bytes()


with sync_playwright() as pw:
    browser = pw.chromium.launch(
        headless=True, executable_path=os.getenv("CHROME_PATH", "/usr/bin/chromium")
    )
    p = browser.new_page(viewport={"width": 1360, "height": 960})
    p.set_default_timeout(22000)
    errors = []
    p.on("pageerror", lambda error: errors.append(str(error)))
    try:
        p.goto(root + "#plugins")
        p.click("[data-plugin=unity] [data-p6=open]")
        p.wait_for_selector("#u-source")
        shot("unity")
        p.click("#u-check")
        p.wait_for_selector("#u-json")
        assert "Crystal.obj" in p.inner_text("#u-report")
        assert len(check_package(save("#u-build"))) == 4
        assert any(n.endswith("/MangoUnity.cs") for n in check_package(save(".u6-end a[download]")))
        with zipfile.ZipFile(io.BytesIO(save("#u-project"))) as project:
            assert project.read("ExportedProject/ProjectSettings/ProjectVersion.txt").startswith(
                b"m_EditorVersion: 2021.3."
            )
            assert project.read("ExportedProject/Assets/MangoImports/Crystal/Crystal.obj")
            assert project.testzip() is None
        print("Editor, demo, project, report OK")
        p.select_option("#u-source", "files")
        p.fill("#u-folder", "Set_1")
        png = Path("public/icon-192.png").read_bytes()
        p.set_input_files("#u-files", dict(name="icon.png", mimeType="image/png", buffer=png))
        p.select_option("#u-type", "sprite")
        assert p.is_disabled("#u-wrap") and not p.is_checked("#u-mips")
        p.select_option("#u-type", "color")
        assert p.is_checked("#u-mips") and p.input_value("#u-wrap") == "repeat"
        p.select_option("#u-type", "sprite")
        p.select_option("#u-size", "1024")
        with zipfile.ZipFile(io.BytesIO(save("#u-zip"))) as z:
            assert z.read("Assets/MangoImports/Set_1/icon.png") == png
            meta = z.read("Assets/MangoImports/Set_1/icon.png.meta")
            assert b"textureType: 8" in meta and b"maxTextureSize: 1024" in meta
        print("PNG, sprite controls, Assets ZIP OK")
        for value in ("forma", "paints"):
            if not p.locator('#u-source option[value="' + value + '"]').count():
                continue
            p.select_option("#u-source", value)
            p.click("#u-check")
            p.wait_for_selector("#u-json")
            count = p.locator("#u-report tbody tr").count() - 1
            assert count == {"forma": 11, "paints": 30}[value], count
            print(value, count, "OK")
        p.set_viewport_size({"width": 360, "height": 820})
        p.select_option("#u-source", "files")
        p.evaluate("window.scrollTo(0,0)")
        shot("unity-mobile")
        p.goto("about:blank")
        p.goto(root + "#plugins/drive")
        p.set_input_files("#p6upload", dict(name="test-unity.png", mimeType="image/png", buffer=png))
        p.wait_for_selector('#toast:has-text("Файл добавлен")')
        p.fill("#p6search", "test-unity.png")
        p.locator("[data-p6=unityFile]").first.click()
        p.wait_for_selector("#u-drive input:checked")
        assert p.input_value("#u-source") == "drive"
        result = check_package(save("#u-build"))
        assert "Assets/MangoImports/Textures/test-unity.png" in result
        assert not errors, errors
        print("Mobile 360, Drive transfer and native package OK")
    finally:
        if p.locator("#u-status").count():
            print("Status", p.inner_text("#u-status"))
        if errors:
            print("JS", errors)
        browser.close()
