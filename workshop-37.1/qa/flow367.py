"""Isolated loopback replay. Java TLS client, ZXing QR decoder, APK UI with Android JS shim."""
from pathlib import Path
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
def wire(c,payload):
    line=' '.join([str(c['port']),c['pin'],c['token'],base64.b64encode(dump(payload)).decode()])+'\n'
    j.stdin.write(line.encode());j.stdin.flush()
    out=j.stdout.readline().strip()
    if out==b'FAILED':return {'error':'TLS'}
    return json.loads(base64.b64decode(out))
def bridge(d):
    kind=d['action']
    if kind=='deskResume':return {}
    if kind=='deskJoin':
        ip,port,pin,token=QR.fullmatch(d['code']).groups()
        assert ip=='127.0.0.1'
        link.update(ip=ip,port=int(port),pin=pin,token=token)
        v=wire(link,dict(op='deckJoin'))
        assert 'token' in v
        assert 'error' in wire(link,dict(op='deckJoin'))
        link.update(device=v['device'],token=v['token'])
        return dict(label=v['label'])
    assert kind=='deskSend'
    return wire(link,dict(d['request'],op='deck',device=link['device']))
def fits(p):
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
def page(width=1260):
    p=b.new_page(viewport=dict(width=width,height=840),locale='ru',service_workers='block')
    p.set_default_timeout(6500)
    def guard(r):
        url=r.request.url
        if url.startswith((host+'/','data:','blob:')):r.continue_()
        elif url.startswith('https://workshop.mango.invalid/'):
            f=url.rsplit('/',1)[1]
            if f=='favicon.ico':return r.fulfill(status=204)
            r.fulfill(body=apk.read('assets/workshop/'+f),content_type={'html':'text/html; charset=utf-8','js':'text/javascript','css':'text/css'}[f.split('.')[-1]])
        else:outside.append(True);r.abort()
    p.route('**/*',guard)
    p.on('pageerror',lambda e:failed.append(type(e).__name__))
    return p
with tempfile.TemporaryDirectory() as td,sync_playwright() as pw,zipfile.ZipFile(sys.argv[1]) as apk:
    root=Path(td);os.environ['MANGO36_HOME']=str(root/'accounts')
    a=Workshop(Project(Path(shutil.copytree(q/'demo',root/'work'))))
    h=serve(a);threading.Thread(target=h.serve_forever,daemon=True).start();host='http://'+h.host
    j=subprocess.Popen(['java','app.mango.bridge.BridgeTransport'],stdin=subprocess.PIPE,stdout=subprocess.PIPE)
    b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),args=['--disable-dev-shm-usage','--no-sandbox'])
    p=page()
    try:
        phase('login')
        p.goto(host+'/deck367.html#'+a.key)
        password=secrets.token_urlsafe(32)
        p.fill('#user','Local QA');p.fill('#password',password);p.click('#login')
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
        m=page(390)
        m.expose_function('androidRequest',bridge)
        m.add_init_script("window.MangoNative={request:(i,s)=>androidRequest(JSON.parse(s)).then(v=>nativeResult(i,v))}")
        m.goto('https://workshop.mango.invalid/deck367.html')
        m.evaluate('v=>onScan(v)',raw)
        p.wait_for_selector('#caps button')
        expect(p.locator('#ticket')).to_be_hidden()
        assert 'error' in wire(link,dict(op='sync'))
        assert 'error' in wire(link,dict(op='deck',action='put',cap='clip',device=link['device'],value='x'))
        assert wire(dict(link,pin='0'*64),dict(op='deck'))=={'error':'TLS'}
        phase('permissions')
        for cap in ('file','clip','input'):p.click('[data-cap="'+cap+'"]')
        m.wait_for_selector('#text')
        m.fill('#text','Проверка ✓');m.click('#push');p.click('#pull')
        expect(p.locator('#text')).to_have_value('Проверка ✓')
        m.locator('#pad').press('ArrowRight')
        for _ in range(55):
            if p.evaluate("pointer.x===540"):break
            p.wait_for_timeout(100)
        else:raise AssertionError("pointer")
        fits(m);fits(p)
        phase('torrent-approval')
        p.click('[data-cap=torrent]')
        m.wait_for_selector('#btLink')
        m.fill('#btLink','magnet:?xt=urn:btih:'+'a'*40)
        m.click('#btAdd')
        expect(m.locator('#btList')).to_contain_text('Подтвердите на ПК',timeout=9500)
        fits(m)
        epoch=m.evaluate('stamp("torrent")')
        d=dict(op='deck',device=link['device'],action='torrent',cap='torrent',generation=epoch)
        assert 'error' in wire(link,dict(d,task=dict(op='resume',id='a'*40,approve=True)))
        import torrent37
        eng=torrent37.instance(a)
        eng.command(dict(op='resume',id='a'*40,approve=True))
        eng.command(dict(op='pause',id='a'*40))
        eng.start('127.0.0.1')
        src=root/'bridge.bin';sample=secrets.token_bytes(1200001);src.write_bytes(sample)
        with eng.lock:key=eng.register({},source=(torrent37.create_meta(src,src.name),src))['id']
        expect(m.locator('#btList')).to_contain_text('Раздача',timeout=10000)
        m.locator('#btList button').filter(has_text='Файлы').click()
        expect(m.locator('#btList')).to_contain_text('Сохранить на телефон')
        eng.command(dict(op='disable'))
        blocks=bytearray()
        while len(blocks)<len(sample):
            task=dict(op='read',id=key,index=0,offset=len(blocks))
            assert 'error' in wire(link,dict(d,task=task))
            packet=wire(link,dict(d,task=task,fileGeneration=m.evaluate('stamp("file")')))
            data=base64.b64decode(packet['body']);assert hashlib.sha256(data).hexdigest()==packet['hash']
            blocks.extend(data)
        assert bytes(blocks)==sample
        p.click('[data-cap=torrent]')
        expect(m.locator('#btLink')).to_be_hidden()
        assert 'error' in wire(link,dict(d,task=dict(op='state')))
        eng.command(dict(op='disable'))
        phase('withdraw')
        p.fill('#text','A');p.click('#push');expect(m.locator('#pull')).to_be_enabled()
        p.click('#withdrawClip');expect(m.locator('#pull')).to_be_disabled()
        with p.expect_file_chooser() as picker:p.click('#sendFile')
        picker.value.set_files(dict(name='cancel.bin',mimeType='application/octet-stream',buffer=b'123'))
        m.click('#fetchFile')
        expect(m.locator('#receive')).to_be_visible()
        p.click('#withdrawFile')
        expect(m.locator('#receive')).to_be_hidden()
        assert not m.locator('#filename').text_content()
        phase('permission-cycle')
        m.fill('#text','Очистить это поле при смене прав')
        for expected in ('false','true'):
            p.click('[data-cap=clip]')
            expect(p.locator('[data-cap=clip]')).to_have_attribute('aria-pressed',expected)
        expect(m.locator('#text')).to_have_value('')
        phase('hash-roundtrip')
        p.click('#test');m.click('#fetchFile');m.click('#echo');p.click('#fetchFile')
        expect(p.locator('#step')).to_have_text('4 / 5')
        p.click('#done')
        data=secrets.token_bytes(24576)
        with m.expect_file_chooser() as pick:m.click('#sendFile')
        pick.value.set_files(dict(name='test.bin',mimeType='application/octet-stream',buffer=data))
        p.click('#fetchFile')
        expect(p.locator('#filename')).to_contain_text(hashlib.sha256(data).hexdigest())
        with p.expect_download() as dl:p.click('#saveFile')
        assert dl.value.path().read_bytes()==data
        fits(m);fits(p)
        phase('approve-team')
        dashboard=page()
        dashboard.goto(host+'/hub37.html#'+a.key)
        dashboard.click('[data-page="team"]')
        dashboard.select_option('#mobile',value=link['device'])
        dashboard.fill('#query','Проверка запуска')
        dashboard.fill('#material','Задача для локального теста')
        dashboard.select_option('#kind',value='doc')
        dashboard.click('#add')
        expect(dashboard.locator('#jobs')).to_contain_text('ожидает телефон')
        m.click('#pull')
        expect(m.locator('#text')).to_have_value(__import__('re').compile('.*ДА [a-f0-9]{12}.*',__import__('re').S))
        answer=m.input_value('#text').split('ДА ')[1].split()[0]
        m.fill('#text','ДА '+answer)
        m.click('#push')
        expect(dashboard.locator('#jobs')).to_contain_text('готово',timeout=11000)
        dashboard.close()
        phase('revoke')
        p.click('#revoke')
        expect(p.locator('#step')).to_have_text('5 / 5')
        assert 'error' in wire(link,dict(op='deck',action='status',device=link['device']))
        assert link['token'] not in p.inner_text('#history') and 'Проверка ✓' not in p.inner_text('#history')
        expect(m.locator('#scan')).to_be_visible()
        p.click('#off')
        phase('tasks')
        p.goto(host+'/lab367.html');p.check('#save')
        for kind,key in [('chat','SHA-256'),('doc','Сроки'),('code','TODO')]:
            p.click('[data-key='+kind+']');p.click('#example');p.click('#submit')
            expect(p.locator('#jobs pre').first).to_contain_text(key)
        expect(p.locator('#past details')).to_have_count(3)
        p.reload();expect(p.locator('#past details')).to_have_count(3)
        p.set_viewport_size(dict(width=360,height=810));fits(p)
        phase('history-recovery')
        from tasks367 import path
        store=path(a,a.sync.profile.active)
        store.write_text('{')
        p.reload()
        expect(p.locator('#past')).to_contain_text('История недоступна')
        expect(p.locator('#save')).to_be_disabled()
        p.click('#example');p.click('#submit')
        expect(p.locator('#jobs pre').first).to_contain_text('SHA-256')
        assert store.read_text()=='{'
        phase('gallery')
        for x,url in [(p,host+'/gallery367.html'),(m,'https://workshop.mango.invalid/gallery367.html')]:
            x.goto(url)
            x.locator('#sample button').first.click()
            expect(x.locator('#badge')).to_have_text('Ошибка')
            x.fill('#value','Alpha');x.locator('#sample button').first.click();x.locator('#feedback button').click()
            expect(x.locator('#badge')).to_have_text('Отменено')
            x.locator('#feedback button').click()
            expect(x.locator('#feedback')).to_contain_text('Alpha')
            x.select_option('#scene','error')
            expect(x.locator('#feedback button')).to_have_text('К началу')
            x.click('[data-key=gesture]');x.locator('.tile').press('ArrowRight')
            expect(x.locator('#feedback')).to_contain_text('принят')
            x.click('[data-key=file]')
            x.set_input_files('#localFile',dict(name='x.txt',mimeType='text/plain',buffer=b'123456789'))
            expect(x.locator('#feedback')).to_contain_text('cbf43926');fits(x)
        assert not failed and not outside
        print('Passed · Java TLS · APK web assets · offline, no external requests')
    except Exception as exc:
        # No traces. Mask all form data, pairing images, payloads and logs.
        p.evaluate("""s=>{const banner=document.createElement('div');banner.textContent='Mango QA · '+s;document.body.prepend(banner)}""",stage)
        out=Path('failure-'+stage+'-'+secrets.token_hex(4)+'.png')
        p.screenshot(path=str(out),full_page=True,mask=[p.locator('input:visible,textarea:visible,img:visible,#history:visible,#list:visible,#channels:visible,#alert:visible,#jobs:visible,#past:visible,#address:visible,#preview:visible,#state:visible,#account:visible')],mask_color='#183534')
        print('Failed',stage,type(exc).__name__,str(exc).splitlines()[0][:70] if 'Timeout' in str(exc) else '', 'line',__import__('traceback').extract_tb(exc.__traceback__)[0].lineno, 'browser errors',len(failed),'external requests',len(outside),flush=True)
        sys.exit(1)
    finally:
        b.close();j.stdin.close();j.wait(timeout=5);a.sync.stop(True);h.shutdown();h.server_close()
