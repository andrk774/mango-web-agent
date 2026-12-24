from pathlib import Path
import sys,os,tempfile,shutil,threading,json,secrets
from playwright.sync_api import sync_playwright
q=Path(__file__).resolve().parents[1];sys.path.insert(0,str(q/'app'))
from server import *
with tempfile.TemporaryDirectory() as td,sync_playwright() as pw:
    os.environ['MANGO36_HOME']=td+'/profile'
    a=Workshop(Project(Path(shutil.copytree(q/'demo',td+'/work'))))
    a.sync.command(dict(op='register',name='QA',password=secrets.token_hex(16),create=True))
    h=serve(a);threading.Thread(target=h.serve_forever,daemon=True).start()
    origin='http://'+h.host
    b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--disable-gpu'])
    p=b.new_page(locale='ru');p.set_default_timeout(11000)
    errors=[];outside=[]
    p.context.on('pageerror',lambda e:errors.append(str(e)))
    p.context.on('console',lambda c:print(c.text[:250],flush=True) if c.type=='error' else None)
    p.context.on('request',lambda r:outside.append(r.url[:40]) if r.url.startswith('http') and not r.url.startswith(origin+'/') else None)
    def click(w,name):w.get_by_role('button',name=name,exact=True).first.click()
    def editor(app):
        with p.expect_popup() as popup:click(p,'Открыть '+app)
        w=popup.value;w.set_default_timeout(10500)
        w.on('pageerror',lambda e:print('JS',str(e)[:200],flush=True))
        w.locator('#mangoDraft').wait_for()
        print(app,w.locator('#mangoDraft').text_content(),flush=True)
        w.locator('#mangoDraft').filter(has_text='Версия').wait_for()
        assert w.evaluate("!location.hash&&!window.opener&&!sessionStorage.workshop")
        return w
    try:
        p.goto(origin+'/#'+a.key);click(p,'Mango ID');click(p,'Базы приложений')
        def read(app,key):return a.sync.command(dict(op='dbread',app=app,key='draft/'+key))
        r=editor('Review')
        def rename(w,t):
            w.locator('#title').click()
            w.locator('#body input,#body textarea').first.fill(t)
            click(w,'Сохранить')
        rename(r,'Обзор.')
        r.locator('#mangoDraft').filter(has_text='Версия 1').wait_for()
        assert read('Review','annotations')['value']['doc']['name']=='Обзор.'
        s=editor('Review');s.get_by_text('Обзор.',exact=True).first.wait_for()
        rename(s,'Другой заголовок')
        s.locator('#mangoDraft').filter(has_text='Версия 2').wait_for()
        rename(r,'Правки')
        r.locator('#mangoDraft').filter(has_text='Две версии').wait_for()
        assert read('Review','annotations')['value']['doc']['name']=='Другой заголовок'
        assert len(a.sync.command(dict(op='dbinfo'))['conflicts'])==1
        print('Review rename, restore and simultaneous changes OK',flush=True)
        w=editor('Forma')
        l=w.locator('#robotLab')
        print('Forma',w.locator('body').inner_text()[:90],flush=True)
        l.locator('#storageBtn').click();l.locator('#snapshot').click()
        w.locator('#mangoDraft').filter(has_text='Версия 3').wait_for()
        assert read('Forma','recovery')['value']['data']
        x=editor('Forma');x.locator('#robotLab #storageBtn').click()
        x.get_by_text('Снимок от',exact=False).first.wait_for()
        print('Forma snapshot and restore OK')
        a.sync.stop(True)
        s.locator('#mangoDraft').filter(has_text='Доступ закрыт').wait_for()
        assert not errors and not outside,(errors,outside)
        print('Revoked on logout, no external HTTP requests OK')
    finally:
        for w in p.context.pages:
            if w.locator('#mangoDraft').count():print(w.locator('#mangoDraft').inner_text())
        b.close();h.shutdown();h.server_close()
