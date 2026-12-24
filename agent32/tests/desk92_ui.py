"""Mobile Java desk, actual tools when installed, offline topic index."""

import os, json, zipfile
from playwright.sync_api import sync_playwright, expect

base = os.getenv("MANGO_DESK_TEST_URL", "http://127.0.0.1:3051/agent/")


def fits(p):
    assert p.evaluate("document.documentElement.scrollWidth<=innerWidth"), p.evaluate(
        "document.documentElement.scrollWidth"
    )


def test(browser):
    p = browser.new_page(viewport=dict(width=360, height=820), accept_downloads=True)
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.on("dialog", lambda d: d.accept())
    p.goto(base + "#plugins/javadesk")
    p.set_default_timeout(15000)
    expect(p.locator("#src92")).to_be_visible()
    fits(p)
    state = p.request.get(base + "api/plugins/javadesk/status", headers={"X-Mango": "1"}).json()
    print(state, flush=True)

    def op(name, expected):
        p.click(f'[data-op="{name}"]')
        expect(p.locator(f'[data-op="{name}"]')).to_be_enabled(timeout=70000)
        expect(p.locator("#result92")).to_contain_text(expected, timeout=70000)

    if state["javac"]:
        op("check", "Проверка пройдена")
        p.fill("#src92", "class Main { broken }")
        op("check", "Ошибка компиляции")
    if state["nvim"] and state["jdtls"]:
        p.fill("#src92", 'class Main {void hi(){String s="ok";s.sub;}}')
        p.locator("#src92").evaluate("t=>t.setSelectionRange(41,41)")
        op("complete", "Выберите вариант")
        p.locator("#choices92 button").filter(has_text="substring").first.click()
        assert "s.substring()" in p.input_value("#src92"), p.input_value("#src92")
        p.keyboard.type("0")
        op("check", "Проверка пройдена")
        op("format", "jdtls")
        assert "\\n" in repr(p.input_value("#src92"))
        op("indent", "Neovim")
        p.click("#close92")
        expect(p.locator("#close92")).to_be_enabled(timeout=15000)
        expect(p.locator("#result92")).to_contain_text("Сеанс закрыт")
        fits(p)
    p.click('[data-panel="jadx92"]')
    if state["jadx"]:
        p.click("#compare92")
        expect(p.locator("#after92")).to_contain_text("MainActivity", timeout=45000)
        expect(p.locator("#before92")).to_contain_text("MainActivity")
        fits(p)
    p.click('[data-panel="linux92"]')
    p.select_option('[name="position"]', "bottom")
    p.select_option('[name="theme"]', "nord")
    p.uncheck('[name="cpu"]')
    with p.expect_download() as f:
        p.click("#form92 button")
    with zipfile.ZipFile(f.value.path()) as z:
        bar = json.loads(z.read("Mango-Java/waybar/config.jsonc"))
        assert bar["position"] == "bottom" and bar["modules-right"] == ["memory", "clock"]
        assert b'"nord"' in z.read("Mango-Java/init.lua")
    fits(p)
    p.set_viewport_size(dict(width=1370, height=920))
    fits(p)
    print("Java desk UI OK", flush=True)
    if not os.getenv("MANGO_SKIP_ARTICLE"):
        p.goto(base + "movtobase92.html")
        expect(p.locator("#entries92 li")).to_have_count(175)
        p.fill("#search92", "AssetRipper")
        expect(p.locator("#entries92 li:visible")).to_have_count(2)
        p.set_viewport_size(dict(width=360, height=820))
        fits(p)
        p.click("#reset92")
        expect(p.locator("#entries92 li:visible")).to_have_count(175)
        print("Topic index OK", flush=True)
    assert not errors, errors
    p.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        b = pw.chromium.launch(
            headless=True, executable_path=os.environ.get("CHROME_PATH", "/usr/bin/chromium")
        )
        test(b)
        b.close()
