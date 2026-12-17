"""Run with a disposable Mango instance and a local simulated Home Assistant."""

import io
import json
import os
import sys
import time
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from unittest.mock import patch

from openpyxl import load_workbook
from PIL import Image
from playwright.sync_api import expect, sync_playwright
from pypdf import PdfReader

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from release7 import temporary_server

url = "http://127.0.0.1:3051/agent/"
api = url + "api/plugins/routers/home/"
key = "test-only-panel-key"
states = [
    dict(
        entity_id="binary_sensor.office",
        state="on",
        attributes=dict(friendly_name="Office", device_class="connectivity"),
    ),
    dict(
        entity_id="camera.entry",
        state="idle",
        attributes=dict(friendly_name="Door", access_token="omit-me"),
    ),
    dict(
        entity_id="binary_sensor.light",
        state="off",
        attributes=dict(device_class="light"),
    ),
]
frame = io.BytesIO()
Image.new("RGB", (180, 120), "teal").save(frame, format="JPEG")
frame = frame.getvalue()


class Fixture(BaseHTTPRequestHandler):
    mode = "ok"
    calls = []

    def log_message(self, *args):
        pass

    def do_GET(self):
        self.calls.append(self.path)
        if self.headers.get("Authorization") != "Bearer fake-ha-token":
            return self.send_error(401)
        if self.path == "/api/camera_proxy_stream/camera.entry":
            self.send_response(200)
            self.send_header(
                "Content-Type", "multipart/x-mixed-replace; boundary=frame"
            )
            self.end_headers()
            try:
                for _ in range(90):
                    self.wfile.write(
                        b"--frame\r\nContent-Type: image/jpeg\r\n\r\n" + frame + b"\r\n"
                    )
                    self.wfile.flush()
                    time.sleep(0.2)
            except OSError:
                pass
            return
        if self.mode == "fail":
            return self.send_error(503)
        for item in states:
            if self.path == "/api/states/" + item["entity_id"]:
                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.end_headers()
                self.wfile.write(json.dumps(item).encode())
                return
        self.send_error(404)


def check():
    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=True, executable_path="/usr/bin/chromium")
        ctx = browser.new_context(
            viewport=dict(width=1380, height=1040), accept_downloads=True
        )
        ctx.add_init_script("""window.toasts=[];
          window.Notification=class {
            static permission="granted";
            static async requestPermission(){return "granted"}
            constructor(title,{body}){window.toasts.push(body)}
          };""")
        page = ctx.new_page()
        page.set_default_timeout(6500)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("dialog", lambda d: d.accept())
        page.goto(url + "#plugins/network")

        def nw(k):
            return page.locator("#rt-nw-" + k)

        def click(k):
            return nw(k).click()

        def tab(k):
            return page.click('[data-rt-tab="' + k + '"]')

        def upload(data):
            nw("file").set_input_files(
                dict(
                    name="ha.json",
                    mimeType="application/json",
                    buffer=json.dumps(data).encode(),
                )
            )

        def download(k):
            with page.expect_download() as d:
                click(k)
            return d.value.path().read_bytes()

        def fit():
            assert page.evaluate(
                'document.documentElement.scrollWidth<=innerWidth && document.querySelector("#router7").scrollWidth<=document.querySelector("#router7").clientWidth+1'
            )

        expect(nw("connect")).to_be_visible()
        click("demo")
        expect(nw("counts").locator("strong")).to_have_text(["4", "2", "1", "1"])
        page.screenshot(path="work/monitor93.png")
        click("simulate")
        expect(nw("notice")).to_contain_text("Снова на связи")
        for width in (320, 360, 390, 768, 1380):
            page.set_viewport_size(dict(width=width, height=950))
            fit()
            if width == 390:
                rail = page.locator("#rail")
                rail.evaluate("el=>Promise.all(el.getAnimations().map(a=>a.finished))")
                assert rail.evaluate("el=>el.getBoundingClientRect().right<=0")
                page.screenshot(path="work/monitor93-mobile.png", full_page=True)
        nw("filter").select_option("camera")
        expect(nw("list").locator(".nw-device")).to_have_count(1)
        nw("filter").select_option("")
        test = dict(
            entity_id="binary_sensor.room",
            state="on",
            attributes={"device_class": "connectivity", "friendly_name": "=2+3"},
        )
        upload([test])
        expect(nw("list")).to_contain_text("=2+3")
        nw("keep").check()
        upload([dict(test, state="off")])
        expect(nw("events")).to_contain_text("На связи → Отключено")
        upload([test, test])
        expect(nw("notice")).to_contain_text("повторяется")
        expect(nw("counts").locator("strong")).to_have_text(["1", "0", "1", "0"])
        doc = load_workbook(io.BytesIO(download("excel")))
        assert doc.sheetnames == ["Сводка", "Устройства", "События"]
        assert (
            doc.worksheets[1]["A2"].data_type == "s"
            and doc.worksheets[1]["A2"].value == "=2+3"
        )
        assert doc.worksheets[2]["E2"].value == "Отключено"
        page.evaluate("window.print=()=>{}")
        click("pdf")
        assert (
            "Mango Network" in PdfReader(io.BytesIO(page.pdf())).pages[0].extract_text()
        )
        nw("list").locator(".nw-name").click()
        expect(page.locator("[name=entity_id]")).to_have_value("binary_sensor.room")
        page.fill("[name=ip]", "192.168.7.3")
        page.click("#rt-entry [type=submit]")
        tab("map")
        expect(page.locator("#rt-tree")).to_contain_text("Отключено")
        tab("monitor")
        expect(nw("list").locator(".nw-device")).to_have_count(1)
        click("demo")
        expect(nw("list").locator(".nw-device")).to_have_count(4)
        expect(nw("events")).not_to_contain_text("binary_sensor.room")
        assert load_workbook(io.BytesIO(download("excel"))).worksheets[2].max_row == 2
        click("demo")
        expect(nw("list").locator(".nw-device")).to_have_count(1)
        expect(nw("events")).to_contain_text("binary_sensor.room")
        expect(nw("counts").locator("strong")).to_have_text(["1", "0", "1", "0"])
        tab("events")
        page.click("#rt-logdemo")
        tab("monitor")
        calls = []

        def ai(route):
            calls.append(route.request.post_data_json)
            route.fulfill(json={"answer": "Сводка обработана"})

        page.route("**/plugins/ai/ask", ai)
        click("ai")
        expect(nw("answer")).to_contain_text("Сводка обработана")
        assert "DNS 1" in calls[0]["text"] and all(
            x not in str(calls)
            for x in ("192.168.7.3", "=2+3", "binary_sensor.room", "WAN link down")
        )
        tab("devices")
        page.click("#rt-clear")
        page.reload()
        expect(nw("events")).to_contain_text("binary_sensor.room")
        click("clear")
        assert not Fixture.calls

        def request(op, **data):
            return ctx.request.post(api + op, headers={"X-Mango": "1"}, data=data)

        assert request("states", access="wrong").status == 403
        assert request("view", access=key, entity="camera.unconfigured").status == 403
        assert request("states", access=key, url="invalid").status == 400
        assert not Fixture.calls
        result = request("states", access=key)
        assert (
            result.ok
            and "omit-me" not in result.text()
            and "fake-ha-token" not in result.text()
        )
        click("connect")
        nw("key").fill(key)
        nw("auth").locator("button").click()
        expect(nw("counts").locator("strong")).to_have_text(["3", "2", "0", "1"])
        page.locator("[data-nw-view]").click()
        expect(nw("image")).to_be_visible()
        assert download("still") == frame
        tab("map")
        assert page.locator("#rt-nw-image").get_attribute("src") is None
        tab("monitor")
        click("alerts")
        expect(nw("alerts")).to_contain_text("включены")
        Fixture.mode = "fail"
        click("refresh")
        expect(nw("when")).to_contain_text("устарели")
        expect(nw("counts").locator("strong")).to_have_text(["3", "0", "0", "1"])
        expect(nw("events").locator(".nw-event")).to_have_count(0)
        assert not page.evaluate("window.toasts")
        Fixture.mode = "ok"
        states[0]["state"] = "off"
        click("refresh")
        expect(nw("events")).to_contain_text("На связи → Отключено")
        click("refresh")
        expect(nw("refresh")).to_be_enabled()
        expect(nw("events").locator(".nw-event")).to_have_count(1)
        assert page.evaluate("window.toasts") == ["Отключено · 1"]
        click("pause")
        expect(nw("refresh")).to_be_disabled()
        click("pause")
        expect(nw("refresh")).to_be_enabled()
        click("disconnect")
        expect(nw("when")).to_contain_text("Остановлено")
        storage = page.evaluate("JSON.stringify([localStorage,sessionStorage])")
        assert (
            key not in storage
            and "omit-me" not in storage
            and "192.168.7.3" not in storage
        )
        page.goto(url + "router-offline.html")
        tab("monitor")
        assert not nw("connect").is_visible() and not nw("ai").is_visible()
        click("demo")
        assert load_workbook(io.BytesIO(download("excel"))).worksheets[1].max_row == 5
        assert not errors, errors
        print(
            "Network UI, HA state, access scope, MJPEG, offline mode, alerts, history, AI data and Excel/PDF passed"
        )
        browser.close()


if __name__ == "__main__":
    with ThreadingHTTPServer(("127.0.0.1", 0), Fixture) as server:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        with (
            patch.dict(
                os.environ,
                MANGO_HA_URL="http://127.0.0.1:" + str(server.server_port),
                MANGO_HA_TOKEN="fake-ha-token",
                MANGO_HA_ACCESS=key,
                MANGO_HA_ENTITIES=",".join(s["entity_id"] for s in states),
            ),
            temporary_server(),
        ):
            check()
        server.shutdown()
