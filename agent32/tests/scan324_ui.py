"""Offline fixture checks. Python plus Playwright, ReportLab, PyMuPDF and Pillow."""
from pathlib import Path
from urllib.parse import urlsplit
from zipfile import ZipFile
import argparse
import io
import os
import re

from PIL import Image, ImageDraw, ImageFont
from reportlab.graphics.barcode import createBarcodeDrawing
from reportlab.graphics import renderPDF
import pymupdf
from playwright.sync_api import sync_playwright


ROOT = Path(__file__).resolve().parents[1]/'public'/'biz322'
BASE = 'https://business.mango.invalid/'


def symbol(kind, value, **kw):
    drawing = createBarcodeDrawing(kind, value=value, **kw)
    with pymupdf.open(stream=renderPDF.drawToString(drawing), filetype='pdf') as pdf:
        p = pdf[0].get_pixmap(matrix=pymupdf.Matrix(2, 2))
        return Image.frombytes('RGB', (p.width, p.height), p.samples)


def example(*images):
    frame = Image.new('RGB', (100 + sum(i.width+100 for i in images), max(i.height for i in images)+200), 'white')
    x = 100
    for i in images:
        frame.paste(i, (x, 100))
        x += i.width+100
    return frame


def text_sample(value):
    img = Image.new('RGB', (1600, 420), 'white')
    font = ImageFont.truetype(os.getenv('TEST_FONT','DejaVuSans.ttf'), 68)
    ImageDraw.Draw(img).text((90, 90), value, font=font, fill='black')
    return img


def run(apk=None):
    def read(name):
        if apk:
            with ZipFile(apk) as z:
                return z.read('assets/biz322/'+name)
        return (ROOT/name).read_bytes()
    csp = re.search(br'<meta http-equiv="Content-Security-Policy"[^>]+>',read('index.html')).group(0)
    html = (b'<!doctype html><meta charset="utf-8">'+csp+b'<script src="converter.js"></script>'
            b'<script src="scan324.js"></script><main></main><input type="file" id="input">')
    events, failures = [], []
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROME_PATH','/usr/bin/chromium'),
                                     args=['--disable-background-networking'])
        ctx = browser.new_context(offline=True, viewport={'width':360,'height':860}, is_mobile=True)

        def route(r):
            target = r.request.url
            if target.startswith(BASE):
                name = urlsplit(target).path.lstrip('/')
                mime = {'.js':'text/javascript','.wasm':'application/wasm','.gz':'application/octet-stream',
                        '.html':'text/html'}.get(Path(name).suffix, 'application/octet-stream')
                events.append(name)
                data = html if name=='test.html' else read(name)
                r.fulfill(content_type=mime, body=data, headers={'X-Content-Type-Options':'nosniff'})
            else:
                failures.append(target)
                r.abort()

        ctx.route('**/*', route)
        page = ctx.new_page()
        page.on('pageerror', lambda exc:failures.append(str(exc)))
        page.on('console', lambda msg:print(msg.text[:200]) if msg.type=='error' else None)
        page.goto(BASE+'test.html')
        page.evaluate("document.querySelector('main').innerHTML = BizConvert.languagePicker()")

        def upload(img, ext='png'):
            if isinstance(img, bytes):
                content = img
            else:
                buf = io.BytesIO()
                img.save(buf,format=ext.upper())
                content = buf.getvalue()
            page.set_input_files('#input',dict(name='example.'+ext,mimeType='image/'+ext,buffer=content))

        def scan(img, ext='png'):
            upload(img,ext)
            return page.evaluate("""async()=>{
              try{return await MangoScan.read(document.querySelector('#input').files[0])}
              catch(e){return 'Error: '+e.message}
            }""")

        qr = symbol('QR','MANGO-0324',width=165,height=165)
        qr2 = symbol('QR','SECOND',width=165,height=165)
        for img, label, ext in [
            (example(qr), 'MANGO-0324', 'png'),
            (example(symbol('Code128','AB-0010',barWidth=2,barHeight=115)).rotate(90,expand=True), 'AB-0010', 'jpeg'),
            (example(symbol('EAN13','460123456789',barWidth=3,barHeight=125)), '4601234567893', 'png'),
            (example(symbol('ECC200DataMatrix','012345678912')), '012345678912', 'png'),
            (example(symbol('QR','https://link.invalid/test')), 'https://link.invalid/test','png')
        ]:
            result = scan(img,ext)
            assert result==label,(result,label)
        assert 'несколько' in scan(example(qr,qr2))
        assert 'не найден' in scan(Image.new('RGB',(520,520),'white'))
        assert '128' in scan(example(symbol('QR','z'*129,width=285,height=285)))
        assert 'JPEG' in scan(b'<svg/>')
        assert '20 МиБ' in page.evaluate("""async()=>{
          try{await MangoScan.read(new Blob([new Uint8Array(20*1024*1024+1)]))}
          catch(e){return e.message}
        }""")
        print('PASS QR, EAN-13, Code 128, Data Matrix, rotation, URL as inert text, limits and ambiguity')
        for lang, value, token, files in [
            ('uzb', 'Yetkazib berish 8750', 'yetkazib', {'uzb'}),
            ('uzb_cyrl', 'Товар нархи 8750', 'нархи', {'uzb_cyrl'}),
            ('default', 'Оплата товара 8750', 'оплата', {'rus','eng'}),
            ('mixed', 'Mahsulot narxi 8750', 'mahsulot', {'uzb','uzb_cyrl','rus'})
        ]:
            page.select_option('#ocrLanguage324',lang)
            page.evaluate("document.querySelector('main').replaceChildren()")
            upload(text_sample(value))
            events.clear()
            result=page.evaluate("async()=> (await BizConvert.convert(document.querySelector('#input').files[0])).text")
            actual={f.split('/')[-1].split('.')[0] for f in events if f.endswith('.traineddata.gz')}
            print(lang,result,actual)
            assert token in result.lower() and '8750' in ''.join(result.split())
            assert actual==files,(events,files)
            page.evaluate("document.querySelector('main').innerHTML=BizConvert.languagePicker()")
            assert page.input_value('#ocrLanguage324')==lang
        assert not failures,failures
        print('PASS all OCR choices, no nonlocal requests')
        browser.close()


if __name__=='__main__':
    cli=argparse.ArgumentParser()
    cli.add_argument('--apk',type=Path)
    run(cli.parse_args().apk)
