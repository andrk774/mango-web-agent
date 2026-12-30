"""32.3 tools against a real Mango server in a disposable profile. No outside requests."""
import os
from pathlib import Path
from tempfile import TemporaryDirectory
import zipfile
import json
import daily94_ui as app


def run():
    app.port=3293
    app.base='http://127.0.0.1:3293/agent/'
    errors=[]
    with TemporaryDirectory() as tmp, app.server(tmp), app.sync_playwright() as pw:
        shots=Path(os.environ.get('MANGO_SHOTS',tmp))
        b=pw.chromium.launch(executable_path=os.getenv('CHROME_PATH','/usr/bin/chromium'),
                             args=['--disable-background-networking'])
        ctx=b.new_context(locale='ru-RU',viewport={'width':1390,'height':950})
        def route(r):
            if r.request.url.startswith((app.base,'blob:','data:')):r.continue_()
            else:
                errors.append(r.request.url)
                r.abort()
        ctx.route('**/*',route)
        def fresh():
            p=ctx.new_page()
            p.on('pageerror',lambda e:errors.append(str(e)))
            p.on('dialog',lambda d:d.accept())
            p.on('response',lambda r:print('HTTP',r.status,r.url[:115]) if r.status>=400 else None)
            p.set_default_timeout(12000)
            p.goto(app.base+'biz322/')
            p.wait_for_selector('[data-do=tools]')
            return p
        def shot(name):
            p.screenshot(path=shots/('suite-'+name+'.png'))
        def hit(key):
            p.locator('[data-task="'+key+'"]').first.click()
        def out(key):
            with p.expect_download() as d:hit(key)
            path=Path(tmp)/d.value.suggested_filename
            d.value.save_as(path)
            return path
        def fit():
            for width in (320,380,760,1390):
                p.set_viewport_size(dict(width=width,height=920))
                assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),(width,p.inner_text('h1'))
        def enter(key):
            p.locator('#nav [data-do=tools]').click()
            p.click('#hub323 [data-id="'+key+'"]')
        p=fresh()
        try:
            old=fresh()
            fit()
            shot('overview')
            p.click('[data-do=tools][data-id=hub]')
            fit()
            shot('hub')
            enter('docs')
            hit('new')
            p.fill('#title323','Инструкция по доставке')
            p.fill('#ver323','2.5')
            p.fill('#body323','Проверить упаковку. Вложить чек.')
            hit('save')
            p.fill('#find323','чек')
            app.expect(p.locator('#results323')).to_contain_text('доставке')
            hit('read')
            hit('context')
            assert '2.5' in out('md').read_text()
            p.reload()
            enter('docs')
            p.select_option('#version323','2.5')
            app.expect(p.locator('#results323 .entry')).to_have_count(1)
            shot('docs')
            assert 'Другая вкладка' in old.evaluate("async()=>{try{await Suite323.save('docs',{});return 'bad'}catch(e){return e.message}}")
            old.close()
            print('PASS local knowledge, versions, export, concurrent modification guard')
            enter('tables')
            hit('sample')
            app.expect(p.locator('#cells323')).to_contain_text('Стол')
            fit()
            hit('row')
            p.locator('#record323 textarea').nth(0).fill('=1+2')
            p.locator('#record323 textarea').nth(1).fill('4')
            hit('save')
            app.expect(p.locator('#alerts')).to_contain_text('Внести в черновик')
            app.expect(p.locator('#body323')).not_to_be_editable()
            hit('applyRow')
            hit('row')
            p.locator('#record323 textarea').nth(0).fill('Отмена')
            hit('cancelRow')
            app.expect(p.locator('#body323')).to_be_editable()
            assert "'=1+2" in out('csv').read_text('utf-8-sig')
            with zipfile.ZipFile(out('xlsx')) as z:
                assert b'<f>' not in z.read('xl/worksheets/sheet1.xml')
            hit('save')
            hit('read')
            p.fill('#filter323','Стол')
            app.expect(p.locator('#cells323 tbody tr')).to_have_count(1)
            shot('tables')
            p.fill('#body323','a;a\n1;2')
            hit('save')
            app.expect(p.locator('#alerts')).to_contain_text('уникальные')
            p.fill('#body323','a;b\n"Проверка; строки";"а\nб"')
            hit('save')
            hit('read')
            app.expect(p.locator('#cells323')).to_contain_text('Проверка; строки')
            print('PASS schema, edits, multiline, duplicate checks, spreadsheet escapes')
            enter('browser')
            hit('new')
            p.fill('#title323','Страница')
            p.fill('#body323','<article><h1>Новость</h1><aside>Реклама</aside><script>window.stolen=1</script><img src="https://example.invalid/track"><p>Текст</p></article>')
            hit('analyze')
            raw=out('txt').read_text()
            assert 'Текст' in raw and 'Реклама' not in raw and 'stolen' not in raw
            hit('save')
            hit('read')
            p.wait_for_selector('#page323')
            shot('reader')
            assert not p.evaluate('!!window.stolen')
            enter('projects')
            p.set_input_files('#trace323',dict(name='project.har',mimeType='application/json',buffer=json.dumps(
              {'log':{'entries':[{'response':{'status':500,'bodySize':1048576},'time':1100}]}}).encode()))
            app.expect(p.locator('#performance323')).to_contain_text('Ошибок · 1')
            hit('sample')
            p.wait_for_selector('#page323')
            fit()
            p.locator('#page323 a').first.click()
            hit('narrow')
            shot('build')
            hit('save')
            hit('read')
            p.fill('#body323','<h1>Тест</h1><button onclick="bad()">Кнопка</button><script>throw Error()</script><a href="#absent">Куда</a>')
            hit('analyze')
            app.expect(p.locator('#output323')).to_contain_text('Нет цели')
            with zipfile.ZipFile(out('build')) as z:
                assert set(z.namelist())=={'index.html','report.json'}
                html=z.read('index.html')
                assert b'onclick' not in html and b'<script' not in html
            hit('save')
            hit('read')
            p.click('#edit323 summary')
            hit('revision')
            app.expect(p.locator('#body323')).to_have_value(__import__('re').compile('Мастерская'))
            hit('save')
            print('PASS offline reading, HAR, preview, local builds and revisions')
            p.click('#nav [data-do=sync]')
            file=out('backup')
            assert len(json.loads(file.read_text())['tables']['items'])==1
            p.set_input_files('#suiteRestore',dict(name='bad.json',mimeType='application/json',buffer=b'{}'))
            app.expect(p.locator('#alerts')).to_contain_text('повреждена')
            p.set_input_files('#suiteRestore',file)
            hit('apply')
            app.expect(p.locator('#toast')).to_contain_text('восстановлены')
            p.reload()
            enter('tables')
            app.expect(p.locator('#results323')).to_contain_text('Товары')
            assert not errors,errors
            print('PASS local backup, restore, reload, mobile viewport and offline isolation')
        except Exception:
            print('FAIL',errors,p.inner_text('body')[:1000])
            shot('error')
            raise
        finally:b.close()


if __name__=='__main__':
    run()
