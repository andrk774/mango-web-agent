"""Isolated loopback replay. Java TLS client, ZXing QR decoder, APK UI with Android JS shim."""
from pathlib import Path
import contextlib
import shutil,os,sys,tempfile,threading,secrets,socket,zipfile,json,base64,subprocess,hashlib
from playwright.sync_api import sync_playwright,expect
q=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(q/'app'))
from server import Workshop,Project,serve,dump
from replica import transport,QR
os.environ.pop('MANGO_DEVICE_ONLY',None)
failed=[];outside=[];stage='start';link={}
def phase(s):
    global stage
    stage=s;print('stage',s,flush=True)
lost=set()
def native(d):
    j.stdin.write(base64.b64encode(dump(d))+b'\n');j.stdin.flush()
    line=j.stdout.readline().strip()
    if not line:raise AssertionError('MailCore stopped')
    return json.loads(base64.b64decode(line))
def bridge(d):
    v=native(d)
    for key in ('send','ack'):
        if d.get(key) and key not in lost and 'error' not in v:
            lost.add(key);return dict(error='Соединение прервано')
    return v
def fits(p):
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
def page(width=1260):
    p=b.new_page(viewport=dict(width=width,height=840),locale='ru',service_workers='block')
    p.set_default_timeout(6500)
    def guard(r):
        url=r.request.url
        if url.startswith((host+'/','data:','blob:')):r.continue_()
        elif url.startswith('https://post.mango.invalid/'):
            f=url.rsplit('/',1)[1]
            if f=='favicon.ico':return r.fulfill(status=204)
            r.fulfill(body=apk.read('assets/'+f),content_type={'html':'text/html; charset=utf-8','js':'text/javascript','css':'text/css'}[f.split('.')[-1]])
        else:outside.append(True);r.abort()
    p.route('**/*',guard)
    p.on('pageerror',lambda e:failed.append(type(e).__name__))
    return p
with tempfile.TemporaryDirectory() as td,sync_playwright() as pw,zipfile.ZipFile(sys.argv[1]) as release, contextlib.ExitStack() as stack:
    apk=stack.enter_context(zipfile.ZipFile(sys.argv[2])) if len(sys.argv)>2 else release
    root=Path(td);os.environ['MANGO36_HOME']=str(root/'accounts')
    a=Workshop(Project(Path(shutil.copytree(q/'demo',root/'Мастерская'))))
    h=serve(a);threading.Thread(target=h.serve_forever,daemon=True).start();host='http://'+h.host
    j=subprocess.Popen(['java','app.mango.bridge.MailHarness',str(root),secrets.token_hex(32)],stdin=subprocess.PIPE,stdout=subprocess.PIPE)
    b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),args=['--disable-dev-shm-usage','--no-sandbox'])
    p=page()
    try:
        phase('login')
        p.goto(host+'/deck367.html#'+a.key)
        password=secrets.token_urlsafe(32)
        p.fill('#user','Алексей');p.fill('#password',password);p.click('#login')
        p.click('#logout');p.fill('#password',password);p.click('#login');p.click('#lan')
        with socket.socket() as sock:sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
        p.fill('#ip','127.0.0.1');p.fill('#port',str(port));p.click('#start')
        phase('multiple-tabs')
        other=page()
        other.goto(host+'/deck367.html#'+a.key)
        p.click('#issue');p.wait_for_selector('#qrImg')
        other.click('#issue');other.wait_for_selector('#qrImg')
        expect(p.locator('#ticket')).to_be_hidden()
        other.click('#discard')
        expect(other.locator('#ticket')).to_be_hidden()
        other.close()
        phase('QR')
        p.click('#issue');p.wait_for_selector('#qrImg')
        img=p.locator('#qrImg').evaluate('v=>v.src.split(",")[1]')
        raw=subprocess.check_output(['java','-Djava.awt.headless=true','Decode367'],input=base64.b64decode(img)).decode()
        assert 'error' in native(dict(op='validate',qr=raw))
        assert native(dict(op='validate',qr=raw.replace('127.0.0.1','192.168.1.21'))).get('valid')
        assert 'error' in native(dict(op='validate',qr=raw.replace('127.0.0.1','1.1.1.1')))
        assert 'error' in native(dict(op='join',qr=raw.replace(raw.split('/')[5],'0'*64)))
        m=page(390)
        m.expose_function('androidRequest',bridge)
        import library371
        m.add_init_script("window.MangoPost={request:(i,s)=>androidRequest(JSON.parse(s)).then(v=>receive(i,v))}")
        m.on('dialog',lambda d:d.accept())
        m.goto('https://post.mango.invalid/index.html')
        m.wait_for_selector('#rows:not(:empty)');expect(m.locator('#leave')).to_be_hidden()
        expect(m.locator('#scan')).to_be_visible()
        m.evaluate('v=>scanned(v)',raw);expect(m.locator('#leave')).to_be_visible();expect(m.locator('#scan')).to_be_hidden()
        expect(m.locator('#status')).to_contain_text('Разрешите')
        assert 'error' in bridge(dict(op='exchange',generation=0,probe=True))
        expect(p.locator('#caps button')).to_have_count(1,timeout=9000)
        p.click('[data-cap=mail]')
        expect(p.locator('[data-cap=mail]')).to_have_attribute('aria-pressed','true')
        m.evaluate('sync()');expect(m.locator('#status')).to_contain_text('На связи',timeout=12000)
        w=page();w.goto(host+'/hub37.html#'+a.key);w.click('[data-page=inbox]')
        expect(w.locator('#pRead')).to_contain_text('Локальная почта')
        phase('draft')
        expect(m.locator('#pc option:checked')).to_contain_text('Алексей')
        # The 4.5 s auto-sync may recover before Playwright reads the current status.
        # Observe transitions rather than racing the timer. Leave automatic retries enabled.
        m.evaluate("""() => {
            const status = document.getElementById('status');
            let receiptLosses = 0;
            new MutationObserver(() => {
                if (status.textContent.includes('прервано')) status.dataset.receiptLosses = ++receiptLosses;
            }).observe(status, {childList:true, characterData:true, subtree:true});
        }""")
        m.click('#new');m.fill('#subject','План выпуска');m.fill('#body','Первое письмо');m.click('#save')
        expect(m.locator('#rows')).to_contain_text('Первое письмо')
        m.locator('#rows button').first.click()
        m.click('#send')
        expect(m.locator('#status')).to_have_attribute('data-receipt-losses','1',timeout=12000)
        assert lost == {'send'}
        phase('lost receipt')
        m.evaluate('sync()');expect(m.locator('#rows')).to_contain_text('Доставлено',timeout=12000)
        expect(w.locator('#pRead')).to_contain_text('Первое письмо',timeout=10000)
        assert len(library371.storage(a.hub37.root)['mail'])==1
        w.locator('#pRead button',has_text='Ответить').click()
        assert w.input_value('#pDest')
        w.fill('#pFrom','Команда Mango');w.fill('#pBody','Ответ с ПК. Макет согласован, можно готовить выпуск. Спасибо за проверку!');w.click('#pSend')
        expect(w.locator('#pList')).to_contain_text('Ожидает')
        phase('receive and lost confirmation')
        m.click('#in');m.evaluate('sync()');expect(m.locator('#rows')).to_contain_text('Ответ с ПК',timeout=12000)
        m.evaluate('sync()');expect(m.locator('#status')).to_have_attribute('data-receipt-losses','2',timeout=10000)
        assert lost == {'send', 'ack'}
        m.evaluate('sync()');expect(m.locator('#status')).to_contain_text('На связи',timeout=10000)
        saved=native(dict(op='load'));assert 'error' in native(dict(op='save',version=0,data={}))
        assert not saved['data']['acks'] and len(saved['data']['rows'])==3 and len(lost)==2
        assert [x['state'] for x in library371.storage(a.hub37.root)['mail']]==['sent','draft','in']
        fits(m);fits(w);fits(p)
        for width in [320,360,430,390]:
            m.set_viewport_size(dict(width=width,height=844));fits(m)
        shots=Path(os.environ.get('X',td))
        m.screenshot(path=shots/'Phone.png')
        w.screenshot(path=shots/'Delivery.png',style='#alert{visibility:hidden!important}')
        gen=bridge(dict(op='status'))['generation']['mail']
        p.click('[data-cap=mail]');expect(p.locator('[data-cap=mail]')).to_have_attribute('aria-pressed','false')
        assert 'error' in bridge(dict(op='exchange',generation=gen,probe=True))
        native(dict(op='restart'));m.reload();expect(m.locator('#rows')).to_contain_text('Ответ с ПК')
        if apk is not release:
            expect(m.locator('#openGuard')).to_be_visible()
            assert not m.evaluate('!!window.MangoDesk378')
            before=native(dict(op='load'))['data']
            assert len(before['rows'])==3
            m.click('#openGuard')
            m.set_input_files("[data-g=files]",dict(name="retained.txt",mimeType="text/plain",buffer=b"test"))
            m.click('[data-g=isolate]')
            expect(m.locator('.g-pane')).to_contain_text('retained.txt')
            m.click('[data-g=close]')
            apk=release
            native(dict(op='restart'))
            assert native(dict(op='load'))['data']==before
            m.reload()
            expect(m.locator('#rows')).to_contain_text('Ответ с ПК')
            assert m.evaluate('!!window.MangoAV377 && !!window.MangoDesk378')
            m.click('#openGuard')
            m.click('[data-g=vault]')
            expect(m.locator('.g-pane')).to_contain_text('retained.txt')
            m.click('[data-g=close]')
            phase('1.7 to 1.8 UI transition with preserved quarantine and three mail rows')
        m.click('#draft');expect(m.locator('#rows')).to_contain_text('Первое письмо')
        if m.locator('#shelf').count():
            m.locator('#rows').get_by_text('В книги',exact=True).first.click()
            expect(m.locator('#progress')).to_contain_text('0 из 1')
            m.get_by_text('Прочитано',exact=True).click()
            expect(m.locator('#progress')).to_contain_text('1 из 1')
            native(dict(op='restart'));m.reload();m.click('#shelf')
            expect(m.locator('#progress')).to_contain_text('1 из 1')
            m.fill('#bookQuery','несовпадение')
            expect(m.locator('#rows')).to_contain_text('Совпадений нет')
            m.fill('#bookQuery','')
            assert m.evaluate('''routeMap(document.createElement("article"),"Mango GeoJSON\\n"+JSON.stringify({type:"Point",coordinates:[37,55]}))''')
            m.click('#draft')
            phase('Android library, offline progress and GeoJSON')
        phase('offline edit, app restart and re-pair')
        m.click('#new');m.fill('#subject','После перезапуска');m.fill('#body','Отправлено без подключения');m.click('#send')
        expect(m.locator('#rows')).to_contain_text('Ждёт связи')
        native(dict(op='restart'));m.reload();m.click('#out');expect(m.locator('#rows')).to_contain_text('Ждёт связи')
        p.click('#logout');w.wait_for_selector('#localLock',timeout=9000)
        expect(w.locator('#pRead')).to_be_hidden()
        p.fill('#password',password);p.click('#login');p.click('#start')
        p.click('#issue');p.wait_for_selector('#qrImg')
        img=p.locator('#qrImg').evaluate('v=>v.src.split(",")[1]')
        code=subprocess.check_output(['java','-Djava.awt.headless=true','Decode367'],input=base64.b64decode(img)).decode()
        m.evaluate('v=>scanned(v)',code)
        expect(m.locator('#status')).to_contain_text('Разрешите')
        p.click('[data-cap=mail]');m.evaluate('sync()')
        expect(m.locator('#status')).to_contain_text('На связи',timeout=12000);m.click('#out')
        expect(m.locator('#rows')).to_contain_text('Доставлено',timeout=9000)
        assert len(library371.storage(a.hub37.root)['mail'])==4
        phase('test letter from delivery panel')
        w.reload();w.wait_for_selector('.card');w.click('[data-page=inbox]');w.on('dialog',lambda d:d.accept())
        w.locator('#pDelivery button').click(timeout=14000)
        expect(w.locator('#pRead')).to_contain_text('Проверка доставки')
        m.click('#in');m.evaluate('sync()')
        expect(m.locator('#rows')).to_contain_text('Проверка доставки',timeout=12000);m.evaluate('sync()')
        expect(w.locator('#pRead')).to_contain_text('Доставлено',timeout=15000)
        m.click('#leave');expect(m.locator('#scan')).to_be_visible();expect(m.locator('#leave')).to_be_hidden()
        phase('separate profiles and local drafts')
        m.select_option('#pc','');expect(m.locator('#rows')).not_to_contain_text('Первое письмо')
        m.click('#new');m.fill('#subject','Локальный');m.fill('#body','Только на телефоне');m.click('#save')
        expect(m.locator('#rows')).to_contain_text('Только на телефоне')
        m.select_option('#pc',index=0);m.click('#draft')
        expect(m.locator('#rows')).to_contain_text('Первое письмо')
        expect(m.locator('#rows')).not_to_contain_text('Только на телефоне')
        assert not failed and not outside,(failed,outside)
        print('PASS Mango Post, QR / Java TLS / permissions / retry / receipts / offline draft / web UI')
    finally:
        b.close();j.stdin.close();j.wait(timeout=5);a.sync.stop(True);h.shutdown();h.server_close()
