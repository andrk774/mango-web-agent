"""Exercise real loopback host and packaged Android assets with synthetic local data."""
import io
import json
import os
from pathlib import Path
import sys
import tempfile
from zipfile import ZipFile

from playwright.sync_api import expect, sync_playwright
from ui373 import server
from ui_android380 import BASE, SHIM


def exercise(browser, url, shots, apk=None):
    mobile = apk is not None
    page = browser.new_page(viewport={'width':390 if mobile else 1280, 'height':1000},
                            locale='ru-RU', is_mobile=mobile, has_touch=mobile, service_workers='block')
    page.set_default_timeout(9000)
    errors = []
    page.on('dialog', lambda d:d.accept())
    page.on('pageerror', lambda e:errors.append(str(e)))

    def route(r):
        target=r.request.url
        if target.startswith(('blob:', 'data:')):
            return r.continue_()
        if not target.startswith(BASE if mobile else url.split('hub37')[0]):
            errors.append('nonlocal request')
            return r.abort()
        if not mobile:
            return r.continue_()
        name=target[len(BASE):]
        mime={'js':'text/javascript','css':'text/css','html':'text/html'}[name.rsplit('.',1)[1]]
        r.fulfill(body=apk.read('assets/'+name),content_type=mime+';charset=utf-8')
    page.route('**/*',route)
    if mobile:
        page.add_init_script(SHIM.replace("window.pending380=i;", """
            setTimeout(()=>receive(i,{checks:[{id:'signer',label:'Подпись пакета',ok:true,
              detail:'Имитация ответа Android'}],permissions:[{label:'Камера для QR',granted:false}]}),2);""")+
        """Object.assign(window.MangoPost,{
             avRun(n,op){
              setTimeout(()=>MangoAV377.receive(n,{ready:true,databases:[],reason:'Тест интерфейса'}),1);
              return true
             },
             guardStart(){window.output380='';return true},
             guardChunk(data){output380+=atob(data);return true},
             guardFinish(){setTimeout(()=>guardExportDone376(1),1);return true}
           })""")
    response=page.goto(url)
    if mobile:
        expect(page.locator('#rows')).to_contain_text('Сохранено')
    else:
        assert response.headers['x-frame-options']=='DENY'
        assert response.headers['cross-origin-resource-policy']=='same-origin'
        page.wait_for_function('()=>!!state37')
    panel=page.locator('#guard376')
    def idle():
        page.wait_for_selector('#guard376:not([aria-busy])',state='attached')
    def selector(name):
        return panel.locator('[data-g="'+name+'"]')
    def go(name):
        selector(name).first.click()
        idle()
    def send(key,name,data):
        selector(key).set_input_files(dict(name=name,mimeType='application/octet-stream',buffer=data))
        idle()
    def download(key):
        if mobile:
            go(key)
            return bytes(page.evaluate('Array.from(output380,c=>c.charCodeAt(0))'))
        with page.expect_download() as out:
            go(key)
        return out.value.path().read_bytes()
    try:
        page.click('#openGuard' if mobile else '#home [data-protect]')
        idle()
        go('security')
        expect(panel.locator('[data-check=import] .s380-ok')).to_have_count(1)
        expect(panel.locator('[data-check=context] .s380-ok')).to_have_count(1)
        expect(panel.locator('[data-check=signer]' if mobile else '[data-check=storage]')).to_be_visible()
        for width in (320,360,390,710,730,768,1024,1280):
            page.set_viewport_size({'width':width,'height':980})
            assert panel.evaluate('g=>g.scrollWidth<=g.clientWidth+1'),width
        page.set_viewport_size({'width':390 if mobile else 1280,'height':1050})
        panel.evaluate('g=>g.scrollTop=0')
        page.screenshot(path=shots/('mobile-security.png' if mobile else 'pc-security.png'),animations='disabled')
        if not mobile:
            go('access-model')
            go('access-web')
            go('recheck380')
            for key in ('model','web'):
                expect(selector('access-'+key)).to_have_attribute('aria-checked','false')
                go('access-'+key)
                expect(selector('access-'+key)).to_have_attribute('aria-checked','true')
        send('inspect380','info.json',b'{"<b>label</b>":"confidential"}')
        result=panel.locator('.s380-result')
        expect(result).to_contain_text('<b>label</b>')
        expect(result).not_to_contain_text('confidential')
        send('inspect380','invoice.pdf',b'%PDF-1.7\n%%EOF')
        expect(result).to_contain_text('1.7')
        send('inspect380','invalid.json',b'{"x":1,"x":2}')
        expect(panel.locator('.g-error')).to_be_visible()
        go('rules')
        send('rulesFile','first.json',b'{"name":"Rules A","domains":["alpha.example"]}')
        expect(panel).to_contain_text('Rules A')
        go('security')
        data=download('saveRules380')
        assert set(json.loads(data))=={'format','data','sha256'}
        go('rules')
        send('rulesFile','second.json',b'{"name":"Rules B","domains":["beta.example"]}')
        go('security')
        send('restore380','changed.json',json.dumps(dict(json.loads(data),sha256='0'*64)).encode())
        expect(panel.locator('.g-error')).to_contain_text('не изменены')
        send('restore380','copy.json',data)
        expect(panel.locator('.g-msg')).to_contain_text('Правила восстановлены')
        go('rules')
        expect(panel).to_contain_text('Rules A')
        go('security')
        go('undo380')
        go('rules')
        expect(panel).to_contain_text('Rules B')
        go('projects')
        send('backupFiles','notes.txt',b'notes 380')
        archive=download('restore')
        with ZipFile(io.BytesIO(archive)) as z:
            assert z.read('files/notes.txt')==b'notes 380'
        go('security')
        send('recover380','broken.zip',archive[:-25])
        expect(panel.locator('.g-error')).to_be_visible()
        send('recover380','backup.zip',archive)
        expect(panel).to_contain_text('Восстановлено')
        expect(selector('restore')).to_have_count(2)
        go('journal')
        expect(panel).to_contain_text('Восстановлена подборка')
        expect(panel).not_to_contain_text('alpha.example')
        expect(panel).not_to_contain_text('confidential')
        assert not errors,errors
        print('PASS', 'APK resources + mock bridge' if mobile else 'desktop server',
              'checks, permissions, preview, damaged copy rejected, restore, undo, separate ZIP, privacy')
    except Exception:
        print(errors, panel.locator('.g-msg').all_text_contents(),flush=True)
        page.screenshot(path=shots/'failure380.png')
        raise
    finally:
        page.close()


def run():
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
        root=Path(tmp)
        shots=Path(os.getenv('MANGO_SHOTS',tmp))
        work=root/'Проект'
        work.mkdir()
        browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),
                                   args=['--disable-background-networking'])
        try:
            with server(work,root/'profile') as url:
                exercise(browser,url,shots)
            if len(sys.argv)>1:
                with ZipFile(sys.argv[1]) as apk:
                    exercise(browser,BASE+'index.html',shots,apk)
        finally:
            browser.close()


if __name__=='__main__':
    run()
