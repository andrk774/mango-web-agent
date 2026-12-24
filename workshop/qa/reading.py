"""Real Chromium window tabs. The permitted article is a fixed, in-memory fixture."""
from pathlib import Path
import sys,os,tempfile,shutil,threading,json,time
from unittest.mock import patch
from playwright.sync_api import sync_playwright
q=Path(__file__).resolve().parents[1];sys.path.insert(0,str(q/'app'))
from server import *
with tempfile.TemporaryDirectory() as td,sync_playwright() as pw:
    os.environ['MANGO36_HOME']=td+'/profile'
    a=Workshop(Project(Path(shutil.copytree(q/'demo',td+'/work'))))
    h=serve(a);threading.Thread(target=h.serve_forever,daemon=True).start()
    origin='http://'+h.host
    b=pw.chromium.launch(executable_path='/usr/bin/chromium')
    p=b.new_page(locale='ru');p.set_default_timeout(7000);p.on('dialog',lambda d:d.accept())
    def btn(w,n):w.get_by_role('button',name=n,exact=True).click()
    def denied(call):
        try:call()
        except ValueError:return
        raise AssertionError('Unexpected permission')
    def load(u,valid):
        assert u.hostname=='example.org' and valid()
        calls.append(u.path)
        return '<h1>Visible</h1><p>Selection</p><script>leak()</script><form>secret</form><img src="https://other.test/x" /><div hidden><div>first</div>private</div>',True
    try:
        for url in ['https://127.0.0.1/','http://example.org/','https://user:pass@example.org','https://example.org/?token=test','https://a.home/']:
            denied(lambda:readtab.parse(url))
        url='https://example.org/docs'
        denied(lambda:a.reader.issue(url))
        a.reader.public=True
        denied(lambda:a.reader.issue(url))
        a.dispatch(a.key,'mode',dump(dict(lan=True)))
        with patch.object(readtab.socket,'getaddrinfo',return_value=[(0,0,0,0,('192.168.1.30',443))]):
            denied(lambda:readtab.download(readtab.parse(url),lambda:True))
        calls=[];net=[]
        p.context.on('request',lambda r:net.append(r.url) if r.url.startswith('http') and not r.url.startswith(origin+'/') else None)
        with patch.object(readtab,'download',load):
            p.goto(origin+'/#'+a.key)
            btn(p,'Из Review');btn(p,'Разовое чтение сайта')
            p.get_by_placeholder('https://example.org/article').fill(url)
            def openpage():
                with p.expect_popup(timeout=8000) as popup:btn(p,'Разрешить один просмотр')
                tab=popup.value;tab.set_default_timeout(7000)
                tab.get_by_text('Selection',exact=False).first.wait_for()
                assert not tab.evaluate('!!sessionStorage.workshop')
                assert tab.locator('#article').inner_text().strip()=='Visible\n\nSelection'
                return tab
            tab=openpage()
            ticket=next(iter(a.reader.active))
            denied(lambda:a.reader.visit(ticket,'read'))
            tab.locator('#article').select_text();btn(tab,'Взять выделение')
            with tab.expect_download() as dl:btn(tab,'Сохранить заметку')
            doc=json.loads(dl.value.path().read_bytes())
            assert doc['origin']=='https://example.org' and 'Selection' in doc['note']
            tab.close()
            tab=openpage();btn(tab,'Закрыть доступ')
            assert tab.locator('#article').inner_text()==''
            tab.close()
            tab=openpage()
            a.dispatch(a.key,'mode',dump(dict(lan=False)))
            tab.get_by_text('Сеанс закрыт',exact=True).wait_for()
            assert not a.reader.active and not net and calls==['/docs']*3
            print('Dedicated reader in actual Chromium tabs, filtered article, no account, clip, one use, revoke and LAN switch OK')
    finally:b.close();h.shutdown();h.server_close();a.sync.close_event.set()
