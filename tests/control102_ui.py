"""Temporary database, two browser contexts, real compiler and UI checks."""

import tempfile
from playwright.sync_api import sync_playwright, expect
import daily94_ui as host

host.port = 3064
host.base = host.base.replace("3061", "3064")
from daily94_ui import server, ROOT, base

answers = {
    "cpp": "int solve(int a,int b,int c){vector<int> v{a,b,c};sort(v.begin(),v.end());return v[1];}",
    "cs": "static int solve(int a,int b,int c){int[] v={a,b,c};Array.Sort(v);return v[1];}",
    "java": "static int solve(int a,int b,int c){int[] v={a,b,c};Arrays.sort(v);return v[1];}",
    "php": "function solve($a,$b,$c){$v=[$a,$b,$c];sort($v);return $v[1];}",
    "go": "func solve(a,b,c int)int{if a>b{a,b=b,a};if b>c{b,c=c,b};if a>b{return a};return b}",
}
arrays = {
    "cpp": "int solve(vector<int> values){return values.size();}",
    "cs": "static int solve(int[] values){return values.Length;}",
    "java": "static int solve(int[] values){return values.length;}",
    "php": "function solve($values){return count($values);}",
    "go": "func solve(values []int)int{return len(values)}",
}


def main():
    with tempfile.TemporaryDirectory() as tmp, server(tmp), sync_playwright() as pw:
        b = pw.chromium.launch(executable_path="/usr/bin/chromium")
        p = b.new_page()
        p.set_default_timeout(12000)
        errors = []
        p.on(
            "pageerror",
            lambda e: (errors.append(str(e)), print(str(e)[:130], flush=True)),
        )
        p.on("dialog", lambda dlg: dlg.accept())
        p.goto(base + "#control")
        expect(p.locator("#c102-modules")).to_have_text("36 / 36", timeout=12000)
        expect(p.locator("#c102-list button")).to_have_count(36)
        expect(p.locator("#c102-jobs")).to_contain_text("Пока нет")

        def fit(name):
            for w in [1420, 390, 320, 800]:
                p.set_viewport_size(dict(width=w, height=940))
                p.wait_for_timeout(220)
                assert p.evaluate(
                    "document.documentElement.scrollWidth<=innerWidth+1"
                ), (name, w)
                if w in (1420, 390):
                    p.screenshot(path=ROOT / f"work/{name}-{w}.png", full_page=True)
            p.set_viewport_size(dict(width=1420, height=940))

        checks=[]
        def public_services(route):
            checks.append(route.request.post_data_json)
            route.fulfill(json=dict(checked=1750000000,services=[
                dict(key="github",name="GitHub API",state="ok",code=200),
                dict(key="youtube",name="YouTube",state="proxy",code=403),
            ]))
        p.route("**/plugins/control/connections",public_services)
        expect(p.locator("#c102-hours span")).to_have_count(24)
        expect(p.locator("#c102-uptime")).to_contain_text("Без замеров")
        assert not checks
        p.click("#c102-check")
        expect(p.locator("#c102-net")).to_contain_text("Отказ сетевого прокси")
        expect(p.locator("#c102-connection")).to_contain_text("1 из 2")
        with p.expect_download() as download:
            p.click("#c102-export")
        import json
        report=json.loads(download.value.path().read_text())
        assert report["connections"]["services"][1]["code"]==403
        assert report["schema"]=="mango-availability/1"
        assert checks==[{"confirm":True}]
        fit("control102")
        p.goto(base + "#layout")
        p.click("#d94-blank")
        p.click("#d94-add")
        p.fill("#d94-text", "Мои задачи")
        p.click("#d94-add")
        p.fill("#d94-text", "Показать или скрыть")
        p.fill("#d94-y", "120")
        p.check("#d94-button")
        p.select_option("#d94-action", "toggle")
        p.select_option("#d94-target", "1")
        p.fill("#d94-title", "Тестовый проект")
        p.click("#d94-store")
        p.click("#d94-preview")
        p.click("#d94-frame button")
        expect(p.locator("#d94-frame span")).to_be_hidden()
        p.click("#d94-frame button")
        expect(p.locator("#d94-frame span")).to_be_visible()
        output = b.new_page()
        output.set_content(p.input_value("#d94-code"))
        output.click("button")
        expect(output.locator("span")).to_be_hidden()
        output.close()
        fit("project102")
        p.reload()
        p.click("#d94-open")
        expect(p.locator("#d94-frame")).to_contain_text("Мои задачи")
        print(
            "Layout, preview, interactive HTML, re-open and widths passed", flush=True
        )
        p.goto(base + "#academy")
        headers = {"X-Mango": "1"}
        for lang, answer in answers.items():
            p.select_option("#ac-lang", lang)
            p.locator("#ac-code .cm-content").click()
            p.keyboard.press("Control+a")
            p.keyboard.insert_text(answer)
            p.click("#ac-run")
            expect(p.locator("#ac-results")).to_contain_text(
                "Все тесты пройдены", timeout=44000
            )
            r = p.request.post(
                base + "api/academy/run",
                headers=headers,
                data=dict(
                    lang=lang, source=arrays[lang], cases=[[], [0, 1, 2]], triple=False
                ),
                timeout=45000,
            )
            assert r.ok and r.json()["values"] == ["0", "3"], r.text()[:200]
            print("Median (6) and arrays (2):", lang, flush=True)
        p.goto(base + "#control")
        p.click("#c102-merge")
        expect(p.locator("#c102-sync")).to_contain_text("версия 1")
        path = base + "api/plugins/control/sync"
        snap = p.request.get(path, headers=headers).json()
        assert len(snap["data"]["history"]) == 5 and len(snap["data"]["projects"]) == 1
        assert not any("code" in item for item in snap["data"]["history"])
        assert (
            p.request.post(
                path, headers=headers, data=dict(version=0, data=snap["data"])
            ).status
            == 409
        )
        q = b.new_page()
        q.on("dialog", lambda dlg: dlg.accept())
        q.goto(base + "#control")
        q.click("#c102-merge")
        expect(q.locator("#c102-sync")).to_contain_text("версия 2")
        q.goto(base + "#layout")
        q.click("#d94-open")
        expect(q.locator("#d94-frame button")).to_contain_text("Показать")
        assert q.evaluate("control102.progress().length") == 5
        p.click("#rail-toggle")
        expect(p.locator("#c102-sync")).to_contain_text(
            "Есть другая версия", timeout=8000
        )
        p.click("#c102-merge")
        expect(p.locator("#c102-sync")).to_contain_text("версия 3")
        assert len(p.request.get(path, headers=headers).json()["data"]["projects"]) == 1
        assert not errors, errors[:1]
        print("Sync, conflict and rollback protection passed", flush=True)
        b.close()


if __name__ == "__main__":
    main()
