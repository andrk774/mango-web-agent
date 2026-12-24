"""Two TLS peers and Chromium. No real phone, user files, camera or desktop."""
from pathlib import Path
import sys,threading,os,base64,time
from unittest.mock import patch
from types import SimpleNamespace
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from control28_test import send,allow_test,lan,host,launch
from playwright.sync_api import sync_playwright,expect

home=Path(os.environ['D'])
none=SimpleNamespace(close=lambda:None)
with patch.object(lan,'private',allow_test),patch.object(host,'interfaces',lambda:['127.0.0.1']),launch.server(0,none,none) as web, sync_playwright() as pw:
    threading.Thread(target=web.serve_forever,daemon=True).start()
    ctr=web.control28.center
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium',headless=True)
    page=browser.new_page(viewport={'width':1366,'height':910},permissions=['clipboard-read','clipboard-write'])
    page.set_default_timeout(8500)
    errors=[]
    page.on('pageerror',lambda err:errors.append(str(err)))
    page.on('console',lambda m: print(m.type,m.text[:150]) if m.type=='error' else None)
    page.on('request',lambda r: errors.append(r.url) if not r.url.startswith(('http://'+web.authority,'blob:')) else None)
    root="http://"+web.authority+host.BASE
    page.goto(root+'devices.html')
    ui=page.locator
    expect(ui('#ip')).to_have_value('127.0.0.1')
    page.evaluate("""()=>{document.querySelector('#ip').value='192.168.1.25'}""")
    page.screenshot(path=str(home/'Devices.png'),full_page=True)
    ui('#ip').fill('127.0.0.1')
    def join(name,code):
        ui('#add').click()
        card=ui('article').first
        expect(card.locator('.qr')).to_be_visible()
        page.wait_for_function("document.querySelector('article .qr').naturalWidth>0")
        peer=list(ctr.peers.values())[-1]
        status,d=send(peer.receiver,dict(op='join',token=peer.invite,approved=True,code=code,name=name,scopes=['file','clip','voice','screen']))
        assert status==200
        card.locator('.code').fill(code)
        for c in card.locator('.rights input').all():c.check()
        card.locator('.allow').click()
        expect(card.locator('.share')).to_be_visible()
        def device(op,**kw):
            status,res=send(peer.receiver,dict(op=op,token=d['token'],**kw))
            assert status==200,status
            return res
        return device
    peer=join('Android Demo','001234')
    a=ui('article').first
    raw=os.urandom(230007)
    a.locator('.pick').set_input_files(dict(name='demo.bin',mimeType='application/octet-stream',buffer=raw))
    expect(a.locator('.pending')).to_contain_text('сохранения')
    file=peer('status')['incoming']
    got=b''.join(base64.b64decode(peer('read',id=file['id'],offset=i)['data']) for i in range(0,len(raw),98304))
    assert got==raw
    peer('drop',id=file['id'])
    f=peer('put',name='фото.jpg',size=len(raw))
    for i in range(0,len(raw),98304):
        peer('chunk',id=f['id'],offset=i,data=base64.b64encode(raw[i:i+98304]).decode())
    with page.expect_download() as saved:a.locator('.save').click()
    assert saved.value.path().read_bytes()==raw
    a.locator('.entry').fill('Привет с ПК');a.locator('.send').click()
    expect(a.locator('.send')).to_contain_text('Ожидает')
    text=peer('status')['note'];assert text['text']=='Привет с ПК'
    peer('clear',id=text['id'])
    peer('text',text='Привет с телефона')
    a.locator('.copy').click()
    assert page.evaluate("navigator.clipboard.readText()")=='Привет с телефона'
    page.evaluate("""()=>{navigator.mediaDevices.getDisplayMedia=async()=>{
      const can=document.createElement('canvas');can.width=1280;can.height=720;
      const ctx=can.getContext('2d');ctx.fillStyle='#055844';ctx.fillRect(0,0,1280,720);
      const stream=can.captureStream(12);setInterval(()=>ctx.fillRect(0,0,50,50),120);return stream
    }}""")
    a.locator('.share').click()
    expect(a.locator('video')).to_be_visible()
    page.wait_for_timeout(720)
    frame=peer('status',view=True)
    assert base64.b64decode(frame['frame']).startswith(b'\xff\xd8\xff')
    a.locator('.share').click()
    page.wait_for_timeout(250)
    assert 'frame' not in peer('status',view=True)
    peer2=join('Планшет','141414')
    expect(ui('article')).to_have_count(2)
    for w in (320,390,768,1280):
        page.set_viewport_size({'width':w,'height':860})
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),w
    a.locator('.rights input[value=clip]').uncheck();a.locator('.allow').click()
    expect(a.locator('.notes')).to_be_hidden()
    assert 'clip' in peer('status')['scopes'] and 'clip' not in peer2('status')['scopes']
    for i in range(2):ui('article').first.locator('.end').click()
    expect(ui('#empty')).to_be_visible()
    assert not errors,errors
    print('PASS actual Chrome, two HTTPS peers, both file and text directions, 720p canvas to phone, stop, revocation, mobile widths')
    browser.close();web.shutdown()
