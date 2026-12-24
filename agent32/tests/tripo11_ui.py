"""Local Tripo flows, including a simulated remote task and the real model viewer."""
import io
import os
from pathlib import Path
import sys
from PIL import Image
from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from release7 import temporary_server

url="http://127.0.0.1:3051/agent/#plugins/tripo"
asset=(ROOT/"examples/Mango-Crystal.glb").read_bytes()
os.environ.pop("TRIPO_API_KEY",None)
errors=[]
(ROOT/"work").mkdir(exist_ok=True)
with temporary_server(), sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv("CHROME_PATH","/usr/bin/chromium"),headless=True)
    page=browser.new_page()
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.set_default_timeout(12000)
    page.goto(url)
    expect(page.locator("#tr-config")).to_contain_text("не задан")
    expect(page.locator("#tr-send")).to_be_hidden()
    expect(page.locator("#tr-imagebox")).to_be_hidden()
    page.click('#tr-humanoit summary')
    expect(page.locator('#tr-humanoit a').first).to_have_attribute('href','https://humanoit.dev/')
    for width in (1366,390,320):
        page.set_viewport_size({"width":width,"height":900})
        page.wait_for_timeout(250)
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1"),width
        page.screenshot(path=ROOT/f"work/tripo-{width}.png",full_page=True)
    expect(page.locator("#tr-task")).to_be_hidden()
    page.click("#tr-demo")
    expect(page.locator("#m9status")).to_contain_text("Mango-Crystal.glb")
    page.locator('button[data-key="tripo"]').first.click()
    expect(page.locator("#tr-config")).to_contain_text("не задан")
    page.set_input_files("#tr-local",{"name":"MyModel.glb","buffer":asset,"mimeType":"model/gltf-binary"})
    expect(page.locator("#m9status")).to_contain_text("MyModel.glb")
    expect(page.locator("#m9stats strong").last).to_have_text("2")
    count=[]
    def fake(route):
        path=route.request.url.split("/tripo/")[-1]
        if path=="config":return route.fulfill(json={"configured":True,"model":"v3.1-20260211"})
        if path=="generate":
            count.append(route.request.post_data_buffer)
            return route.fulfill(json={"task_id":"unit-01"})
        if path=="tasks/unit-01":return route.fulfill(json={"status":"success","ready":True,"progress":100})
        if path=="tasks/unit-01/model":return route.fulfill(body=asset,content_type="model/gltf-binary")
        return route.abort()
    page.route("**/api/plugins/tripo/**",fake)
    page.locator('button[data-key="tripo"]').first.click()
    expect(page.locator("#tr-config")).to_contain_text("Ключ задан")
    page.fill("#tr-prompt","blue glass globe")
    page.once("dialog",lambda d:d.dismiss())
    page.click("#tr-send")
    assert not count
    page.once("dialog",lambda d:d.accept())
    page.click("#tr-send")
    expect(page.locator("#tr-result")).to_be_visible()
    assert len(count)==1 and b'blue glass globe' in count[-1]
    page.reload()
    expect(page.locator("#tr-id")).to_have_value("unit-01")
    page.click("#tr-status")
    expect(page.locator("#tr-result")).to_be_visible()
    assert len(count)==1
    with page.expect_download() as f:
        page.click("#tr-save")
    assert Path(f.value.path()).read_bytes()==asset
    page.click("#tr-photo")
    img=io.BytesIO()
    Image.new("RGB",(2048,1024),"blue").save(img,"PNG")
    page.set_input_files("#tr-file",{"name":"test.png","buffer":img.getvalue(),"mimeType":"image/png"})
    expect(page.locator("#tr-img")).to_be_visible()
    page.once("dialog",lambda d:d.accept())
    page.click("#tr-send")
    expect(page.locator("#tr-result")).to_be_visible()
    assert len(count)==2 and b'filename="reference.png"' in count[-1] and b'blue glass globe' not in count[-1]
    page.click("#tr-preview")
    expect(page.locator("#m9status")).to_contain_text("Tripo-unit-01.glb")
    assert not errors, errors
    browser.close()
print("Tripo UI OK")
