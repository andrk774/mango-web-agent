"""Mango Academy. Local test store, real WASI runtimes, deterministic AI fixture."""

import os
import re
import tempfile
from playwright.sync_api import sync_playwright, expect
from daily94_ui import base, server, ROOT

MEDIAN = "def solve(a, b, c):\n    return sorted([a, b, c])[1]"
JS = "function solve(a, b, c) {\n  return [a,b,c].sort((x,y) => x-y)[1];\n}"


def check():
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path="/usr/bin/chromium")
        p = browser.new_page(
            viewport=dict(width=1420, height=940), color_scheme="light"
        )
        p.set_default_timeout(13000)
        errors = []
        p.on("pageerror", lambda e: errors.append(str(e)))
        p.on(
            "console",
            lambda msg: errors.append(msg.text[:250]) if msg.type == "error" else None,
        )
        p.on("dialog", lambda d: d.accept())

        def click(key):
            p.click("#ac-" + key)

        def fit():
            assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+1"), (
                p.viewport_size
            )

        def code(text):
            p.locator("#ac-code .cm-content").click()
            p.keyboard.press("Control+a")
            p.keyboard.insert_text(text)

        def run(text, expected="Все тесты пройдены"):
            code(text)
            click("run")
            expect(p.locator("#ac-results")).to_contain_text(expected, timeout=13000)

        p.goto(base + "#academy")
        expect(p.locator("#ac-code .cm-editor")).to_be_visible()
        assert (
            "wasm-unsafe-eval"
            not in p.request.get(base).headers["content-security-policy"]
        )
        worker_headers = p.request.get(base + "academy-worker.js").headers[
            "content-security-policy"
        ]
        assert (
            "wasm-unsafe-eval" in worker_headers
            and "connect-src 'none'" in worker_headers
        )
        run(MEDIAN)
        expect(p.locator(".ac-dots .yes")).to_have_count(6)
        for w in (1420, 390, 320, 730, 731, 875, 876, 1024, 1230):
            p.set_viewport_size(dict(width=w, height=940))
            fit()
            if w in (1420, 390):
                p.screenshot(
                    path=ROOT / f"work/academy-{w}.png",
                    full_page=True,
                    animations="disabled",
                )
        p.set_viewport_size(dict(width=1420, height=940))
        p.click("#rail-toggle")
        p.click("#quick-theme")
        expect(p.locator("body")).to_have_class(re.compile("dark"))
        p.reload()
        expect(p.locator("#ac-code .cm-content")).to_contain_text("sorted")
        expect(p.locator("body")).to_have_class(re.compile("compact101"))
        expect(p.locator("body")).to_have_class(re.compile("dark"))
        expect(p.locator("#ac-results")).to_contain_text("Все тесты")
        p.screenshot(path=ROOT / "work/academy-dark.png", animations="disabled")
        p.click("#quick-theme")
        p.click("#rail-toggle")
        with p.expect_download() as dl:
            click("export")
        assert dl.value.path().read_text() == MEDIAN
        run("def solve(a,b,c):\n    return 0", "Тест 1")
        run("def bad code", "SyntaxError")
        run("print('A'*17000)", "Слишком много")
        run("while True: pass", "Превышено время")
        code(MEDIAN)
        click("run")
        expect(p.locator("#ac-halt")).to_be_visible()
        click("halt")
        expect(p.locator("#ac-results")).to_contain_text("остановлена")
        p.select_option("#ac-lang", "js")
        run(JS)
        run(
            "function solve(){return typeof document+' '+typeof fetch;}",
            "undefined undefined",
        )
        # Cross-check the generated cases against independently written solutions.
        for topic, body in {
            "threshold": "return a.filter(x=>x>=K).length",
            "streak": 'return Math.max(...a.map(x=>x>=K?1:0).join("").split("0").map(x=>x.length))',
            "window": "return a.length<K?0:Math.max(...a.slice(K-1).map((_,i)=>a.slice(i,i+K).reduce((s,x)=>s+x,0)))",
            "pairs": "let count=0, m=new Map();for(const x of a){count+=m.get(K-x)||0;m.set(x,(m.get(x)||0)+1)}return count",
            "balance": "let best=-Infinity, n=0;for(const x of a){n=Math.max(x,n+x);best=Math.max(n,best)}return a.length?best:0",
        }.items():
            p.select_option("#ac-topic", topic)
            k = re.search(r"\d+", p.inner_text(".ac-question p"))
            run(
                "function solve(a){const K="
                + (k.group(0) if k else "0")
                + ";"
                + body
                + "}"
            )
        p.select_option("#ac-lang", "sql")
        limit = re.search(r"от (\d+)", p.inner_text(".ac-question p")).group(1)
        run(f"SELECT id FROM orders WHERE amount >= {limit} ORDER BY id;")
        p.select_option("#ac-topic", "groups")
        run("SELECT shop, SUM(amount) FROM orders GROUP BY shop ORDER BY shop;")
        p.select_option("#ac-topic", "top")
        run(
            "SELECT id, amount FROM orders a WHERE amount=(SELECT max(amount) FROM orders WHERE shop=a.shop) ORDER BY id;"
        )
        p.select_option("#ac-lang", "py")
        assert "sorted" in p.inner_text(".cm-content")
        click("new")
        # Completion must not write the editor or score a test before the user accepts.
        payloads = []
        answer = {"state": "done", "answer": "def solve(a,b,c): return 0"}

        def request(route):
            payloads.append(route.request.post_data_json)
            route.fulfill(json={"state": "waiting", "id": "demo"})

        p.route("**/api/brain/jobs", request)
        p.route("**/api/brain/jobs/demo", lambda r: r.fulfill(json=answer))
        click("complete")
        expect(p.locator("#ac-verdict")).to_contain_text("не прошло", timeout=12000)
        expect(p.locator("#ac-apply")).to_be_hidden()
        assert "pass" in p.inner_text(".cm-content")
        answer["answer"] = MEDIAN
        click("complete")
        expect(p.locator("#ac-apply")).to_be_visible(timeout=13000)
        assert "pass" in p.inner_text(".cm-content")
        click("apply")
        expect(p.locator(".cm-content")).to_contain_text("sorted")
        answer["answer"] = "Проверка объяснения <input>"
        click("explain")
        expect(p.locator("#ac-feedback")).to_contain_text("Проверка объяснения <input>")
        assert p.locator("#ac-feedback input").count() == 0
        click("exam")
        click("start")
        expect(p.locator("#ac-clock")).to_be_visible()
        assert not p.locator("#ac-complete,#ac-explain,.ac-question summary").count()
        code("def solve(*args): return 777")
        p.keyboard.press("Control+Space")
        click("task1")
        p.reload()
        expect(p.locator("#ac-task1")).to_have_class("primary")
        click("task0")
        expect(p.locator(".cm-content")).to_contain_text("777")
        assert len(payloads) == 3
        p.evaluate(
            """()=>{const k='mango.academy.v1',s=JSON.parse(localStorage.getItem(k));s.exam.end=Date.now()-1;localStorage.setItem(k,JSON.stringify(s))}"""
        )
        p.reload()
        expect(p.locator("#ac-body")).to_contain_text("Время вышло")
        p.locator("#ac-body summary").first.click()
        click("review0")
        expect(p.locator(".cm-content")).to_contain_text("777")
        click("exam")
        click("start")
        click("finish")
        expect(p.locator("#ac-body")).to_contain_text("Экзамен завершён")
        p.goto(base + "#integrations/github")
        expect(p.locator("#cn-modal")).to_be_visible()
        field = p.locator("#cn-token")
        if not field.is_visible():
            p.locator("#cn-modal details").filter(has=field).locator(
                "summary"
            ).first.click()
        field.fill("demo-value")
        p.click('[aria-controls="cn-token"]')
        expect(field).to_have_attribute("type", "text")
        p.keyboard.press("Tab")
        expect(field).to_have_attribute("type", "password")
        assert "demo-value" not in p.evaluate("JSON.stringify(localStorage)")
        p.keyboard.press("Escape")
        p.route(
            "**/api/download-fixture",
            lambda r: r.fulfill(body=b"test-data", content_type="text/plain"),
        )
        with p.expect_download() as dl:
            p.evaluate("download('download-fixture','demo.txt')")
        assert dl.value.path().read_bytes() == b"test-data"
        expect(p.locator("#downloads101")).to_contain_text("Передано браузеру")
        p.click("#nav [data-id=today]")
        p.click("#d94-academy")
        expect(p.locator("#ac-lang")).to_be_visible()
        assert not errors, errors
        browser.close()
        print("Academy browser and shell checks passed")


if __name__ == "__main__":
    if os.environ.get("MANGO_TEST_FIXTURE") == "1":
        check()
    else:
        with tempfile.TemporaryDirectory() as tmp, server(tmp):
            check()
