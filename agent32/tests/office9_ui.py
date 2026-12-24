"""Visual Office smoke and file round trips on the isolated test preview."""
import os
import zipfile
from pathlib import Path
from tempfile import TemporaryDirectory
from xml.etree import ElementTree as ET

from docx import Document
from openpyxl import load_workbook
from playwright.sync_api import sync_playwright
from pypdf import PdfReader

port = os.getenv("MANGO_OFFICE_TEST_PORT", "3051")
assert port in ("3051", "3063")
with TemporaryDirectory() as tmp, sync_playwright() as pw:
    browser = pw.chromium.launch(
        headless=True, executable_path=os.getenv("CHROME_PATH", "/usr/bin/chromium")
    )
    page = browser.new_page(viewport={"width": 1400, "height": 960})
    page.set_default_timeout(6500)
    errors = []
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.on("dialog", lambda dialog: dialog.accept())
    page.goto(f"http://127.0.0.1:{port}/agent/#plugins/office9")
    page.wait_for_selector("#o9-paper")

    def click(key):
        page.click("#o9-" + key)

    def download(key):
        with page.expect_download() as event:
            click(key)
        dest = Path(tmp) / event.value.suggested_filename
        event.value.save_as(dest)
        return dest

    def fit():
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")

    fit()
    page.screenshot(path="work/office9-doc.png")
    page.fill("#o9-name", "Встреча")
    page.click("#o9-paper")
    page.keyboard.press("Control+End")
    page.keyboard.type(" Доклад")
    page.keyboard.press("Control+Shift+ArrowLeft")
    page.click('[data-o9="italic"]')
    page.click('[data-o9="undo"]')
    page.click('[data-o9="redo"]')
    word = Document(download("docx"))
    assert word.paragraphs[0].style.name == "Heading 1"
    assert any(r.bold for r in word.paragraphs[1].runs)
    assert any(r.italic and "Доклад" in r.text for r in word.paragraphs[-1].runs)
    assert word.paragraphs[-1]._p.pPr.numPr is not None
    pdf = Path(tmp) / "paper.pdf"
    page.pdf(path=pdf)
    printed = PdfReader(pdf).pages[0].extract_text()
    assert "Доклад" in printed and "DOCX" not in printed

    click("tab-deck")
    click("add")
    page.fill("#o9-title", "Тест & <пример>")
    page.fill("#o9-body", "Новые данные")
    page.select_option("#o9-layout", "2")
    page.select_option("#o9-theme", "3")
    click("prev")
    click("copy")
    click("delete")
    page.click('[data-slide="0"]')
    assert "Тест & <пример>" in page.inner_text("#o9-canvas")
    fit()
    page.screenshot(path="work/office9-slides.png")
    with zipfile.ZipFile(download("pptx")) as deck:
        xml = ET.fromstring(deck.read("ppt/slides/slide1.xml"))
        assert "Тест & <пример>" in "".join(xml.itertext())
        assert "FFE9DF" in ET.tostring(xml, encoding="unicode")
        assert "ppt/slides/slide3.xml" in deck.namelist()

    click("tab-sheet")
    page.fill('[data-cell="B3"]', "20")
    page.fill('[data-cell="E2"]', "=AVERAGE(C3:C4)+2*(3-1)")
    page.click('[data-cell="C5"]')
    assert page.input_value('[data-cell="E2"]') == "116.5", page.input_value('[data-cell="E2"]')
    huge = "9" * 160
    for expression in ("=C5", "=2/(1/0)+5", "=1/(1/0)", f"=1/({huge}*{huge})"):
        page.fill("#o9-fx", expression)
        assert page.input_value('[data-cell="C5"]') == "#ОШИБКА!", expression
        click("xlsx")
        page.wait_for_selector('#o9-status.error:has-text("C5")')
    page.fill("#o9-fx", "=MAX(C2:C4)")
    long_id = "9007199254740993"
    page.fill('[data-cell="E3"]', long_id)
    page.click('[data-cell="E4"]')
    assert page.input_value('[data-cell="E3"]') == long_id
    fit()
    page.screenshot(path="work/office9-sheet.png")
    path = download("xlsx")
    sheet = load_workbook(path).active
    assert sheet["D5"].value == "=SUM(D2:D4)"
    assert sheet["E3"].data_type == "s" and sheet["E3"].value == long_id
    assert sheet["D5"].font.bold and sheet["D5"].number_format == "#,##0.00"
    assert load_workbook(path, data_only=True).active["D5"].value == 10500
    project = download("save")
    assert not page.evaluate("p6Dirty()")
    page.fill('[data-cell="B3"]', "15")
    assert page.evaluate("p6Dirty()")
    page.set_input_files("#o9-file", project)
    page.wait_for_selector('#o9-status:has-text("Проект открыт")')
    assert page.input_value('[data-cell="B3"]') == "20"
    page.set_viewport_size({"width": 360, "height": 780})
    fit()
    click("tab-deck")
    fit()
    assert page.input_value("#o9-title") == "Тест & <пример>"
    page.screenshot(path="work/office9-mobile.png")
    click("tab-doc")
    fit()
    assert "Доклад" in page.inner_text("#o9-paper")
    assert not errors, errors
    browser.close()
    print("Office 9 UI, editable project and DOCX, PDF, PPTX, XLSX exports passed")
