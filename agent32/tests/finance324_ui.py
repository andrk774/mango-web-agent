"""Multicurrency editor and exports against an isolated local Mango server."""
from pathlib import Path
import json
import os
import tempfile
import zipfile
import xml.etree.ElementTree as xml
import daily94_ui as app


def run():
    app.port=3297
    app.base='http://127.0.0.1:3297/agent/'
    with tempfile.TemporaryDirectory() as tmp, app.server(tmp), app.sync_playwright() as pw:
        shots=Path(os.getenv('MANGO_SHOTS',tmp))
        shots.mkdir(exist_ok=True)
        b=pw.chromium.launch(executable_path=os.getenv('CHROME_PATH','/usr/bin/chromium'),
                             args=['--disable-background-networking'])
        ctx=b.new_context(locale='ru-RU',viewport={'width':1330,'height':990})
        errors=[]
        def guard(route):
            if route.request.url.startswith((app.base,'blob:','data:')):
                route.continue_()
            else:
                errors.append(route.request.url)
                route.abort()
        ctx.route('**/*',guard)
        p=ctx.new_page()
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.on('dialog',lambda d:d.accept())
        p.on('response',lambda r:errors.append((r.status,r.url)) if r.status>=400 else None)
        p.set_default_timeout(15000)
        def hit(action,key=None):
            suffix=f'[data-id="{key}"]' if key else ''
            p.locator(f'[data-do="{action}"]'+suffix).first.click()
        def has(selector,text):
            app.expect(p.locator(selector)).to_contain_text(text)
        def download(action,ext=None):
            with p.expect_download() as d:
                hit(action,ext)
            path=Path(tmp)/d.value.suggested_filename
            d.value.save_as(path)
            return path
        def fit():
            for width in [320,375,840,1330]:
                p.set_viewport_size(dict(width=width,height=990))
                assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
        try:
            p.goto(app.base+'biz322/')
            hit('sample')
            hit('saveDoc')
            has('#results','3 300 ₽')
            hit('sample')
            p.select_option('[name=currency]','UZS')
            p.fill('[name=number]','UZ-02')
            p.fill('[name=inn]','123456789')
            p.fill('[name=bik]','01001')
            p.fill('[name=kpp]','')
            p.fill('[name=corrAccount]','')
            p.fill('[name=account]','20208000999999999999')
            p.fill('[name=supplier]','Учебная компания')
            has('#totals','3 300 сум')
            has('#validation','формат ИНН')
            fit()
            p.screenshot(path=shots/'finance324-uzs.png')
            hit('saveDoc')
            has('#results','3 300 сум')
            hit('openDoc')
            root=xml.parse(download('single','xml'))
            assert root.find('.//{*}Валюта').text=='UZS'
            assert root.find('.//{*}Курс') is None
            assert 'UZS' in download('single','md').read_text()
            hit('stats')
            has('.metrics','3 300 сум')
            hit('ask','Баланс')
            has('#answer','3 300 сум')
            fit()
            p.select_option('#reportCurrency','RUB')
            has('.metrics','3 300 ₽')
            assert 'сум' not in p.inner_text('.metrics')
            hit('ask','Баланс')
            has('#answer','3 300 ₽')
            p.select_option('#reportCurrency','UZS')
            has('.metrics','3 300 сум')
            p.screenshot(path=shots/'finance324-report.png')
            csv=download('export','csv').read_text('utf-8-sig')
            assert '"RUB"' in csv and '"UZS"' in csv
            with zipfile.ZipFile(download('export','xlsx')) as z:
                text=z.read('xl/worksheets/sheet1.xml').decode()
                assert 'RUB' in text and 'UZS' in text
            pdf=download('export','pdf')
            assert pdf.read_bytes().startswith(b'%PDF')
            p.reload()
            has('#page','Учебная мастерская')
            p.select_option('#reportCurrency','UZS')
            has('#page','Учебная компания')
            hit('docs')
            p.select_option('#docCurrency','UZS')
            has('#results','Учебная компания')
            app.expect(p.locator('#results [data-do=openDoc]')).to_have_count(1)
            p.set_viewport_size(dict(width=390,height=844))
            p.screenshot(path=shots/'finance324-mobile.png')
            hit('sync')
            backup=download('backup')
            assert {d['currency'] for d in json.loads(backup.read_text())['docs']}=={'RUB','UZS'}
            assert json.loads(backup.read_text())['format']=='mango-business-324'
            p.set_input_files('#restore',backup)
            has('#changes','Пропущено · 2')
            print('PASS safe backup marker, repeated transfer')
            def op(key):p.locator('[data-op="'+key+'"]').first.click()
            p.evaluate("Suite323.open('ops')")
            op('sample')
            op('saveOrder')
            op('move')
            p.fill('#moveRef','ТН-324-01')
            p.fill('#moveQty','100')
            op('saveMove')
            p.get_by_role('button',name='Создать документ',exact=True).click()
            key=p.locator('[name=purchaseId] option').nth(1).get_attribute('value')
            app.expect(p.locator('[name=purchaseId]')).to_have_value(key)
            app.expect(p.locator('[name=currency]')).to_have_value('UZS')
            app.expect(p.locator('[name=name]')).to_have_value('Кофейная чашка')
            app.expect(p.locator('[name=supplier]')).to_have_value('Мастерская Б')
            app.expect(p.locator('[name=qty]')).to_have_value('100')
            app.expect(p.locator('[name=price]')).to_have_value('10600.00')
            p.select_option('[name=currency]','USD')
            has('#validation','Валюта заказа')
            app.expect(p.locator('[name=stock]')).to_be_disabled()
            p.select_option('[name=currency]','UZS')
            p.fill('[name=number]','СЧ-324-01')
            has('#totals','1 060 000 сум')
            hit('saveDoc')
            has('#results','Мастерская Б')
            p.reload()
            p.wait_for_selector('[data-do=tools]')
            p.evaluate("Suite323.open('ops')")
            op('control')
            has('#orders324','Сумма, поставщик и количество совпадают.')
            assert p.evaluate("BizStore.data.docs[0].purchaseId")==key
            assert not p.evaluate("BizStore.data.docs[0].stock")
            p.screenshot(path=shots/'finance324-match.png')
            print('PASS purchase, 100 units received, linked bill, blocked currency mismatch, no double stock entry, reload')
            op('sample')
            p.fill('#shipping1','20000.01')
            op('saveOrder')
            p.get_by_role('button',name='Создать документ',exact=True).click()
            app.expect(p.locator('[name=price]')).to_have_value('')
            app.expect(p.locator('[name=declaredTotal]')).to_have_value('1060000.01')
            has('#validation','Проверьте цену')
            print('PASS non-divisible order total requires manual unit price review')
            assert not errors,errors
            print('PASS editing, server persistence, currency selectors, separated reports and transfer formats')
        except Exception:
            print('Errors',errors,p.inner_text('body')[:640])
            p.screenshot(path=shots/'finance324-error.png')
            raise
        finally:
            b.close()


if __name__=='__main__':
    run()
