"""Exercise the local UI and an intercepted, entirely offline editor fixture."""

from pathlib import Path
import tempfile
import sys
from playwright.sync_api import sync_playwright, expect

sys.path.insert(0, str(Path(__file__).resolve().parent))
from daily94_ui import server, base, ROOT


def check_editor(b):
    p = b.new_page(service_workers="block")
    html = """<h1>Example</h1><textarea id="code" name="solution"></textarea>
    <button onclick="window.count+=1">Отправить решение</button><script>window.count=0</script>"""
    p.route(
        "**/*", lambda r: r.fulfill(content_type="text/html; charset=utf-8", body=html)
    )

    def run(op, stamp=None):
        return p.evaluate("args=>mangoEditor(...args)", [op, "print(17)", stamp])

    p.goto("https://hh.ru/example-fixture")
    p.add_script_tag(path=str(ROOT / "practice10/editor.js"))
    assert run("fill")["type"]
    assert p.input_value("textarea") == "print(17)"
    checked = run("verify")
    assert "stamp" in checked, checked
    stamp = checked["stamp"]
    assert "error" in run("submit", "wrong")
    p.fill("textarea", "different")
    assert "error" in run("submit", stamp)
    run("fill")
    p.evaluate("document.querySelector('h1').innerText='changed'")
    assert "error" in run("submit", stamp)
    p.evaluate("document.querySelector('h1').innerText='Example'")
    assert p.evaluate("count") == 0
    assert run("submit", stamp)["clicked"] and p.evaluate("count") == 1
    # Popup UI and in-memory Chrome API stand-in. The editor fixture never leaves this process.
    p.set_default_timeout(4500)
    p.on("dialog", lambda d: d.accept())
    p.evaluate("document.body.appendChild(document.createElement('iframe'))")
    popup = p.frames[1]
    popup.set_content((ROOT / "practice10/popup.html").read_text().split("<script")[0])

    popup.evaluate("""() => {
      window.chrome.tabs={query:async()=>[{id:1,url:'https://hh.ru/example-fixture'}]};
      window.chrome.storage={session:{get:async()=>({solution:'print(42)'}),remove:async()=>{}}};
      window.chrome.scripting={executeScript:async({args})=>[{result:parent.mangoEditor(...args),documentId:'one'}]};
    }""")
    popup.add_script_tag(path=str(ROOT / "practice10/editor.js"))
    popup.add_script_tag(path=str(ROOT / "practice10/popup.js"))
    popup.click("#fill")
    expect(popup.locator("#review")).to_be_visible()
    expect(popup.locator("#send")).to_be_disabled()
    assert p.evaluate("count") == 1
    popup.check("#accept")
    popup.click("#send")
    expect(popup.locator("#note")).to_contain_text("Нажата кнопка")
    assert p.evaluate("count") == 2 and p.input_value("textarea") == "print(42)"
    expect(popup.locator("#send")).to_be_hidden()
    p.evaluate("document.querySelector('iframe').remove()")
    p.evaluate(
        "document.body.appendChild(document.querySelector('button').cloneNode(true))"
    )
    assert "error" in run("submit", stamp)
    p.goto("https://example.org/")
    p.add_script_tag(path=str(ROOT / "practice10/editor.js"))
    assert "error" in run("fill")
    p.close()
    print("Offline editor fixture, destination, changes and ambiguity OK", flush=True)


def test():
    with sync_playwright() as pw, tempfile.TemporaryDirectory() as tmp:
        b = pw.chromium.launch(executable_path="/usr/bin/chromium")
        check_editor(b)
        with server(tmp):
            p = b.new_page(
                service_workers="block", viewport=dict(width=1420, height=1000)
            )
            p.set_default_timeout(6500)
            errors = []
            p.on(
                "pageerror",
                lambda e: (print("PAGE", str(e)[:200], flush=True), errors.append(e)),
            )
            p.on("dialog", lambda d: d.accept())
            p.route(
                "**/*",
                lambda r: r.continue_()
                if r.request.url.startswith(base)
                else r.abort(),
            )
            p.goto(base + "#brain")

            def hit(k, id=""):
                p.locator(
                    f'[data-b="{k}"]' + (f'[data-item="{id}"]' if id else "")
                ).first.click()

            def fit():
                assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+1")

            expect(p.locator("#b10-q")).to_be_visible()
            for w in (1420, 390, 320, 800):
                p.set_viewport_size(dict(width=w, height=960))
                fit()
                if w in (1420, 390):
                    p.screenshot(
                        path=str(ROOT / f"work/brain10-{w}.png"),
                        full_page=True,
                        animations="disabled",
                    )
            hit("practice")
            expect(p.locator("#b10-format")).to_have_value("python")
            expect(p.locator('#b10-code [data-b="academy"]')).to_be_visible()
            expect(p.locator('#b10-code')).to_contain_text("официальных тестах")
            p.fill("#b10-q", "Тест задания")
            hit("tab", "skills")
            hit("install", "brief")
            hit("use", "brain10-brief")
            expect(p.locator("#b10-q")).to_have_value("Тест задания")
            expect(p.locator("#b10-skill")).to_have_value("brain10-brief")
            hit("tab", "notes")
            p.locator("#b10-entry summary").click()
            p.fill("#b10-name", "Планы")
            p.fill("#b10-entrytext", "Купить хлеб")
            hit("write")
            expect(p.get_by_text("Планы", exact=True)).to_be_visible()
            hit("tab", "access")
            p.locator('[data-scope="notes"]').check()
            expect(p.get_by_text("Доступ включён · Поиск в заметках")).to_be_visible()
            hit("tab", "modules")
            p.fill("#b10-filter", "Office")
            assert p.locator("#b10-list [data-b=module]").count() >= 1
            hit("tab", "chat")
            hit("when")
            p.locator("#b10-due").fill(
                p.evaluate(
                    "new Date(Date.now()+7200000-new Date().getTimezoneOffset()*60000).toISOString().slice(0,16)"
                )
            )
            p.click("#b10-send")
            expect(p.locator('[data-b="stop"]')).to_be_visible()
            hit("stop")
            expect(p.locator("#b10-thread")).to_contain_text("Остановлено")
            hit("tab", "jobs")
            expect(p.locator("#b10-queue")).to_contain_text("Тест задания")
            p.reload()
            expect(p.locator("#b10-skill option[value=brain10-brief]")).to_have_count(1)
            p.fill("#b10-q", "Открой таблицы")
            expect(p.locator("#b10-suggest button").first).to_be_visible()
            p.goto(base + "#mosaic")
            p.locator('[data-mx="ai"]:visible').first.click()
            expect(
                p.locator('#mx-skill option[value="server-brain10-brief"]')
            ).to_have_count(1)
            assert not errors
            print(
                "AI centre screens, persistence, access, downloads, scheduling and mosaic OK"
            )
        b.close()


if __name__ == "__main__":
    test()
