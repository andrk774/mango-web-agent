"""Exercise the real local Hub, its Office scanners and attachment UI without opening documents in Office."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED, ZIP_STORED
import io
import os
import tempfile

from docx import Document
from openpyxl import Workbook
from pptx import Presentation
from playwright.sync_api import sync_playwright, expect

from ui373 import server


def fixtures():
    specs = {}
    doc = Document()
    doc.add_paragraph('Протокол встречи')
    doc.add_paragraph('Расходы < 20 000 & план на май')
    book = Workbook()
    book.active['A1'] = 'Остаток на складе'
    book.active['A2'] = 20
    book.active['B2'] = '=SUM(A1:A2)'
    deck = Presentation()
    deck.slides.add_slide(deck.slide_layouts[0]).shapes.title.text = 'План на июль'
    for name, obj in [('docx', doc), ('xlsx', book), ('pptx', deck)]:
        out = io.BytesIO()
        obj.save(out)
        specs[name] = out.getvalue()
    return specs


def modified(data, extra, stored=False):
    out = io.BytesIO()
    with ZipFile(io.BytesIO(data)) as original, ZipFile(out, 'w', ZIP_STORED if stored else ZIP_DEFLATED) as result:
        for name in original.namelist():
            if name not in extra:
                result.writestr(name, original.read(name))
        for name, value in extra.items():
            result.writestr(name, value)
    return out.getvalue()


def run():
    samples = fixtures()
    # These inert directory markers contain neither a real macro project nor executable code.
    marker = b'inert placeholder'
    sample = modified(samples['docx'], {
        'word/vbaProject.bin':marker, 'word/embeddings/blank.bin':marker,
        'word/_rels/document.xml.rels': '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
        '<Relationship Type="link" Id="rId1" TargetMode="External" Target="https://example.invalid/"/></Relationships>'})
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
        root = Path(tmp)
        work = root/'Работа'
        work.mkdir()
        shots = Path(os.getenv('MANGO_SHOTS',tmp))
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),
                                      args=['--disable-background-networking'])
        with server(work, root/'profile') as url:
            p = browser.new_page(viewport={'width':1260,'height':1150},locale='ru-RU',service_workers='block')
            p.set_default_timeout(12000)
            errors, scans = [], []
            av='info'
            accept=True
            def route(r):
                if r.request.url.endswith('/api/avscan') and r.request.url.startswith(url.split('hub37')[0]):
                    scans.append(r.request.post_data_buffer)
                    return r.fulfill(json={'engine':'ClamAV','level':av,'reasons':['Тестовый ответ ClamAV · '+av]})
                if r.request.url.startswith((url.split('hub37')[0],'blob:','data:')):
                    return r.continue_()
                errors.append(r.request.url)
                return r.abort()

            p.route('**/*',route)
            p.on('pageerror',lambda e:errors.append(str(e)))
            p.on('dialog',lambda d:d.accept() if accept else d.dismiss())
            p.goto(url)
            p.wait_for_function('()=>!!state37')
            g=p.locator('#guard376')
            def idle():
                p.wait_for_selector('#guard376:not([aria-busy])',state='attached')
            def control(key):
                return g.locator('[data-g="'+key+'"]')
            def go(key):
                control(key).first.click()
                idle()
            def file(name, data):
                return dict(name=name, mimeType='application/octet-stream', buffer=data)
            def check(name, data):
                control('files').set_input_files(file(name,data))
                idle()
                assert scans[-1]==data
                print(name, g.locator('.g-report').inner_text()[:220].replace('\n',' · '),flush=True)
            def save(key):
                with p.expect_download() as out:
                    go(key)
                return out.value.path().read_bytes()
            try:
                p.click('#home [data-protect]')
                idle()
                for ext, title in [('docx','Протокол встречи'), ('xlsx','Остаток на складе'), ('pptx','План на июль')]:
                    check('Пример.'+ext, samples[ext])
                    expect(g.locator('.g-report .g-info')).to_be_visible()
                    expect(control('docPreview381')).to_contain_text(title)
                    expect(control('docPreview381')).not_to_contain_text('SUM(')
                for name,extra,expected in [
                    ('Данные.xlsm',{'xl/vbaProject.bin':marker, 'xl/macrosheets/sheet1.xml':'<sheet/>'}, 'XLM'),
                    ('Отчёт.pptm',{'ppt/vbaProject.bin':marker, 'ppt/activeX/a.xml':'<control/>'},'ActiveX')]:
                    check(name,modified(samples['xlsx' if 'xls' in name else 'pptx'],extra,True))
                    expect(g.locator('.g-report')).to_contain_text('VBA')
                    expect(g.locator('.g-report')).to_contain_text(expected)
                check('План.docm', sample)
                for part in ('VBA','объект OLE','внешняя связь'):
                    expect(g.locator('.g-report')).to_contain_text(part)
                control('docPreview381').locator('summary').click()
                expect(control('docPreview381').locator('pre')).to_contain_text('Расходы < 20 000 & план на май')
                for width in [320,390,710,800,1260]:
                    p.set_viewport_size({'width':width,'height':1160})
                    assert g.evaluate('g=>g.scrollWidth<=g.clientWidth+1'), width
                g.evaluate('g=>g.scrollTop=0')
                p.screenshot(path=shots/'documents381.png',animations='disabled')
                accept=False
                go('docWord381')
                accept=True
                copy=save('docWord381')
                with ZipFile(io.BytesIO(copy)) as archive:
                    assert set(archive.namelist())=={'[Content_Types].xml','_rels/.rels','word/document.xml'}
                    assert all(b'example.invalid' not in archive.read(n) for n in archive.namelist())
                assert Document(io.BytesIO(copy)).paragraphs[1].text=='Расходы < 20 000 & план на май'
                text=save('docText381').decode()
                report=save('docReport381').decode()
                assert 'Протокол встречи' in text and 'Протокол встречи' not in report and 'VBA' in report
                check('Копия.docx',copy)
                expect(g.locator('.g-report .g-info')).to_be_visible()
                check('Повреждённый.docx',copy[:-25])
                expect(control('docWord381')).to_have_count(0)
                check('Пример.docx', modified(samples['docx'],{'word/document.xml':'<broken>'}))
                expect(control('docText381')).to_have_count(0)
                av='high'
                check('Документ.docx',samples['docx'])
                expect(control('docPreview381')).to_have_count(0)
                av='info'
                go('close')
                p.click('[data-page=inbox]')
                p.click('#pNew')
                p.fill('#pTitle','Смета')
                p.fill('#pBody','На проверку')
                p.set_input_files('#pAttach',file('План.docm',sample))
                before=len(scans)
                p.click('#pSave')
                status=p.locator('#pRead summary [data-verdict]')
                expect(status).to_have_attribute('data-verdict','high')
                assert len(scans)>before and scans[-1]==sample
                p.click('#pRead summary')
                expect(p.locator('#pRead details')).to_contain_text('Предпросмотр отключён')
                expect(p.locator('#pRead details pre')).to_have_count(0)
                p.click('#pRead button:has-text("Проверить вложение")')
                idle()
                go('isolate')
                go('close')
                p.click('#pRead summary')
                expect(status).to_have_attribute('data-verdict','blocked')
                p.click('#pRead button:has-text("Проверить вложение")')
                idle()
                expect(control('docPreview381')).to_have_count(0)
                expect(control('docReport381')).to_be_visible()
                assert not errors,errors
                print('PASS Office, inert markers, inert preview, DOCX round trip, report, damage, auto mail, quarantine, offline')
            except Exception:
                print(errors,g.locator('.g-msg').all_text_contents(),flush=True)
                p.screenshot(path=shots/'documents381-fail.png')
                raise
            finally:
                browser.close()


if __name__=='__main__':
    run()
