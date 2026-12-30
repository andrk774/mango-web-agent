"""Mango file-map regression in a real, isolated hub. Pass an APK for WebView assets too."""
import base64
import json
import os
from pathlib import Path
import sys
import tempfile
import time
from zipfile import ZipFile

from playwright.sync_api import sync_playwright, expect
from ui373 import server
from ui378 import BRIDGE, MOBILE

IMAGE = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=')
MOBILE_MOCK = BRIDGE.replace("else if(m.op==='pick378')", """
else if(m.op==='monitor379') reply={time:Date.now(),cpu:10,diskTotal:300,diskUsed:21,ramTotal:200,ramUsed:54};
else if(m.op==='pick378')""").replace("else if(a==='read'", """
   else if(a==='cachePreview') reply={limited:true,items:[{name:'motion-voice-2.wav',size:3,id:'test'}]};
   else if(a==='cacheClean') {
     if(JSON.stringify(m.request.ids)!=='["test"]')throw Error('Wrong scratch selection');
     window.applied=true; reply={bytes:3,count:1};
   } else if(a==='read'""")


def exercise(browser, root, url, apk=None):
    mobile = bool(apk)
    p = browser.new_page(viewport=dict(width=390, height=844) if mobile else dict(width=1440, height=1000),
                         is_mobile=mobile, has_touch=mobile, service_workers='block', locale='ru-RU')
    p.set_default_timeout(7000)
    errors = []
    p.on('pageerror', lambda err: errors.append(str(err)))
    p.on('response', lambda response: errors.append(response.url) if response.status >= 400 else None)

    def route(r):
        if r.request.url.startswith(('blob:', 'data:')):
            return r.continue_()
        prefix = MOBILE if mobile else url.split('hub37.html')[0]
        if not r.request.url.startswith(prefix):
            errors.append('Unexpected network request')
            return r.abort()
        if not mobile:
            return r.continue_()
        name = r.request.url[len(prefix):]
        mime = {'js':'text/javascript','html':'text/html','css':'text/css'}[name.rsplit('.',1)[1]]
        r.fulfill(body=apk.read('assets/' + name), content_type=mime + '; charset=utf-8')

    p.route('**/*', route)
    if mobile:
        p.add_init_script(MOBILE_MOCK)
    desk = p.locator('#desk378')
    def tab(key):
        return desk.locator('[data-d='+key+']')
    def button(key):
        return desk.locator('[data-space='+key+']')
    def shot(name):
        assert desk.evaluate('e=>e.scrollWidth<=e.clientWidth+1'), 'desktop overflow'
        assert desk.locator('.sp379').evaluate('e=>e.scrollWidth<=e.clientWidth+1'), 'map overflow'
        if os.environ.get('MANGO_SHOTS'):
            if mobile:
                # Leave the top of the viewport for the sticky media controls.
                desk.locator('.sp379').evaluate("e=>{e.scrollIntoView({block:'start'});window.scrollBy(0,-68)}")
            else:
                p.evaluate("document.getElementById('desk378').scrollTop=0;window.scrollTo(0,0)")
            p.wait_for_timeout(220)
            p.screenshot(path=Path(os.environ['MANGO_SHOTS'])/(('android-' if mobile else 'pc-')+name+'.png'),
                         animations='disabled')

    try:
        p.goto(url)
        p.wait_for_function('()=>!!window.MangoSpace379 && !!'+('state' if mobile else 'state37'))
        p.click('#areas [data-area=desk378]' if mobile else '#tabs [data-page=desk378]')
        p.wait_for_selector('#desk378:not([aria-busy]) [data-d=files]')
        if mobile:
            tab('attach').click()
            tab('cancel').click()
        else:
            folder = root / 'Мои файлы'
            folder.mkdir()
            (folder / 'Из папки.txt').write_bytes(b'abcd')
            hub = next((root / 'profiles').rglob('hub37-????????????????????????????????'))
            # Register a single fixture using the previous release's existing grant format.
            (hub / 'desk378-folders.json').write_text(json.dumps({
                'data':{'d'*32:str(folder)}, 'rev':1}), encoding='utf-8')
            tab('reload').click()
        files = [('Объект.png', IMAGE), ('Копия.txt', b'abcd'), ('Расходы.xlsx', b'efgh'),
                 ('Эскиз.jpg', b'bad svg'), ('Договор.pdf', b'q'*20000), ('Документы.zip', b'r'*40000)]
        tab('single').set_input_files([dict(name=n, mimeType='application/octet-stream', buffer=b)
                                        for n,b in files])
        tab('cancel').click()
        tab('space').click()
        expect(desk.locator('.sp-file')).to_have_count(7)
        shot('space')
        button('search').fill('расходЫ')
        expect(desk.locator('.sp-file')).to_have_count(1)
        button('search').fill('')
        button('category').filter(has_text='Фото').click()
        expect(desk.locator('.sp-file')).to_have_count(2)
        button('photo').first.click()
        expect(desk.locator('canvas.sp-photo')).to_be_visible()
        button('close').click()
        button('photo').last.click()
        expect(desk.locator('.sp-detail:visible')).to_contain_text('Не удалось прочитать')
        button('close').click()
        button('folders').select_option('d'*32)
        expect(desk.locator('.sp-file')).to_have_count(1)
        if not mobile:
            button('locks').click()
            expect(desk.locator('.sp-detail:visible')).to_contain_text('Windows')
            button('close').click()
        button('folders').select_option('')
        tab('assistant').click()
        tab('helpSpace').click()
        # Stop before the first asynchronous read completes. Its response must be ignored.
        button('compare').evaluate("""e=>{
            e.click();document.querySelector('[data-space=stop]').click();
        }""")
        expect(desk).to_contain_text('Сравнение остановлено')
        expect(desk.locator('.sp-dups')).to_have_count(0)
        button('compare').click()
        expect(desk.locator('.sp-dups')).to_have_count(1)
        expect(desk.locator('.sp-dups .sp-file')).to_have_count(2)
        expect(desk.locator('.sp-dups')).to_contain_text('Из папки.txt')
        expect(desk.locator('.sp-dups')).to_contain_text('Копия.txt')
        shot('duplicates')
        button('clean').click()
        button('preview').click()
        button('cache').check()
        button('review').first.click()
        button('cancel').click()
        if mobile:
            assert not p.evaluate('!!window.applied')
            expect(desk).to_contain_text('Список неполный')
            p.set_viewport_size({'width':320, 'height':650})
        else:
            assert (root / 'mango-av-1234_a9x/sample.bin').read_bytes() == b'abc'
        button('review').first.click()
        shot('space-review')
        button('confirm').click()
        expect(desk).to_contain_text('Удалено временных файлов · 1')
        if mobile:
            assert p.evaluate('!!window.applied')
        else:
            assert not (root / 'mango-av-1234_a9x/sample.bin').exists()
            assert (folder / 'Из папки.txt').read_bytes() == b'abcd'
        button('ref').first.check()
        button('review').last.click()
        button('confirm').click()
        button('size').click()
        expect(desk.locator('.sp-file')).to_have_count(6)
        assert not errors, errors
        print('PASS', 'APK + simulated bridge' if mobile else 'desktop hub',
              'space, SHA-256 matches, header checks, cleanup preview, cancellation, confirmation, references')
    finally:
        p.close()


def main():
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
        root = Path(tmp).resolve()
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'),
                                     args=['--disable-background-networking'])
        if not os.getenv('MANGO_MOBILE_ONLY'):
            scratch = root / 'mango-av-1234_a9x' / 'sample.bin'
            scratch.parent.mkdir()
            scratch.write_bytes(b'abc')
            stale = time.time()-172800
            for item in (scratch, scratch.parent):
                os.utime(item, (stale, stale))
            project = root / 'Демо'
            project.mkdir()
            # Isolate the server's cache cleanup from all real temporary files.
            os.environ['TMPDIR'] = str(root)
            with server(project, root / 'profiles') as url:
                exercise(browser, root, url)
        if len(sys.argv)>1:
            with ZipFile(sys.argv[1]) as apk:
                exercise(browser, root, MOBILE + 'index.html', apk)
        browser.close()


if __name__ == '__main__':
    main()
