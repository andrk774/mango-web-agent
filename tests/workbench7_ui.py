"""Only for the isolated test instance at 3051."""

import json
from datetime import datetime, timezone, timedelta
from playwright.sync_api import sync_playwright

base = "http://127.0.0.1:3051/agent/"
with sync_playwright() as pw:
    browser = pw.chromium.launch(headless=True, executable_path="/usr/bin/chromium")
    page = browser.new_page(viewport={"width": 1360, "height": 990}, accept_downloads=True)
    page.set_default_timeout(10500)
    errors = []
    dialogs = []
    page.on("pageerror", lambda e: errors.append(str(e)))

    def dialog(d):
        dialogs.append(d.message)
        if "Заменить введённый" in d.message:
            d.dismiss()
        else:
            d.accept()

    page.on("dialog", dialog)

    def open_view(name, sel):
        page.goto("about:blank")
        page.goto(base + "#" + name)
        page.wait_for_selector(sel)

    def fit():
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")

    def export(sel):
        with page.expect_download() as evt:
            page.click(sel)
        return json.loads(evt.value.path().read_text())

    def upload(sel, name, data):
        page.set_input_files(sel, dict(name=name, mimeType="text/plain", buffer=data.encode()))

    try:
        open_view("plugins/developer", "#src7")
        page.fill("#src7", "def add(a, b):\n    return a + ")
        page.wait_for_selector("#accept7", timeout=100000)
        assert page.inner_text("#diff7 .new7").strip() == "b", page.inner_text("#diff7")
        assert page.is_visible("#ghost7")
        page.locator("#code7").screenshot(path="work/code-desktop.png")
        page.keyboard.press("Tab")
        assert page.input_value("#src7").endswith("a + b")
        page.click("#undo7")
        assert page.input_value("#src7").endswith("a + ")
        page.uncheck("#auto7")
        print("Real local AI, automatic completion, Tab, undo OK")

        def late(r):
            page.fill("#src7", "new code")
            try:
                r.fulfill(json={"model": "fake", "suggestion": "stale"})
            except Exception:
                pass

        endpoint = "**/plugins/developer/complete"
        page.route(endpoint, late, times=1)
        page.click("#line7")
        from playwright.sync_api import expect

        expect(page.locator("#src7")).to_have_value("new code")
        page.wait_for_timeout(200)
        assert not page.is_visible("#accept7")
        items = [dict(name="one.py", text="x = 1"), dict(name="two.py", text="y = 2")]
        upload("#files7", "project.mango", json.dumps(dict(version=1, files=items)))
        page.wait_for_selector("#tabs7 button:nth-child(2)")

        def edit(r):
            body = r.request.post_data_json
            assert body["task"] == "edit" and ".py" in body["related"]
            r.fulfill(json={"model": "test", "suggestion": body["selected"] + " + 1"})

        page.route(endpoint, edit)
        page.fill("#prompt7", "Добавить единицу")
        page.select_option("#scope7", "all")
        page.click("#edit7")
        page.wait_for_selector("#accept7")
        page.locator("#diff7 input").last.uncheck()
        page.click("#accept7")
        assert page.input_value("#src7") == "x = 1 + 1"
        page.click("#tabs7 button:nth-child(2)")
        assert page.input_value("#src7") == "y = 2"
        assert export("#project7")["files"][0]["text"] == "x = 1 + 1"
        page.unroute(endpoint, edit)
        print("Stale cancellation, scoped multi-file patch, export OK")
        page.set_viewport_size({"width": 390, "height": 880})
        open_view("plugins/developer", "#src7")
        page.click("#line7")
        page.wait_for_selector("#ghost7", timeout=90000)
        assert page.evaluate(
            "getComputedStyle(document.querySelector('#src7')).fontSize===getComputedStyle(document.querySelector('#ghost7')).fontSize"
        )
        assert page.locator("#proposal7").bounding_box()["height"] < 33
        page.locator("#code7").screenshot(path="work/code-phone.png")
        fit()
        open_view("plugins/pages", "#p6text")
        page.fill("#p6text", "Saved")
        page.click("[data-p6=save]")
        page.wait_for_selector("#p6status:has-text('v1')")

        def delayed(route):
            resp = route.fetch()
            page.fill("#p6text", "New during load")
            route.fulfill(response=resp)

        page.route("**/api/plugins/pages/drafts/*", delayed, times=1)
        page.click("[data-p6=load]")
        page.wait_for_selector("#toast:has-text('во время загрузки')")
        assert page.input_value("#p6text") == "New during load"
        open_view("plugins/templates", "#p6template")
        page.fill("#p6template", "Custom {{topic}}")
        page.click("#plugins6 [data-p6=home]")
        page.wait_for_selector("#p6grid")
        assert any("несохранённые" in msg for msg in dialogs)
        page.click("[data-plugin=templates] [data-p6=open]")
        page.click(".recovery7 button")
        assert page.input_value("#p6template") == "Custom {{topic}}"
        print("Late Pages load, template confirmation and restore OK")
        open_view("plugins/diagnostics", "#d-system")
        page.click("[data-dtab=qa]")
        page.click("#d-qaSample")
        upload("#d-junit", "own.xml", '<testsuite><testcase name="ok"/></testsuite>')
        page.wait_for_selector("#d-origin:has-text('Ваши файлы')")
        qa = export("#d-qaSave")
        assert not qa["demo"] and "coverage" not in qa and qa["tests"]["passed"] == 1
        page.click("[data-dtab=python]")
        page.fill("#d-src", "def x(): pass")
        page.click("#d-sample")
        assert page.input_value("#d-src") == "def x(): pass"
        print("QA isolation and source confirmation OK")
        open_view("plugins/recent", "#r-topic")
        now = datetime.now(timezone.utc)
        calls = []

        def search(r):
            d = r.request.post_data_json
            calls.append(d)
            r.fulfill(
                json=dict(
                    topic=d["topic"],
                    start=(now - timedelta(days=30)).isoformat(),
                    end=now.isoformat(),
                    total=0,
                    sections=[
                        dict(
                            key=k,
                            name=k,
                            items=[],
                            error="HTTP 403" if k == "reddit" and len(calls) == 1 else "",
                        )
                        for k in d["sources"]
                    ],
                )
            )

        page.route("**/plugins/recent/search", search)
        page.fill("#r-topic", "first")
        page.click("#r-go")
        page.wait_for_selector("#r-retry")
        page.click("#r-retry")
        page.wait_for_selector("#r-retry", state="hidden")
        assert calls[1]["sources"] == ["reddit"] and "until" in calls[1]
        page.fill("#r-title", "Only first")
        page.fill("#r-text", "first transcript")
        page.fill("#r-date", now.date().isoformat())
        page.click("#r-add")
        page.fill("#r-topic", "second")
        page.click("#r-go")
        page.wait_for_selector("#r-head:has-text('second')")
        assert "first transcript" not in json.dumps(export("#r-json"))
        page.click("#r-transfer")
        assert "first transcript" in json.dumps(export("#r-json"))
        print("Only failed sources, topic isolation and optional transfer OK")
        open_view("plugins/unity", "#u-source")
        page.click("#u-compare > summary")
        for i, filename in enumerate(["before", "after"]):
            upload(
                f"#u-versions .column:nth-child({i + 1}) input",
                filename + ".json",
                json.dumps(
                    dict(
                        assets=[dict(path=filename + ".png", size=100 + i, guid="b" * 32, sha256=str(i) * 64)]
                    )
                ),
            )
        page.locator("#u-versions button").first.click()
        page.wait_for_selector("#u-versions td:has-text('Перенос')")
        fit()
        open_view("creator", "#periods7")
        for f in page.locator("#periods7 input[type=file]").all():
            f.set_input_files("public/video-example.csv")
        for i, f in enumerate(page.locator("#periods7 input[type=date]").all()):
            f.fill("2026-04-" + ["01", "07", "08", "14"][i])
        page.locator("#periods7 button").first.click()
        page.wait_for_selector("#periods7 table")
        fit()
        open_view("dataset", "[data-op=newset]")
        if not page.is_visible("#newset3"):
            page.click("[data-op=newset]")
        page.click("[data-op=datasetdemo]")
        page.click("#newset3 button.primary")
        page.wait_for_selector(".tablewrap")
        open_view("dataset", "[data-op=refill]")
        page.locator("[data-op=refill]").first.click()
        page.fill(".refill3 [name=target_rows]", "2")
        page.check(".refill3 [name=reset]")
        page.click(".refill3 button.primary")
        page.wait_for_selector("text=Предложена замена")
        open_view("dataset", "[data-op=accept]")
        page.locator("[data-op=accept]").first.click()
        page.wait_for_selector("[data-op=rollback]:has-text('3 строк')")
        page.locator("[data-op=rollback]").first.click()
        page.wait_for_selector("[data-op=rollback]:has-text('2 строк')")
        print("Dataset preview, approval and rollback OK")
        open_view("settings", "#health7 table")
        fit()
        print("Mobile, Unity moves, periods, health OK")
        assert not errors, errors
    finally:
        print("Console errors", errors)
        page.screenshot(path="work/check7.png")
        browser.close()
