"""Offline purchasing workflow on the real HTTP service, isolated profile."""
from pathlib import Path
import os
import json
import tempfile
import daily94_ui as app
from playwright.sync_api import expect


def run():
    app.port = 3294
    app.base = 'http://127.0.0.1:3294/agent/'
    with tempfile.TemporaryDirectory() as tmp, app.server(tmp), app.sync_playwright() as pw:
        shots = Path(os.getenv('MANGO_SHOTS',tmp))
        shots.mkdir(parents=True,exist_ok=True)
        browser=pw.chromium.launch(executable_path=os.getenv('CHROME_PATH','/usr/bin/chromium'),
                                    args=['--disable-background-networking'])
        p=browser.new_page(locale='ru-RU',viewport={'width':1300,'height':970})
        p.set_default_timeout(10000)
        p.on('dialog',lambda d:d.accept())
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        def route(r):
            if r.request.url.startswith((app.base,'blob:','data:')):r.continue_()
            else:
                errors.append(r.request.url)
                r.abort()
        p.route('**/*',route)
        def op(k):
            p.locator('[data-op="'+k+'"]').first.click()
        def val(k,v):
            p.fill('#'+k,str(v))
        def shot(k):
            p.screenshot(path=shots/('ops-'+k+'.png'))
        def fit():
            for w in (320,390,680,1000,1300):
                p.set_viewport_size({'width':w,'height':970})
                assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'), (w,p.inner_text('body')[:145])
        def enter():
            p.click('[data-do=tools][data-id=ops]')
        def load(data):
            p.set_input_files('#opsImport',dict(name='records.json',mimeType='application/json',buffer=json.dumps(data).encode()))
        def save(ref,qty):
            val('moveRef',ref)
            val('moveQty',qty)
            op('saveMove')
        def state():
            return p.evaluate("Suite323.data('ops').orders[0]")
        try:
            p.goto(app.base+'biz322/')
            p.wait_for_selector('[data-id=ops]')
            fit()
            enter()
            op('sample')
            expect(p.locator('#choice324')).to_contain_text('1 060 000')
            val('qty',101)
            expect(p.locator('#choice324')).to_contain_text('48 000')
            val('qty',100)
            val('ref','З-124')
            fit()
            shot('prices')
            op('saveOrder')
            p.wait_for_selector('.op-overview')
            op('move')
            save('Н-1',101)
            expect(p.locator('#alerts')).to_contain_text('больше остатка')
            save('Н-1',96)
            expect(p.locator('.op-overview')).to_contain_text('96 из 100')
            shot('receipt')
            op('qr')
            qr=p.locator('#orderCode canvas').screenshot()
            op('qr')
            with p.expect_download() as dl:op('share')
            payload=json.loads(Path(dl.value.path()).read_text())
            assert len(payload['orders'])==1
            op('move')
            save('Н-1',4)
            expect(p.locator('#alerts')).to_contain_text('уже записана')
            save('Н-2',4)
            expect(p.locator('.op-overview')).to_contain_text('100 из 100')
            assert len(state()['moves'])==2
            op('adjust')
            p.select_option('#kindMove','transfer')
            val('moveTo','Шоурум')
            save('П-1',15)
            expect(p.locator('#ops324')).to_contain_text('Шоурум · 15')
            op('adjust')
            p.select_option('#kindMove','writeoff')
            save('С-1',86)
            expect(p.locator('#alerts')).to_contain_text('остаток')
            save('С-1',5)
            expect(p.locator('.op-overview')).to_contain_text('95 шт.')
            op('stock')
            val('barInput','MANGO-CUP')
            p.press('#barInput','Enter')
            expect(p.locator('#lots324')).to_contain_text('95 шт.')
            fit()
            shot('lots')
            with p.expect_download() as dl:op('csv')
            assert 'Шоурум' in Path(dl.value.path()).read_text()
            print('PASS 100/101 pricing, partial shipments, duplicate guard, movement, scanner input and CSV')
            op('exchange')
            p.set_input_files('#fileQR',dict(name='test.png',mimeType='image/png',buffer=qr))
            expect(p.locator('#plan324')).to_contain_text('Кофейная чашка',timeout=18000)
            expect(p.locator('#plan324')).to_contain_text('Пропущено · 1')
            print('PASS local QR export and image decoding via ZXing-C++')
            load(payload)
            expect(p.locator('#plan324')).to_contain_text('Пропущено · 1')
            payload['orders'][0]['moves'][0]['qty']=50
            load(payload)
            expect(p.locator('#plan324')).to_contain_text('расхождения')
            assert p.locator('[data-op=merge]').count()==0
            shot('conflict')
            incoming=payload['orders'][0]
            incoming['id']='2'*24
            incoming['ref']='З-125'
            incoming['moves'][0]['id']='3'*24
            load(payload)
            expect(p.locator('#plan324')).to_contain_text('Новых заказов · 1')
            op('merge')
            expect(p.locator('#toast')).to_contain_text('Изменения приняты')
            load(payload)
            expect(p.locator('#plan324')).to_contain_text('Пропущено · 1')
            incoming['moves'][0]['qty']=-10
            load(payload)
            expect(p.locator('#alerts')).to_be_visible()
            p.reload()
            enter()
            expect(p.locator('#orders324 .op-item')).to_have_count(2)
            op('control')
            fit()
            shot('control')
            p.set_viewport_size(dict(width=390,height=844))
            op('orders')
            shot('phone')
            assert not errors,errors
            print('PASS inert conflict, idempotent import, no malformed write, persisted after reload, offline UI')
        except Exception:
            shot('error')
            print('FAIL',errors,p.inner_text('body')[:720])
            raise
        finally:browser.close()


if __name__=='__main__':
    run()
