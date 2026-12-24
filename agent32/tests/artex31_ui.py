"""Offline UI and real loopback TLS. Fake phone only."""
from pathlib import Path
import sys,threading,os
from unittest.mock import patch
from types import SimpleNamespace
sys.path[:0]=[str(Path(__file__).resolve().parents[1]),str(Path(__file__).resolve().parent)]
from control28_test import send,allow_test,lan,host,launch
from playwright.sync_api import sync_playwright,expect

home=Path(os.getenv('D','.'))
none=SimpleNamespace(close=lambda:None)
with patch.object(lan,'private',allow_test),patch.object(host,'interfaces',lambda:['127.0.0.1']),launch.server(0,none,none) as web,sync_playwright() as pw:
    threading.Thread(target=web.serve_forever,daemon=True).start()
    ctr=web.control28.center
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium',headless=True)
    p=browser.new_page(viewport={'width':1366,'height':896})
    p.set_default_timeout(4500)
    errors=[]
    p.on('pageerror',lambda err:errors.append(str(err)))
    p.on('console',lambda m: print(m.type,m.text[:160]) if m.type=='error' else None)
    origin="http://"+web.authority
    def block(r):
        if r.request.url.startswith((origin+'/', 'blob:', 'data:')):return r.continue_()
        errors.append(r.request.url);r.abort()
    p.route('**/*',block)
    root=origin+host.BASE
    ui=p.locator
    def run(mode,query):
        ui('[data-mode="'+mode+'"]').click()
        ui('#task').fill(query)
        ui('#go').click()
    def unchanged():
        expect(ui('#formats')).to_be_hidden()
    try:
        p.goto(root+'artex.html')
        run('guide','Где кнопка поиска?')
        expect(ui('#ring')).to_be_visible()
        expect(ui('#answer')).to_contain_text('Поиск')
        run('guide','Показать форматы')
        expect(ui('#ring')).to_be_visible()
        unchanged()
        p.screenshot(path=str(home/'Artex.png'),full_page=True)
        p.set_viewport_size({'width':390,'height':830})
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
        p.screenshot(path=str(home/'Artex-mobile.png'),full_page=True)
        p.set_viewport_size({'width':1366,'height':896})
        run('plan','Показать форматы\nНайди STL')
        expect(ui('#answer')).to_contain_text('2.')
        unchanged()
        run('drive','Показать форматы')
        expect(ui('#confirm')).to_be_visible()
        p.keyboard.press('Escape');p.keyboard.press('Escape')
        expect(ui('#confirm')).to_be_hidden()
        unchanged()
        run('drive','Показать форматы')
        ui('#expand').evaluate("e=>e.textContent='Другая цель'")
        ui('#yes').click()
        expect(ui('#answer')).to_contain_text('изменился')
        unchanged()
        ui('#sample').click()
        run('drive','Показать форматы\nНайди STL')
        ui('#yes').click()
        expect(ui('#formats')).to_be_visible()
        expect(ui('#query')).to_have_value('')
        ui('#yes').click()
        expect(ui('#query')).to_have_value('STL')
        expect(ui('#doc mark').first).to_be_visible()
        ui('#phone summary').click()
        expect(ui('#ip')).to_have_value('127.0.0.1')
        ui('#pair').click()
        expect(ui('#qr')).to_be_visible()
        peer=list(ctr.peers.values())[-1]
        status,d=send(peer.receiver,dict(op='join',token=peer.invite,name='Test',approved=True,code='123456',scopes=['assist']))
        assert status==200
        ui('#code').fill('123456')
        ui('#allow').click()
        expect(ui('#linkInfo')).to_contain_text('подключено')
        def dev(op,**kw):
            status,r=send(peer.receiver,dict(op=op,token=d['token'],**kw))
            assert status==200,(status,r)
            return r
        a=dev('status')['assist']
        dev('assist-send',approved=True,serial=a['serial'],text='Найди OBJ',mode='background')
        expect(ui('#confirm')).to_be_visible()
        expect(ui('#query')).to_have_value('STL')
        ui('#remote').click()
        expect(ui('#answer')).to_contain_text('на телефоне')
        a=dev('status')['assist']
        dev('assist-yes',approved=True,id=a['id'],serial=a['serial'])
        expect(ui('#query')).to_have_value('OBJ')
        expect(ui('#confirm')).to_be_hidden()
        run('drive','Найди ABC')
        ui('#remote').click()
        expect(ui('#answer')).to_contain_text('на телефоне')
        dev('assist-stop')
        expect(ui('#confirm')).to_be_hidden()
        expect(ui('#query')).to_have_value('OBJ')
        ui('#unlink').click()
        ui('#file').set_input_files(dict(name='note.md',mimeType='text/plain',buffer=b'Offline 31 <script>alert(1)</script>'))
        expect(ui('#doc')).to_contain_text('Offline 31')
        assert not ui('#doc script').count()
        for name in ('', 'service.html','devices.html'):
            p.goto(root+name)
            expect(ui('mango-artex')).to_have_count(1)
            p.keyboard.press('Alt+Shift+A')
            expect(ui('#task')).to_be_visible()
        assert not errors,errors
        print('Artex OK. Guide, plan, stale/abort, drive, background, TLS, file and three host pages')
    finally:
        print('Errors',errors,'answer',ui('mango-artex #answer').all_inner_texts())
        p.screenshot(path=str(home/'last.png'),full_page=True)
        browser.close();web.shutdown()
