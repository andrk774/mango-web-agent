"""Run standalone checks and recover with the server disconnected. No profile or external hosts."""
import json
import os
from pathlib import Path
from tempfile import TemporaryDirectory

from daily94_ui import ROOT, server, base, sync_playwright, expect
import offline3211


def check(shotdir):
    html=(ROOT/'public/offline3211.html').read_text(encoding='utf-8')
    assert offline3211.build()==html
    errors=[]
    with TemporaryDirectory() as tmp, sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.getenv('CHROME_PATH','/usr/bin/chromium'),
                                   args=['--disable-background-networking'])
        ctx=browser.new_context(locale='ru-RU', viewport={'width':1300,'height':888})
        ctx.on('request',lambda r: errors.append('Unexpected '+r.url[:90]) if not r.url.startswith((base,'blob:','data:')) else None)
        p=ctx.new_page()
        p.set_default_timeout(9500)
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.on('dialog',lambda d:d.accept())
        with server(tmp):
            p.goto(base)
            expect(p.locator('#offline-analysis')).to_have_attribute('href','offline3211.html')
            p.evaluate('navigator.serviceWorker.ready.then(()=>true)')
            p.goto(base+'offline3211.html')
            expect(p.locator('#tool option')).to_have_count(17)
            assert (p.evaluate("async()=> (await caches.match('/agent/offline3211.html')).status"))==200
            assert p.evaluate("async()=>!(await caches.match('/agent/api/state'))")
        # Stop the entire local backend before using any tools.
        ctx.set_offline(True)
        p.goto(base+'#browser',wait_until='domcontentloaded')
        expect(p.locator('#analysis')).to_be_visible()
        p.click('#analysis')
        expect(p.locator('#tool option')).to_have_count(17)
        print('PASS offline navigation via service worker with no backend or network')
        results={'prices':'980','diff':'920','read':'Мастерская','citations':'— 1','schema':'790 RUB',
                 'forms':'Без подписи — 1','speed':'CLS 0.27 — плохо','locale':'Проверьте числа','cookies':'Отказ — не найдено',
                 'json':'Чай','links':'example.org','count':'Слов — 4','unique':'Чай','tasks':'Прочитать',
                 'outline':'Примеры','csv':'Строк данных — 2','github':'github.com/mozilla/readability'}
        def fits():
            assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),p.viewport_size
        def report():
            p.click('#run')
            expect(p.locator('#report')).to_be_visible()
            assert not p.inner_text('#status')
            return p.inner_text('#report')
        for k,want in results.items():
            p.select_option('#tool',k)
            p.click('#demo')
            result=report()
            assert want in result,(k,result)
            fits()
            if k=='prices':
                p.screenshot(path=shotdir/'offline-pc.png',full_page=True)
                p.click('#keep')
                p.click('#keep')
                expect(p.locator('#status')).to_contain_text('уже сохранён')
                for width in (320,360,390):
                    p.set_viewport_size(dict(width=width,height=818));fits()
                p.screenshot(path=shotdir/'offline-mobile.png',full_page=True)
        print('PASS all 17 examples, saved result, deduplication, compact view')
        p.select_option('#tool','prices')
        p.fill('#source','A;0,10;0,20\nB;0,30;0')
        assert 'A, B' in report()
        p.fill('#source','A;800;')
        expect(p.locator('#exports')).to_be_hidden()
        p.click('#run')
        expect(p.locator('#status')).to_contain_text('Доставка обязательна')
        p.select_option('#tool','read')
        attacked='<article>Материал <img src="https://invalid.example/track"><script>window.stolen=1</script><form><input value="private"></form><p>&lt;input&gt;</p></article>'
        with p.expect_file_chooser() as chooser:
            p.click('#open')
        chooser.value.set_files(dict(name='page.html',mimeType='text/html',buffer=attacked.encode()))
        expect(p.locator('#source')).to_have_value(attacked)
        result=report()
        assert '<input>' in result and 'private' not in result and 'stolen' not in result
        assert not p.evaluate('!!window.stolen')
        for ext in ('txt','html'):
            with p.expect_download() as event:p.click('#'+ext)
            content=event.value.path().read_text(encoding='utf-8')
            assert 'Материал' in content
            if ext=='html':assert '<input>' not in content and '<script' not in content
        print('PASS local file, redaction, inert HTML, TXT, exact prices and validation')
        p.reload()
        p.click('#history')
        expect(p.locator('#saved section')).to_have_count(1)
        with p.expect_download() as event:p.click('#backup')
        copy=event.value.path().read_bytes()
        assert len(json.loads(copy)['reports'])==1
        p.locator('#saved button').last.click()
        expect(p.locator('#saved section')).to_have_count(0)
        for raw in [copy,copy,b'{"format":"mango-reports-v1","reports":[{}]}']:
            p.set_input_files('#load',dict(name='backup.json',mimeType='application/json',buffer=raw))
            p.wait_for_function("document.getElementById('status').textContent.length>0")
            expect(p.locator('#saved section')).to_have_count(1)
        expect(p.locator('#status')).to_contain_text('Неверная копия')
        p.locator('#saved button').first.click()
        expect(p.locator('#saved pre')).to_contain_text('980')
        fits()
        p.screenshot(path=shotdir/'reports-mobile.png',full_page=True)
        print('PASS reload, export, restore twice and damaged backup')
        assert not errors,errors
        browser.close()


if __name__=='__main__':
    with TemporaryDirectory() as tmp:
        shots=Path(os.environ.get('MANGO_SHOTS',tmp));shots.mkdir(parents=True,exist_ok=True)
        check(shots)
