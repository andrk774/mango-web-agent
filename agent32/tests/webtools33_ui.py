"""Web Agent 32.1. End-to-end through the public demo and a fresh database."""
import os
import tempfile
import time
from pathlib import Path
from daily94_ui import server, base, sync_playwright, expect

def run():
    with tempfile.TemporaryDirectory() as tmp, server(tmp), sync_playwright() as pw:
        shots=Path(os.getenv('MANGO_SHOTS',tmp))
        shots.mkdir(exist_ok=True,parents=True)
        browser=pw.chromium.launch(executable_path=os.getenv('CHROME_PATH','/usr/bin/chromium'),
                                   args=['--disable-background-networking'])
        page=browser.new_page(viewport={'width':1410,'height':1000},locale='ru-RU',service_workers='block')
        page.set_default_timeout(8000)
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('dialog',lambda d:d.accept())
        def gate(route):
            if route.request.url.startswith((base,'blob:','data:','http://127.0.0.1:3061/favicon.ico')):
                return route.continue_()
            errors.append('Unexpected network request '+route.request.url.split('?')[0])
            route.abort()
        page.route('**/*',gate)
        modal=page.locator('.wt-dialog')
        def click(key):page.locator('[data-web="'+key+'"]').click()
        def done():
            page.wait_for_selector('.wt-dialog:not([aria-busy])')
            assert not modal.locator('.wt-error').inner_text(),modal.inner_text()[:440]
        def fits():
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
            if modal.count():
                assert modal.evaluate('el=>el.scrollWidth<=el.clientWidth+1')
        def shot(name):
            fits()
            page.screenshot(path=shots/(name+'.png'))
        try:
            page.goto(base+'#browser')
            page.click('[data-br=demo]')
            expect(page.locator('.wt-tray')).to_be_visible(timeout=30000)
            shot('tools')
            click('read');done()
            expect(modal.locator('article')).to_contain_text('Forma 3D')
            shot('read')
            with page.expect_download() as file:modal.get_by_text('Скачать TXT').click()
            assert 'Forma 3D' in file.value.path().read_text()
            click('close')
            click('archive')
            with page.expect_download() as file:modal.get_by_text('Скачать HTML').click()
            data=file.value.path().read_text()
            assert 'Forma 3D' in data and '<script' not in data and '<input' not in data
            print('PASS reader and inert archive')
            click('audit');done()
            modal.locator('textarea').fill('Заголовок: Мастерская\nПоле: Поиск материалов\nКнопка: Найти\nТекст: GLB')
            modal.locator('button.wt-action').click();done()
            expect(modal.locator('.wt-count .wt-fail strong')).to_have_text('1')
            shot('audit')
            with page.expect_download() as file:modal.get_by_text('Скачать отчёт TXT').click()
            assert 'fail' in file.value.path().read_text()
            for width in (390,320):
                page.set_viewport_size({'width':width,'height':820})
                fits()
                if width==390:shot('mobile-audit')
            click('close')
            page.set_viewport_size({'width':390,'height':844})
            shot('mobile-tools')
            click('watch')
            modal.get_by_label('Что отслеживать').select_option('prices')
            css=modal.locator('input');css.fill('.nothing')
            modal.get_by_text('Предпросмотр').click()
            expect(modal.locator('.wt-error')).to_contain_text('не найден')
            css.fill('.price');modal.get_by_text('Предпросмотр').click();done()
            expect(modal.locator('pre')).to_contain_text('980 ₽')
            shot('mobile-watch')
            page.set_viewport_size({'width':1410,'height':980})
            shot('watch')
            key,addr=page.evaluate('[current.id,current.screen.url]')
            url=base+'api/jobs/'+key+'/web-tools'
            def post(**data):return page.request.post(url,headers={'X-Mango':'1'},data=data)
            assert post(action='read',page='https://example.com/').status==400
            assert post(action='watch',page=addr,mode='prices',revision='bad').status==400
            modal.get_by_text('Включить наблюдение').click()
            page.wait_for_selector('[data-watch-history]')
            mid=page.locator('[data-watch-history]').get_attribute('data-watch-history')
            deadline=time.monotonic()+30
            while True:
                m=page.evaluate("async id=>await api('monitors/'+id)",mid)
                if not m['running']:break
                assert time.monotonic()<deadline,m
                page.wait_for_timeout(250)
            assert m['status']=='Без изменений',m
            page.click('[data-watch-history]');done()
            expect(modal.locator('pre').first).to_have_text('980 ₽')
            click('close')
            status=page.evaluate("async id=>(await api('monitors/'+id)).status",mid)
            assert status=='Без изменений',status
            page.click('[data-a=pause]')
            page.wait_for_selector('[data-a=resume]')
            # Removing a job leaves the independent watch snapshot and schedule intact.
            result_button=page.locator('#watch [data-a=job]')
            expect(result_button).to_have_count(1)
            page.evaluate('''async id=>{await api('jobs/'+id,null,'DELETE');await go('monitor')}''',m['job'])
            expect(result_button).to_have_count(0)
            page.click('[data-watch-history]');done()
            expect(modal).to_contain_text('Последняя успешная проверка')
            expect(modal.locator('pre').first).to_have_text('980 ₽')
            click('close')
            print('PASS mobile, checks, watch, scheduled capture, mismatch rejection and pause')
            # The export confirmation has a user action. No subscription or remote service.
            page.evaluate('''state.monitors.push({config:{urls:['https://example.org/a','https://example.org/a']}})''')
            with page.expect_download() as file:page.click('[data-watch-export]')
            assert file.value.path().read_text()=='https://example.org/a\n'
            page.evaluate("go('browser')")
            page.wait_for_selector('[data-br=demo]')
            page.click('[data-br=demo]')
            expect(page.locator('.wt-tray')).to_be_visible(timeout=30000)
            click('read');done()
            modal.get_by_text('В ИИ-центр').click()
            expect(page.locator('#b10-q')).to_have_value('Кратко перескажи статью')
            assert 'Forma 3D' in page.locator('#b10-text').input_value()
            print('PASS local URL list export and article draft')

            page.wait_for_selector('#brain10 .b-tabs')
            page.locator('.b-tabs').get_by_text('Навыки',exact=True).click()
            page.locator('button.wt-catalog').click()
            expect(modal.locator('.wt-ref')).to_have_count(24)
            expect(modal.get_by_text('К импорту')).to_have_count(19)
            shot('catalog')
            assert modal.locator('input').bounding_box()['height']<=50
            page.set_viewport_size({'width':320,'height':766})
            modal.locator('input').fill('JSON-LD')
            expect(modal.locator('.wt-ref')).to_have_count(1)
            shot('mobile-catalog')
            modal.get_by_text('К импорту').first.click()
            assert page.locator('[data-h=url]').input_value().endswith('/schema/SKILL.md')
            assert not errors,errors
            print('PASS 24 sources, 19 compatible, review without download, no external web requests')
        except Exception:
            print(errors, page.locator('main').inner_text()[:900])
            page.screenshot(path=shots/'web-error.png')
            raise
        finally:
            browser.close()

if __name__=='__main__':run()
