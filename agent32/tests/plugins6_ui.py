"""Playwright e2e. Only run against the isolated test preview on port 3051."""

import email
import os
import sys
import zipfile
from email.policy import default
from pathlib import Path

from docx import Document
from openpyxl import load_workbook
from playwright.sync_api import sync_playwright
from pypdf import PdfReader

out = Path("work")
out.mkdir(exist_ok=True)
with sync_playwright() as pw:
    browser = pw.chromium.launch(
        headless=True, executable_path=os.getenv("CHROME_PATH", "/usr/bin/chromium")
    )
    p = browser.new_page(viewport={"width": 1400, "height": 960})
    p.set_default_timeout(10500)
    errors = []
    requests = []

    def logerror(msg):
        errors.append(str(msg)[:220])
        print("JS:", errors[-1])

    p.on("pageerror", logerror)
    p.on("console", lambda x: logerror(x.text) if x.type == "error" else None)
    p.on("request", lambda r: requests.append(r.url))
    p.on("dialog", lambda d: d.accept())

    def open_view(k="", selector="#p6tool > *"):
        p.goto("about:blank")
        p.goto("http://127.0.0.1:3051/agent/#plugins" + ("/" + k if k else ""))
        p.wait_for_selector(selector if k else "#p6grid article")
        p.wait_for_timeout(130)

    def click(act, key=None):
        p.locator(
            '[data-p6="' + act + '"]' + ("" if key is None else '[data-key="' + key + '"]')
        ).first.click()

    def wait(js):
        for _ in range(150):
            if p.evaluate(js):
                return
            p.wait_for_timeout(100)
        raise AssertionError(js)

    def fit(k):
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth"), (
            k,
            p.evaluate("[innerWidth,document.documentElement.scrollWidth]"),
        )

    def save(act, filename, key=None):
        with p.expect_download() as event:
            click(act, key)
        dest = out / filename
        event.value.save_as(dest)
        return dest

    try:
        open_view()
        fit("catalog")
        if p.locator("[data-plugin=user-brief]").count():
            click("uninstall", "user-brief")
            p.wait_for_selector("[data-plugin=user-brief]", state="detached")
        catalog = p.request.get("http://127.0.0.1:3051/agent/api/plugins", headers={"X-Mango":"1"}).json()
        ids = {item["id"] for item in catalog["items"]}
        assert len(ids) == 36
        assert set(p.locator("#p6grid article").evaluate_all("cards=>cards.map(c=>c.dataset.plugin)")) == ids
        p.screenshot(path=out / "plugins6.png")
        p.fill("#p6q", "презентац")
        assert p.locator("#p6grid article").count() == 1
        p.fill("#p6q", "")
        click("pin", "pages")
        p.wait_for_selector("[data-plugin=pages] .p6pin[aria-pressed=true]")
        click("tab", "Избранное")
        assert p.locator("#p6grid article").count() == 1
        click("pin", "pages")
        p.wait_for_selector("#p6grid .panel")
        click("reset")
        click("toggle", "office")
        p.wait_for_selector("[data-plugin=office] .p6switch[aria-checked=false]")
        click("toggle", "office")
        p.wait_for_selector("[data-plugin=office] .p6switch[aria-checked=true]")
        click("open", "templates")
        click("review")
        click("approve")
        p.fill("#field-topic", "Команда")
        p.fill("#field-goal", "Собрать отчёт")
        p.fill("#field-result", "DOCX")
        click("run")
        p.wait_for_selector("#p6result")
        assert "Команда" in p.inner_text("#p6result")
        click("pages")
        p.wait_for_selector("#p6preview h2")
        assert "Команда" in p.input_value("#p6text")
        click("save")
        p.wait_for_selector('#p6status:has-text("v1")')
        assert (
            "Команда"
            in zipfile.ZipFile(save("workspace", "pages6.zip"))
            .read(zipfile.ZipFile(out / "pages6.zip").namelist()[0])
            .decode()
        )
        p.fill("#p6text", "Другой текст")
        click("save")
        p.wait_for_selector('#p6status:has-text("v2")')
        click("restore")
        assert "Команда" in p.input_value("#p6text")
        click("remove")
        p.wait_for_selector('#p6status:has-text("Новая запись")')
        open_view()
        click("uninstall", "user-brief")
        p.wait_for_selector("[data-plugin=user-brief]", state="detached")
        click("install")
        p.set_input_files("#p6file", "examples/example.json")
        click("review")
        p.wait_for_selector("#p6review h2")
        print("Manager, template install, Pages, revisions, removal, review passed")
        open_view("office")
        d = save("download", "doc6.docx", "docx")
        assert "Итоги" in Document(d).paragraphs[2].text
        pdf = save("download", "doc6.pdf", "pdf")
        assert "Итоги" in PdfReader(pdf).pages[0].extract_text()
        click("sendDraft")
        p.fill("#p6to", "test@example.org")
        msg = email.message_from_bytes(save("eml", "doc6.eml").read_bytes(), policy=default)
        assert "Итоги" in msg.get_content()
        open_view("pdf")
        p.set_input_files("#p6upload", str(pdf))
        p.wait_for_selector('#toast:has-text("Файл добавлен")')
        click("preview")
        p.wait_for_selector("#p6canvas")
        assert p.evaluate('document.querySelector("#p6canvas").width>400')
        click("add")
        p.fill('[data-idx="0"]', "1,1")
        merged = save("merge", "merged6.pdf")
        assert len(PdfReader(merged).pages) == 2
        open_view("drive")
        p.fill("#p6search", "doc6.pdf")
        click("text")
        p.wait_for_selector('#p6extracted:has-text("Итоги")')
        print("Office, Mail, PDF.js canvas, pypdf, Drive passed")
        open_view("slides")
        ppt = save("download", "slides6.pptx", "pptx")
        with zipfile.ZipFile(ppt) as z:
            assert "Порядок работы" in z.read("ppt/slides/slide2.xml").decode()
        open_view("sheets")
        click("grid")
        wait(
            "document.querySelector('#p6frame')?.contentWindow?.readSheet && document.querySelector('#p6frame').contentWindow.readSheet().length===4"
        )
        p.wait_for_timeout(550)
        assert p.frame_locator("#p6frame").locator("canvas").count()
        click("apply")
        sheet = load_workbook(save("download", "sheet6.xlsx", "xlsx")).active
        assert sheet["B2"].value == 8
        print("PptxGenJS, Univer, XLSX passed")
        open_view("developer")
        p.check('[data-task="0"]')
        assert p.input_value("#p6text").startswith("[x]")
        p.get_by_text("Проверить текст на странице", exact=True).click()
        p.check("#p6mobile")
        click("assert")
        p.wait_for_selector('#p6answer:has-text("Текст найден")')
        assert "390 px" in p.inner_text("#p6answer")
        open_view("ai")
        p.fill("#p6text", "Участники команды завершили тесты локальных функций.")
        click("ask")
        p.wait_for_selector("#p6answer", timeout=170000)
        assert p.inner_text("#p6answer")
        print("Developer + local AI passed")
        for k in ["health", "finance"]:
            open_view(k)
            mark = len(requests)
            assert not p.evaluate("p6Date('2026-02-31')")
            assert p.evaluate("p6Date('2024-02-29')")
            click("sample")
            p.wait_for_selector("#p6preview table")
            assert (
                ("5" in p.inner_text("#p6preview") and "7,5" in p.inner_text("#p6preview"))
                if k == "health"
                else "41300.00" in p.inner_text("#p6preview")
            )
            if k == "finance":
                p.fill(
                    "#p6text",
                    "Дата,Категория,Сумма,Валюта\n2026-01-01,Доход,200,EUR\n2026-01-01,Расход,-10.15,USD",
                )
                click("analyze")
                assert "200.00" in p.inner_text("#p6preview") and "-10.15" in p.inner_text("#p6preview")
            click("clear")
            assert not p.input_value("#p6text")
            assert requests[mark:] == [], requests[mark:]
        open_view("pets")
        click("rest")
        p.wait_for_selector('#p6rounds:has-text("Перерыв")')
        click("stop")
        print("Private local statistics, currencies, Pets passed")
        p.set_viewport_size({"width": 360, "height": 800})
        for k in (
            "",
            "office",
            "unity",
            "android",
            "routers",
            "diagnostics",
            "recent",
            "pages",
            "pdf",
            "drive",
            "developer",
            "templates",
            "ai",
            "slides",
            "sheets",
            "mail",
            "pets",
            "finance",
            "health",
        ):
            open_view(k)
            if not k:
                p.screenshot(path=out / "plugins6-mobile.png")
            if k in ["health", "finance"]:
                click("sample")
            fit(k)
        assert not errors, errors
        print("Mobile 360, all 18 modules + manager, no errors")
    finally:
        if sys.exc_info()[0]:
            p.screenshot(path=out / "ui6-error.png")
            print("Location:", p.inner_text("#location"), "Toast:", p.inner_text("#toast"))
        browser.close()
