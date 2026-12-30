"""Offline business workflows in Chromium with separate SQLite and emulated native profiles."""
import json
import os
import zipfile
import xml.etree.ElementTree as ET
from pathlib import Path
from tempfile import TemporaryDirectory

from daily94_ui import server, base, sync_playwright, expect


def check():
    errors=[]
    with TemporaryDirectory() as tmp, sync_playwright() as pw, server(tmp):
        shots=Path(os.environ.get("MANGO_SHOTS",tmp))
        shots.mkdir(exist_ok=True)
        browser=pw.chromium.launch(executable_path=os.getenv('CHROME_PATH','/usr/bin/chromium'),
                                   args=['--disable-background-networking'])
        ctx=browser.new_context(locale='ru-RU', viewport={'width':1370,'height':960})
        def guard(route):
            if route.request.url.startswith((base,'blob:','data:')):
                route.continue_()
            else:
                errors.append(route.request.url)
                route.abort()
        ctx.route('**/*',guard)
        def page():
            p=ctx.new_page()
            p.set_default_timeout(6500)
            p.on('pageerror',lambda e:errors.append(str(e)))
            p.on('dialog',lambda d:d.accept())
            p.on('console',lambda m:print('Console',m.text[:165]) if m.type=='error' else None)
            p.on('response',lambda r:print('HTTP',r.status,r.url[:110]) if r.status>=400 else None)
            return p
        p=page()
        def click(action,id_=None):
            sel='[data-do="'+action+'"]'
            if id_ is not None:sel+='[data-id="'+id_+'"]'
            p.locator(sel).first.click()
        def contains(sel,msg):
            expect(p.locator(sel)).to_contain_text(msg)
        def fits():
            for w in (320,390,800,1024,1370):
                p.set_viewport_size(dict(width=w,height=910))
                assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),(w,p.inner_text('h1'))
        def shot(name):
            p.screenshot(path=shots/('business-'+name+'.png'))
        def download(action,ext):
            file=Path(tmp)/('out.'+ext)
            with p.expect_download(timeout=10000) as ev:
                click(action,ext if action in ('single','export') else None)
            ev.value.save_as(file)
            assert file.stat().st_size>10
            return file
        try:
            p.goto(base+'biz322/')
            contains('#page','Здесь будет ваш реестр')
            fits()
            click('sample')
            expect(p.locator('.line')).to_have_count(3)
            assert '3300' in ''.join(p.inner_text('#totals').split())
            fits()
            shot('invoice')
            p.fill('[name=declaredTotal]','4000')
            click('saveDoc')
            contains('#validation','расходится')
            p.fill('[name=declaredTotal]','3300,00')
            p.check('[name=stock]')
            click('saveDoc')
            contains('#results','Учебная мастерская')
            p.reload()
            contains('#page','Учебная мастерская')
            shot('desktop')
            p.set_viewport_size(dict(width=390,height=844))
            shot('mobile')
            click('docs')
            click('sample')
            contains('#validation','Дубликат')
            click('docs')
            click('openDoc')
            root=ET.parse(download('single','xml'))
            assert len(root.findall('.//{*}Товар'))==3
            click('paid')
            click('saveDoc')
            contains('#results','Оплачено')
            click('openDoc')
            click('archiveDoc')
            contains('#results','Нет записей')
            p.select_option('#filter','archive')
            click('restoreDoc')
            contains('#results','Оплачено')
            print('PASS review, mismatch, totals, duplicate, payment, archive, restore and XML')
            click('stats')
            click('ask','Остатки на складе')
            contains('#answer','Бумага')
            fits()
            shot('stats')
            csv=download('export','csv').read_text('utf-8-sig')
            assert 'Учебная мастерская' in csv
            with zipfile.ZipFile(download('export','xlsx')) as z:
                assert not z.testzip() and b'3300' in z.read('xl/worksheets/sheet1.xml')
            pdf=download('export','pdf')
            assert pdf.read_bytes().startswith(b'%PDF')
            if os.getenv('MANGO_SHOTS'):
                (shots/'qa322.pdf').write_bytes(pdf.read_bytes())
            print('PASS exports, stock and finance')
            click('files')
            sample=p.evaluate('BizLedger.sample()')
            def upload(name,content):return dict(name=name,mimeType="text/plain",buffer=content.encode())
            p.set_input_files('#upload',[upload('счёт.txt',sample),upload('notes.md','# Обзор\n**Итог** <img src="https://invalid.invalid/">'),upload('bad.zzz','abc')])
            contains('#job','2 из 3')
            contains('#batch','Пропущен')
            click('addBatch')
            contains('#results','счёт.txt')
            p.fill('#search','обзор')
            click('openFile')
            click('preview')
            assert p.locator('#preview img').count()==0
            click('compare')
            contains('#diff','Бумага')
            assert 'Итог' in download('md','md').read_text()
            click('files')
            p.fill('#search','Бумага')
            click('recognize')
            contains('#validation','Дубликат')
            p.fill('[name=number]','М-219')
            click('saveDoc')
            contains('#results','М-219')
            click('sync')
            fits()
            backup=download('backup','json')
            data=json.loads(backup.read_text())
            assert len(data['docs'])==2 and len(data['files'])==2
            p.set_input_files('#restore',str(backup))
            contains('#changes','Пропущено · 4')
            p.set_input_files('#restore',upload('invalid.json','{}'))
            expect(p.locator('#alerts')).to_be_visible()
            print('PASS batch conversion, review, search, compare, inert Markdown, JSON transfer')
            pc=p
            p=page()
            p.add_init_script("""window.MangoBiz={read:()=>localStorage.biz||'', write:raw=>{localStorage.biz=raw;return true},
                save:(name,raw)=>{window.exported=[name,raw];return true}};""")
            p.set_viewport_size(dict(width=360,height=800))
            p.goto(base+'biz322/')
            contains('#page','Здесь будет ваш реестр')
            click('sync')
            p.set_input_files('#restore',str(backup))
            contains('#changes','Новых записей · 4')
            p.reload()
            click('docs')
            contains('#results','М-219')
            click('openDoc')
            p.fill('[name=notes]','Независимая правка на телефоне')
            click('saveDoc')
            contains('#results','М-219')
            click('sync')
            click('backup')
            p.wait_for_function('!!window.exported')
            conflict=p.evaluate("JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(window.exported[1]),c=>c.charCodeAt(0))))")
            assert 'телефоне' in conflict['docs'][0]['notes']
            p=pc
            click('docs')
            click('openDoc')
            p.fill('[name=notes]','Независимая правка на ПК')
            click('saveDoc')
            contains('#results','М-219')
            click('sync')
            p.set_input_files('#restore',upload('other.json',json.dumps(conflict,ensure_ascii=False)))
            contains('#changes','Конфликтов · 1')
            assert 'на ПК' in p.evaluate('BizStore.data.docs[0].notes')
            assert not errors,errors
            print('PASS emulated Android storage, bidirectional exchange, concurrent edits, no outside requests')
        except Exception:
            print('Errors:',errors,'Page:',p.inner_text('body')[:750])
            shot('failure')
            raise
        finally:
            browser.close()


if __name__=='__main__':
    check()
