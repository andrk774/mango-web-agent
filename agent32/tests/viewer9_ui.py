"""Exercise the model viewer only against the isolated Mango preview."""
import base64
import json
import os
import re
import struct
from pathlib import Path

from PIL import Image
from playwright.sync_api import expect, sync_playwright

url = "http://127.0.0.1:3051/agent/#plugins/modelview"
executable = os.getenv("CHROME_PATH", "/usr/bin/chromium")
example = Path(__file__).resolve().parents[1] / "examples/Mango-Crystal.glb"


def textured_fixture(external=False):
    data = example.read_bytes()
    end = 20 + struct.unpack_from("<I", data, 12)[0]
    doc = json.loads(data[20:end])
    binary = bytearray(data[end + 8:])
    # Move the entire animated root far from its rest pose, then farther at t=1.
    clip = doc["animations"][0]
    channel = next(c for c in clip["channels"] if c["target"]["path"] == "translation")
    channel["target"]["node"] = 0
    accessor = doc["accessors"][clip["samplers"][channel["sampler"]]["output"]]
    offset = doc["bufferViews"][accessor["bufferView"]]["byteOffset"]
    for i in range(accessor["count"]):
        struct.pack_into("<f", binary, offset + 12 * i, 30 if i % 2 == 0 else 60)
    accessor["min"][0], accessor["max"][0] = 30, 60
    image = base64.b64decode(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII="
    )
    doc["images"] = [{"bufferView": len(doc["bufferViews"]), "mimeType": "image/png"}]
    if external:
        doc["images"] = [{"uri": "missing.png"}]
    doc["bufferViews"].append({"buffer": 0, "byteOffset": len(binary), "byteLength": len(image)})
    binary += image
    doc["buffers"][0]["byteLength"] = len(binary)
    doc["textures"] = [{"source": 0}]
    doc["materials"][0]["pbrMetallicRoughness"]["baseColorTexture"] = {"index": 0}
    header = json.dumps(doc).encode()
    header += b" " * (-len(header) % 4)
    return {
        "name": "pixel.glb",
        "mimeType": "model/gltf-binary",
        "buffer": (
            struct.pack("<4sIII4s", b"glTF", 2, 28 + len(header) + len(binary), len(header), b"JSON")
            + header + struct.pack("<I4s", len(binary), b"BIN\0") + binary
        ),
    }


def visible_pixels(page):
    with page.expect_download() as result:
        page.click("#m9png")
    with Image.open(result.value.path()) as image:
        assert image.format == "PNG"
        return sum(image.getchannel("A").histogram()[1:])


with sync_playwright() as pw:
    errors = []
    for webgl in (True, False):
        browser = pw.chromium.launch(
            headless=True,
            executable_path=executable,
            args=[] if webgl else ["--disable-webgl"],
        )
        page = browser.new_page(viewport={"width": 1200, "height": 920})
        page.set_default_timeout(12000)
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        requests = []
        page.on("request", lambda request: requests.append(request.url))
        page.goto(url)
        page.wait_for_selector("#m9stats strong")
        assert page.locator("#m9stats strong").all_text_contents()[-1] == "2"
        if not webgl:
            assert "WebGL 2" in page.inner_text("#m9status")
            assert page.is_hidden("#m9tools")
        else:
            page.wait_for_selector("#m9stage canvas")
            page.click("#m9play")
            expect(page.locator("#m9seek")).to_have_value(re.compile(r"^(?=[0-9.]*[1-9])[0-9.]+$"), timeout=12000)
            page.click("#m9stop")
            assert float(page.input_value("#m9seek")) == 0
            page.select_option("#m9clip", "1")
            page.fill("#m9seek", "1")
            solid = visible_pixels(page)
            page.check("#m9wire")
            page.fill("#m9color", "#ff4433")
            page.fill("#m9light", "75")
            page.click("#m9restore")
            page.click("#m9reset")
            assert 100 < visible_pixels(page) < solid
            page.set_viewport_size({"width": 360, "height": 800})
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        page.set_input_files(
            "#m9file",
            {
                "name": "triangle.obj",
                "mimeType": "text/plain",
                "buffer": b"# C:\\art\\source\nmtllib C:\\art\\model.mtl\n"
                b"v 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\n",
            },
        )
        page.locator("#m9status").get_by_text("triangle.obj").wait_for()
        assert page.is_hidden("#m9animation")
        with page.expect_download() as result:
            page.click("#m9stl")
        stl = result.value.path().read_bytes()
        assert len(stl) == 134 and struct.unpack_from("<I", stl, 80)[0] == 1
        page.set_input_files(
            "#m9file", {"name": "broken.glb", "mimeType": "model/gltf-binary", "buffer": b"!"}
        )
        page.get_by_text("Выберите файл GLB 2.0.").wait_for()
        page.set_input_files("#m9file", textured_fixture(external=True))
        page.get_by_text("Внешние ссылки отключены.", exact=False).wait_for()
        assert not any("missing.png" in request for request in requests)
        page.set_input_files("#m9file", textured_fixture())
        page.locator("#m9status").get_by_text("pixel.glb").wait_for()
        if webgl:
            assert visible_pixels(page) > 100
            page.fill("#m9seek", "1")
            assert visible_pixels(page) == 0
            page.click("#m9reset")
            assert visible_pixels(page) > 100
        page.set_input_files("#m9file", example)
        page.wait_for_selector("#m9info")
        page.evaluate("p6Cleanup()")
        assert page.locator("#m9stage canvas").count() == 0
        browser.close()
    assert not errors, errors
    print("Viewer GLB, OBJ, animations, PNG, STL, 360 px, WebGL fallback and cleanup passed")
