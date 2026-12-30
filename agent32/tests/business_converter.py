"""Offline Chromium regression checks. Fixtures live only in memory, with no actual invoices."""
import base64
import io
import os
import shutil
from datetime import datetime
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZIP_STORED, ZipFile

from docx import Document
from openpyxl import Workbook, load_workbook
from playwright.sync_api import sync_playwright
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen.canvas import Canvas


ROOT = Path(__file__).resolve().parents[1] / 'public' / 'biz322'
ORIGIN = 'https://business.mango.invalid/'
CSP = ("default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; "
       "connect-src 'self'; img-src 'self' data: blob:; font-src 'self' data: blob:; "
       "style-src 'self' 'unsafe-inline'; object-src 'none'; frame-src 'none'; base-uri 'none'")


def package(files,compression=ZIP_DEFLATED):
    buf = io.BytesIO()
    with ZipFile(buf, 'w', compression=compression) as z:
        for path, body in files.items():
            z.writestr(path, body)
    return buf.getvalue()


def documents():
    doc = Document()
    doc.add_heading('Счёт Mango', level=1)
    doc.add_paragraph('Срок оплаты 10 дней')
    table = doc.add_table(rows=2, cols=2)
    for row, values in zip(table.rows, [('Товар', 'Цена'), ('Печать', '410')]):
        for cell, value in zip(row.cells, values):
            cell.text = value
    buf = io.BytesIO()
    doc.save(buf)
    yield 'счёт.docx', buf.getvalue(), ('# Счёт Mango', '10 дней', '| Печать | 410 |')

    book = Workbook()
    sheet = book.active
    sheet.title = 'Реестр'
    sheet.append(['Дата', 'Примечание', 'Сумма'])
    sheet.append([datetime(2026, 9, 5), None, 725.25])
    sheet.append(['Проверка', 'раздел | два', '=2+2'])
    book.create_sheet('Второй').append(['Клиент 2'])
    buf = io.BytesIO()
    book.save(buf)
    yield 'таблица.xlsx', buf.getvalue(), ('## Реестр', '| 2026-09-05 |  | 725.25 |', 'раздел \\| два', 'формула без результата', 'Клиент 2')

    slide = ('<p:sld xmlns:p="ppt" xmlns:a="draw"><p:sp><a:p><a:r><a:t>Слайды</a:t></a:r></a:p></p:sp>'
             '<a:tbl><a:tr><a:tc><a:p><a:t>Сумма</a:t></a:p></a:tc></a:tr>'
             '<a:tr><a:tc><a:p><a:t>657</a:t></a:p></a:tc></a:tr></a:tbl></p:sld>')
    yield 'slides.pptx', package({'ppt/slides/slide1.xml': slide}), ('## Слайд 1', 'Слайды', '| Сумма |', '| 657 |')

    yield 'книга.epub', package({
        'META-INF/container.xml':'<container><rootfile full-path="EPUB/book.opf"/></container>',
        'EPUB/book.opf':('<package><manifest><item id="a" href="chapter.xhtml" media-type="application/xhtml+xml"/>'
                         '</manifest><spine><itemref idref="a"/></spine></package>'),
        'EPUB/chapter.xhtml':'<h1>Введение</h1><p>Доходы и расходы</p><iframe src="https://example.invalid/x"></iframe>',
    }), ('# Введение', 'Доходы и расходы')


def browser_tests(browser):
    page = browser.new_page(viewport={'width':390, 'height':844})
    failures, traffic = [], []
    page.on('pageerror', lambda error: failures.append(str(error)))
    page.on('console', lambda msg: failures.append(msg.text[:400]) if msg.type == 'error' else None)

    def local(route):
        url = route.request.url
        relative = url.removeprefix(ORIGIN)
        if not relative:
            route.fulfill(body='<meta charset="utf-8"><script src="converter.js"></script>',
                          headers={'Content-Type':'text/html', 'Content-Security-Policy':CSP})
            return
        if not url.startswith(ORIGIN) or not (relative == 'converter.js' or relative.startswith('vendor/')):
            traffic.append(url)
            route.abort()
            return
        path = (ROOT / relative).resolve()
        assert path.is_relative_to(ROOT) and path.is_file(), path
        mime = {'.js':'text/javascript','.mjs':'text/javascript','.wasm':'application/wasm'}.get(path.suffix, 'application/octet-stream')
        route.fulfill(path=path, content_type=mime)

    page.context.route('**/*', local)
    page.goto(ORIGIN)

    def convert(name, payload, *expected, error=None):
        if isinstance(payload, str):
            payload = payload.encode()
        data = base64.b64encode(payload).decode()
        result = page.evaluate("""async ([name, data]) => {
          const input = new File([Uint8Array.from(atob(data), c=>c.charCodeAt(0))], name);
          try { return await BizConvert.convert(input); }
          catch(e) { return {error: e.message}; }
        }""", [name, data])
        if error:
            assert error in result.get('error',''), (name,result)
            return
        assert 'error' not in result, (name,result)
        assert result['text'] and isinstance(result['warnings'],list)
        assert all(term in result['markdown'] for term in expected), (name,result,expected)
        return result

    for name, data, expected in documents():
        convert(name, data, *expected)
    html = ('<h2>Mango</h2><script>window.ran=true</script><style>@import "https://example.invalid/x"</style>'
            '<img src="/not-local" onerror="window.ran=true"><iframe src="/other"></iframe>'
            '<table><tr><th>Товар</th><th>Цена</th></tr><tr><td>Чай</td><td>125</td></tr></table>')
    result = convert('a.html', html, '## Mango', '| Чай | 125 |')
    assert 'window.ran' not in result['text'] and not page.evaluate('window.ran')
    convert('с.csv', 'Имя;Сумма\r\n"Чай; чёрный";"37,55"\r\n"ООО ""Товары""";150'.encode('cp1251'),
            '| Чай; чёрный | 37,55 |', 'ООО "Товары"')
    convert('ф.tsv', 'Имя\tСумма\nЮля\t5', '| Юля | 5 |')
    convert('a.json', '[{"имя":"Чай","руб":130}]', '| Чай | 130 |')
    convert('a.xml', '<book><sale id="56">130</sale></book>', '| book/sale/@id | 56 |', '| book/sale | 130 |')
    convert('a.txt', 'Работа без сети'.encode('utf-16'), 'Работа без сети')
    nested = package({'nested.zip':package({'hidden.txt':'секрет'}), 'file.txt':'Казань'})
    result = convert('a.zip', nested, 'Казань')
    assert 'секрет' not in result['text'] and result['warnings']
    assert not traffic and not failures, (traffic, failures)
    print('PASS Office, EPUB, HTML, CSV, TSV, JSON, XML, TXT and ZIP')
    convert('a.xml', '<!DOCTYPE a [<!ENTITY a SYSTEM "https://example.invalid">]><a>&a;</a>', error='DTD')
    convert('a.json', '{"k":', error='JSON')
    damaged = package({'data.txt':b'165.00'},ZIP_STORED).replace(b'165.00',b'765.00')
    convert('a.zip',damaged,error='контрольной суммы')
    convert('a.zip', package({'../escape.txt':'test'}), error='путь')
    convert('a.zip', package({'oversize.txt':b'a'*(16*1024*1024+1)}), error='16 МиБ')
    convert('a.zip', package({str(n):'x' for n in range(1201)}), error='1 200')
    convert('a.csv', 'А;Б\n"Не закрыта', error='кавычка')
    convert('a.docx', b'non-zip',error='ZIP')
    convert('a.jpg', b'<svg onload="window.ran=true"></svg>',error='JPEG')
    convert('a.png', b'\x89PNG\r\n\x1a\n'+b'x'*8+b'\x7f'*8,error='32 Мп')
    size_error = page.evaluate("""async () => {
      try { await BizConvert.convert(new File([new Uint8Array(26*1024*1024)],'a.txt')); }
      catch(e) { return e.message; }
    }""")
    assert '25 МиБ' in size_error
    assert not traffic and not failures, (traffic, failures)
    print('PASS malformed files, size and ZIP limits, no external resources')

    export = page.evaluate("""async () => {
      const b=await BizConvert.xlsx([['Название','Цена'],['=2+2',191.50],['Я & Ты',4]],'Сводка');
      return btoa(String.fromCharCode(...new Uint8Array(await b.arrayBuffer())));
    }""")
    data=base64.b64decode(export)
    w=load_workbook(io.BytesIO(data))
    assert w.active.title=='Сводка' and w.active['A2'].data_type=='s'
    assert w.active['B2'].value==191.5 and w.active['A3'].value=='Я & Ты'
    convert('сводка.xlsx',data,'| =2+2 | 191.5 |','Я & Ты')
    print('PASS XLSX export, openpyxl validation, round trip, formula-safe text')

    png,jpg=page.evaluate("""() => {
      const canvas=document.createElement('canvas');
      canvas.width=1100; canvas.height=450;
      const ctx=canvas.getContext('2d');
      ctx.fillStyle='#fff'; ctx.fillRect(0,0,1100,450);
      ctx.fillStyle='#000'; ctx.font='64px Arial';
      ['СЧЕТ 123456','Итого 4250 рублей','MANGO INVOICE'].forEach((s,i)=>ctx.fillText(s,65,100+105*i));
      return ['image/png','image/jpeg'].map(t=>canvas.toDataURL(t,0.94).split(',')[1]);
    }""")
    for name,encoded in [('фото.jpg',jpg), ('чек.png',png)]:
        result = convert(name,base64.b64decode(encoded),'4250','MANGO')
        assert 'руб' in result['text'] and result['warnings'], result
    buf=io.BytesIO()
    doc=Canvas(buf,pagesize=(550,225))
    doc.drawString(20,190,'Mango invoice, native PDF text')
    for y, cells in [(150,('Item','Price')),(130,('Print','450'))]:
        for x,value in zip([20,280],cells):
            doc.drawString(x,y,value)
    doc.showPage()
    doc.drawImage(ImageReader(io.BytesIO(base64.b64decode(png))),0,0,550,225)
    doc.showPage()
    doc.save()
    result = convert('документ.pdf',buf.getvalue(),'native PDF text','| Print | 450 |','Страница 2','4250','MANGO')
    assert 'руб' in result['text'] and result['warnings']
    assert not traffic and not failures, (traffic,failures)
    print('PASS JPEG and PNG OCR in Russian and English, mixed PDF text, table and scan, local CSP')
    page.close()


if __name__ == '__main__':
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=os.getenv('CHROME_PATH') or shutil.which('chromium'), headless=True)
        try:
            browser_tests(browser)
        finally:
            browser.close()
