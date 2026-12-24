"""Browser-only router inventory on the temporary release server."""

import json
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

out = Path("work")
out.mkdir(exist_ok=True)
url = "http://127.0.0.1:3051/agent/"
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path="/usr/bin/chromium", headless=True)
    p = browser.new_page(viewport={"width": 1360, "height": 1020}, accept_downloads=True)
    p.set_default_timeout(5500)
    errors, requests = [], []
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.on("dialog", lambda d: d.accept())
    p.on("request", lambda r: requests.append((r.method, r.url, r.post_data or "")))

    def tab(k):
        p.click(f'[data-rt-tab="{k}"]')

    def fit():
        assert p.evaluate("""document.documentElement.scrollWidth <= innerWidth &&
          document.querySelector('#router7').scrollWidth <= document.querySelector('#router7').clientWidth+1""")

    def upload(name, data, target="#rt-file"):
        if not isinstance(data, bytes):
            data = data.encode()
        p.set_input_files(target, dict(name=name, mimeType="text/plain", buffer=data))

    def download(k):
        with p.expect_download() as event:
            p.click("#rt-" + k)
        return event.value.path().read_bytes()

    def save():
        p.click("#rt-entry button[type=submit]")

    def check_net():
        p.click("#rt-net button[type=submit]")

    def snapshot():
        return json.loads(download("json"))

    def rows(n):
        expect(p.locator(".rt-device")).to_have_count(n)

    try:
        p.goto(url + "#plugins")
        p.click("[data-plugin=routers] [data-p6=open]")
        p.wait_for_selector("#rt-start")
        fit()
        sample = download("template")
        assert b"channel" in sample
        p.click("#rt-try")
        rows(6)
        expect(p.locator("#rt-rows")).to_contain_text("Ручной IP")
        fit()
        p.locator("#plugins6").screenshot(path=out / "routers.png")
        saved = snapshot()
        assert saved["lan"]["prefix"] == 24
        tab("wifi")
        assert "канале 11" in p.inner_text("#rt-bars")
        assert p.locator(".rt-bar b").all_text_contents() == ["100", "5", "0"]
        tab("lan")
        expect(p.locator("#rt-checks")).to_contain_text("3 из 100")
        p.fill("[name=start]", "192.168.1.1")
        check_net()
        expect(p.locator("#rt-alert")).to_contain_text("шлюз")
        p.fill("[name=start]", "192.168.1.111")
        check_net()
        expect(p.locator("#rt-checks")).to_contain_text("Вне пула DHCP")
        tab("devices")
        p.select_option("#rt-filter", "warnings")
        rows(1)
        p.fill("#rt-search", "Ноутбук")
        rows(1)
        p.click("[data-rt-action=edit]")
        p.fill("[name=ip]", "192.168.1.112")
        save()
        rows(6)
        tab("diff")
        upload("old.json", json.dumps(saved), "#rt-old")
        expect(p.locator("#rt-changes")).to_contain_text("Изменений — 2")
        diff = download("report").decode()
        assert "192.168.1.102 → 192.168.1.112" in diff and "Сеть и DHCP" in diff
        p.click("#rt-forget")
        assert not p.is_visible("#rt-report")
        print("Catalog, pool math, radio overlap, filters, edits and comparison passed")
        p.click("#rt-clear")
        p.goto("about:blank")
        p.goto(url + "#plugins/routers")
        p.wait_for_selector("#rt-start")
        requests.clear()
        upload("sample.tsv", "ip\tname\tmac\n10.0.0.1\thome\t")
        rows(1)
        upload("sample.csv", sample)
        rows(6)
        assert download("csv") == sample and snapshot()["lan"] is None
        upload("saved.json", json.dumps(saved))
        expect(p.locator("#rt-rows")).to_contain_text("Ручной IP")
        assert snapshot() == saved
        for filename, data in [
            ("bad.csv", "name,ip\none,8.8.8.8"),
            ("bad.csv", "ip,ip\n1,2"),
            ("bad.json", "[{"),
            ("bad.json", '[{"ip":"10.0.0.1","role":"ap","channel":44}]'),
            ("bad.csv", "ip,mac\n10.0.0.1,unknown"),
            ("bad.csv", b"\xff"),
            ("large.csv", b" " * (1024**2 + 1)),
            ("large.json", json.dumps([dict(ip="10.0.0.1")] * 1001)),
        ]:
            upload(filename, data)
            p.wait_for_selector("#rt-alert")
            rows(6)
            assert "Ручной IP" in p.inner_text("#rt-rows")
            p.evaluate("document.querySelector('#rt-alert').hidden=true")
        assert snapshot() == saved
        upload(
            "local.csv",
            '\ufeffИмя;IP-адрес;MAC-адрес;extra\r\n"routerUnique; ""test""";10.3.0.8;02-A0-00-00-00-02;omit_me\r\n=1+2;10.3.0.8;02a000000002;x\r\n"<b>Текст</b>";10.3.0.2;;x',
        )
        rows(3)
        assert p.locator("#rt-rows .rt-note").count() == 4
        assert "<b>Текст</b>" in p.inner_text("#rt-rows")
        csv = download("csv").decode()
        assert "'=1+2" in csv and "omit_me" not in csv and "02:A0:00:00:00:02" in csv
        assert snapshot()["devices"][0]["name"] == 'routerUnique; "test"'
        tab("diff")
        upload("old.json", json.dumps(saved), "#rt-old")
        expect(p.locator("#rt-changes")).to_contain_text("неоднозначно")
        assert not p.is_visible("#rt-report")
        p.click("#rt-clear")
        p.click("#rt-add")
        p.fill("[name=name]", "Локальная запись")
        p.fill("[name=ip]", "192.168.10.000")
        save()
        expect(p.locator("#rt-alert")).to_contain_text("IPv4")
        p.fill("[name=ip]", "172.31.0.2")
        save()
        rows(1)
        p.click("[data-rt-action=delete]")
        p.wait_for_selector("#rt-start")
        assert all(
            method == "GET"
            and u.startswith(url)
            and "routerUnique" not in u + body
            and "10.3.0" not in u + body
            for method, u, body in requests
            if not u.startswith("blob:")
        ), requests
        assert not p.evaluate("JSON.stringify([localStorage, sessionStorage]).includes('routerUnique')")
        print("Round trip, rejected imports, CSV formatting, repeated addresses, local data only passed")
        p.set_viewport_size({"width": 360, "height": 800})
        p.click("#rt-example")
        rows(6)
        fit()
        p.locator("#plugins6").screenshot(path=out / "routers-mobile.png")
        for width in [320, 360, 390, 768, 1024]:
            p.set_viewport_size({"width": width, "height": 850})
            for name in ["devices", "wifi", "lan", "diff"]:
                tab(name)
                fit()
        p.click("#rt-add")
        p.select_option("[name=role]", "router")
        assert p.is_visible("[name=channel]")
        fit()
        p.click("#rt-cancel")
        upload("long.json", json.dumps([dict(name="x" * 80, ip="10.0.0." + str(i)) for i in range(1, 101)]))
        rows(50)
        p.click("#rt-more")
        rows(100)
        fit()
        assert not errors, errors
        print("Phone and desktop layouts, direct link, long names and pagination passed")
    except Exception:
        p.screenshot(path=out / "router-error.png")
        print("Errors", errors, p.locator("body").inner_text()[-1300:])
        raise
    finally:
        browser.close()
