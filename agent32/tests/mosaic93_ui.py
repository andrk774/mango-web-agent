"""Exercise the public mosaic with the in-process demo and an offline private fixture."""

import tempfile
import os
import time
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from personal93_test import server, base, ROOT, check_color, close_view


def check():
    with (
        tempfile.TemporaryDirectory(dir=ROOT / "work") as tmp,
        server(Path(tmp)),
        sync_playwright() as pw,
    ):
        b = pw.chromium.launch(executable_path="/usr/bin/chromium")
        p = b.new_page(viewport={"width": 1440, "height": 1050})
        p.set_default_timeout(12000)
        errors = []
        p.on(
            "pageerror",
            lambda x: (errors.append(str(x)), print("JS error:", str(x)[:230])),
        )
        p.on("dialog", lambda d: d.accept())
        head = {"X-Mango": "1"}

        def call(path, data=None):
            url = base + "api/" + path
            res = (
                p.request.post(url, headers=head, data=data)
                if data
                else p.request.get(url, headers=head)
            )
            assert res.ok, (path, res.status, res.text()[:160])
            return res.json()

        def click(op):
            p.locator('[data-mx="' + op + '"]:visible').first.click()

        def mx(key):
            return p.locator("#mx-" + key)

        def frames(n):
            try:
                expect(p.locator("#mx-grid img[src]")).to_have_count(n, timeout=36000)
            except Exception:
                print(
                    "Board",
                    mx("note").text_content(),
                    p.locator(".mx-status").all_text_contents(),
                )
                raise

        p.goto(base + "#browser")
        p.click("[data-mx-open]")
        expect(mx("grid").locator("> button")).to_have_count(4)
        for i, view in enumerate(["desktop", "phone", "tablet", "laptop"]):
            mx("group").select_option(["study", "work", "study", "personal"][i])
            mx("layout").select_option(view)
            click("demo")
            frames(i + 1)
        listing = call("mosaic")["items"]
        assert [t["layout"] for t in listing] == [
            "desktop",
            "phone",
            "tablet",
            "laptop",
        ]
        shots = ROOT / "work"
        p.screenshot(path=shots / "mosaic93.png")
        for width in [320, 390, 768, 960, 1300, 1440]:
            p.set_viewport_size(dict(width=width, height=950))
            assert p.evaluate("document.documentElement.scrollWidth<=innerWidth"), width
            if width == 390:
                rail = p.locator("#rail")
                rail.evaluate("el=>Promise.all(el.getAnimations().map(a=>a.finished))")
                assert rail.evaluate("el=>el.getBoundingClientRect().right<=0")
                p.screenshot(path=shots / "mosaic93-mobile.png", full_page=True)
        print("Sidebar, four viewports, thumbnails and mobile sizes passed")
        card = p.locator("#mx-grid article").first

        def act(op):
            card.locator('[data-mx="' + op + '"]').click()

        act("pause")
        expect(card).to_have_class("mx-sleep")
        assert call("mosaic")["items"][0]["paused"]
        act("pause")
        expect(card.locator(".mx-status")).to_have_text("В эфире")
        act("menu")
        mx("size").select_option("phone")
        expect(mx("size")).to_have_count(0)
        for _ in range(50):
            if call("mosaic")["items"][0]["layout"] == "phone":
                break
            p.wait_for_timeout(100)
        assert call("mosaic")["items"][0]["layout"] == "phone"
        click("eco")
        expect(p.locator(".mx-sleep")).to_have_count(3, timeout=12000)
        click("eco")
        expect(p.locator(".mx-sleep")).to_have_count(0)
        print("Pause, resume, mobile resizing and economy mode passed")
        click("ai")
        expect(p.locator(".mx-choices input")).to_have_count(3)
        expect(mx("skill")).to_have_value("compare")
        calls = []

        def fake(route):
            calls.append(route.request.post_data_json)
            route.fulfill(json={"answer": "Два источника"})

        if not os.getenv("MANGO_TEST_MODEL"):
            p.route("**/plugins/ai/ask", fake)
        click("preview")
        expect(mx("context")).to_be_visible()
        assert not calls
        assert (
            "[1]" in mx("context").input_value()
            and "[2]" in mx("context").input_value()
        )
        click("send")
        expect(mx("tools")).to_be_visible(timeout=235000)
        if os.getenv("MANGO_TEST_MODEL"):
            assert mx("answer").text_content().strip()
            print("Model returned", len(mx("answer").text_content()), "characters")
        else:
            assert len(calls) == 1
        click("dismiss")
        act("menu")
        click("watch")
        expect(card.locator("[data-mx=watch]")).to_be_visible()
        p.wait_for_timeout(1750)
        click("ai")
        mx("skill").select_option("command")
        p.locator(".mx-choices input").nth(1).uncheck()
        mx("prompt").fill("Нажми «Показать форматы»")
        click("preview")
        expect(mx("answer")).to_contain_text("Готово")
        click("dismiss")
        expect(card.locator(".mx-status")).to_have_text("Изменения", timeout=10000)
        act("watch")
        click("ai")
        p.locator(".mx-dialog summary").click()
        mx("custom-name").fill("Цены")
        mx("custom-text").fill("Извлеки цены товаров.")
        click("remember")
        expect(mx("skill")).to_have_value("mine0")
        click("preview")
        expect(mx("context")).to_be_visible()
        click("dismiss")
        for name in ["seo", "links", "ocr"]:
            r = call("mosaic/" + listing[1]["id"], {"op": name})
            assert r["text"], name
        third = p.locator("#mx-grid article").nth(2)
        third.locator(".mx-preview").click()
        click("direct")
        screen = call("jobs/" + listing[2]["id"])["screen"]
        control = next(
            c for c in screen["controls"] if c["label"] == "Показать форматы"
        )
        image = third.locator("img")
        p.wait_for_timeout(1500)
        rect = image.bounding_box()
        w, h = screen["viewport"]["width"], screen["viewport"]["height"]
        factor = min(rect["width"] / w, rect["height"] / h)
        with p.expect_response(lambda r: r.url.endswith("/pointer")) as response:
            p.mouse.click(
                rect["x"]
                + rect["width"] / 2
                + (control["x"] + control["w"] / 2 - w / 2) * factor,
                rect["y"]
                + rect["height"] / 2
                + (control["y"] + control["h"] / 2 - h / 2) * factor,
            )
        assert response.value.ok
        assert "Экспорт" in call("mosaic/" + listing[2]["id"], dict(op="read"))["text"]
        click("direct")
        print("Selected tile received the click at the correct coordinates")
        print("Custom skill, OCR, links and headings passed")
        print("AI permissions, action confirmation, comparison and monitoring passed")
        click("spaces")
        mx("save").get_by_role("textbox",name="Название").fill("Мои окна")
        mx("save").locator("button").click()
        expect(mx("note")).to_contain_text("Сохранено")
        act("close")
        frames(3)
        click("spaces")
        p.click("[data-restore]")
        frames(4)
        expect(mx("space")).to_contain_text("Мои окна")
        p.locator(".mx-preview").first.dblclick()
        expect(p.locator("#screen")).to_be_visible()
        p.click("[data-mx-open]")
        frames(4)
        auto=p.evaluate("JSON.parse(localStorage.getItem('mango.mosaic.1')).latest")
        assert auto and all(r['container'] and r['container']!='personal' and '?' not in r['url'] and '#' not in r['url'] for r in auto['pages'])
        print("Auto snapshot, layout restore, double click and return passed")
        click("settings")
        mx("edit").select_option("work")
        mx("host").fill("demo.mango.example")
        mx("groupform").locator("button.primary").click()
        mx("url").fill("https://demo.mango.example/")
        expect(mx("group")).to_have_value("work")
        click("tg")
        mx("profile").select_option("work")
        mx("go-tg").click()
        check_color(p, False)
        p.locator("#pt-frame").click()
        check_color(p, True)
        close_view(p)
        click("tg")
        mx("profile").select_option("personal")
        mx("go-tg").click()
        check_color(p, False)
        close_view(p)
        click("tg")
        mx("profile").select_option("work")
        mx("go-tg").click()
        check_color(p, True)
        close_view(p)
        assert len(call("mosaic")["items"]) == 4
        print("Domain rule, named private windows, isolation and persistence passed")
        if os.getenv("MANGO_TEST_25"):
            p.click("[data-mx=spaces]")
            p.click("[data-all]")
            p.click('[data-grid="5"]')
            for add in [10, 11]:
                ids = [
                    call(
                        "jobs",
                        dict(
                            mode="browser",
                            urls=["https://demo.mango.example/"],
                            container="work",
                        ),
                    )["id"]
                    for _ in range(add)
                ]
                for _ in range(80):
                    if all(
                        t["state"] == "live"
                        for t in call("state")["jobs"]
                        if t["id"] in ids
                    ):
                        break
                    time.sleep(0.35)
            click("refresh")
            frames(25)
            assert len(call("mosaic")["items"]) == 25
            p.screenshot(path=shots / "mosaic93-25.png", full_page=True)
            print("All 25 actual Chromium tabs rendered")
        assert not errors, errors
        b.close()


if __name__ == "__main__":
    check()
