"""Test the reading workflow on two screen sizes with a disposable shelf."""

import os
import tempfile
from playwright.sync_api import sync_playwright, expect
from daily94_ui import server, base


def test():
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw, server(tmp):
        b = pw.chromium.launch(executable_path="/usr/bin/chromium")
        p = b.new_page(viewport=dict(width=1420, height=980))
        p.set_default_timeout(12000)
        errors = []
        p.on("pageerror", lambda err: errors.append(str(err)))
        p.on("dialog", lambda d: d.accept())
        p.goto(base + "#shelf")
        cards = p.locator("[data-card]")

        def fit(shots=False):
            for w in (320, 390, 800, 1024, 1420):
                p.set_viewport_size(dict(width=w, height=980))
                p.wait_for_timeout(160)
                assert p.evaluate("document.documentElement.scrollWidth<=innerWidth"), w
                if shots and w in (390, 1420):
                    p.screenshot(path=f"work/shelf96-{w}.png")

        p.click("#s95-batch")
        p.fill("#s95-lines", "Raspberry Pi\nOrange Pi\nRaspberry Pi\nhttp://localhost/")
        p.fill("#s95-common", "Компьютеры, Проекты")
        p.click("#s95-submit")
        expect(cards).to_have_count(2)
        expect(p.locator("#s95-batchReport")).to_contain_text("Ошибки · 1")
        expect(p.locator("#s95-lines")).to_have_value("http://localhost/")
        fit()
        p.click("#s95-topic")
        p.uncheck("#s95-online")
        p.fill("#s95-title", "Домашняя библиотека")
        p.click("#s95-submit")
        p.fill("#s95-tags", "Книги")
        p.fill("#s95-note", "Подобрать книги по истории архитектуры и городов.")
        p.click("#s95-save")
        expect(p.locator("#s95-saved")).to_have_text("Сохранено")
        p.click("#s95-back")
        expect(cards).to_have_count(3)
        notes = {
            "Orange Pi": "Orange Pi в мастерской измеряет температуру и сохраняет показания датчиков.",
            "Raspberry Pi": "Raspberry Pi работает как домашний сервер и хранит фотографии с телефона.",
        }
        for name, state in [("Orange Pi", "read"), ("Raspberry Pi", "later")]:
            cards.filter(has_text=name).click()
            p.fill("#s95-note", notes[name])
            p.click("#s95-save")
            expect(p.locator("#s95-saved")).to_have_text("Сохранено")
            p.select_option("#s95-reading", state)
            expect(p.locator("#s95-reading")).to_be_enabled()
            p.click("#s95-back")
        p.reload()
        expect(cards).to_have_count(3)
        fit(True)
        p.click("#s95-view-later")
        expect(cards).to_have_count(1)
        expect(cards).to_contain_text("Raspberry Pi")
        p.click("#s95-view-all")
        p.set_viewport_size(dict(width=390, height=870))
        p.click("#s95-filters")
        p.select_option("#s95-tag", "Компьютеры")
        p.select_option("#s95-sort", "title")
        expect(cards).to_have_count(2)
        expect(cards.first).to_contain_text("Orange Pi")
        with p.expect_download() as d:
            p.click("#s95-book")
        content = d.value.path().read_text()
        assert "Библиотека" not in content and content.count("<article id=") == 2
        offline = b.new_page(viewport=dict(width=320, height=720))
        offline.set_content(content)
        assert offline.locator("article").count() == 2
        assert offline.evaluate("document.documentElement.scrollWidth<=innerWidth")
        offline.close()
        p.click("#s95-reset")
        expect(cards).to_have_count(3)
        cards.filter(has_text="Orange Pi").click()
        p.click("#s95-remove")
        expect(cards).to_have_count(2)
        p.click("#s95-view-trash")
        expect(cards).to_have_count(1)
        expect(p.locator("#s95-book")).to_be_disabled()
        cards.first.click()
        p.click("#s95-restore")
        expect(cards).to_have_count(3)
        expect(cards.filter(has_text="Orange Pi")).to_contain_text("Прочитано")
        p.goto(base + "#today")
        question = "Как используются Raspberry Pi и Orange Pi?"
        p.fill("#d94-task", question)
        p.click("#d94-shelfAsk")
        expect(p.locator("#s95-question")).to_have_value(question)
        if not os.getenv("MANGO_TEST_MODEL"):
            p.route(
                "**/api/daily/ask",
                lambda r: r.fulfill(json={"answer": "Сопоставление [1] и [2]"}),
            )
        p.click("#s95-askSubmit")
        expect(p.locator("[data-ref]")).to_have_count(2)
        fit()
        p.wait_for_selector("#s95-copy96", timeout=217000)
        print(
            "Local test" if os.getenv("MANGO_TEST_MODEL") else "Fixture",
            p.inner_text("#s95-answer96")[:190],
            flush=True,
        )
        p.locator("#s95-refs button").first.click()
        p.wait_for_selector("#s95-name")
        assert p.input_value("#s95-name") in notes
        p.click("#s95-back")
        p.fill("#s95-question", "северное сияние")
        p.click("#s95-askSubmit")
        expect(p.locator("#s95-answer96")).to_contain_text("Подходящих карточек нет")
        assert not errors, errors
        b.close()
        print("OK 9.6 UI, batch, reading, offline, recovery and shelf assistant")


if __name__ == "__main__":
    test()
