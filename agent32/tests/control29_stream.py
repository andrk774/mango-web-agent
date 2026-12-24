"""Measure visible JPEG updates in headless Chromium, synthetic phone on HTTPS loopback."""
import base64,time,threading,io,ssl,json,http.client,sys
from types import SimpleNamespace
from unittest.mock import patch
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from control28_test import send,lan,host,allow_test,launch
from playwright.sync_api import sync_playwright
from PIL import Image,ImageDraw

frames=[]
for i in range(60):
    canvas=Image.new('RGB',(1280,720),(12,65,57))
    pen=ImageDraw.Draw(canvas)
    for x in range(0,1280,23):pen.line((x,0,1280-x,720),fill=(141,180,186),width=2)
    pen.rectangle([i*18,180,i*18+130,380],fill=(255,164,57))
    for quality in (72,42,23,14):
        mem=io.BytesIO();canvas.save(mem,'JPEG',quality=quality)
        if mem.tell()<=135000:break
    frames.append(base64.b64encode(mem.getvalue()).decode())
assert all(len(x)<180000 for x in frames)
none=SimpleNamespace(close=lambda:None)
with patch.object(lan,'private',allow_test),patch.object(host,'interfaces',lambda:['127.0.0.1']),launch.server(0,none,none) as web,sync_playwright() as pw:
    threading.Thread(target=web.serve_forever,daemon=True).start()
    b=pw.chromium.launch(executable_path='/usr/bin/chromium',headless=True)
    p=b.new_page()
    p.set_default_timeout(6500)
    p.goto('http://'+web.authority+host.BASE+'#screen')
    p.locator('#primary').click()
    p.locator('button[value=yes]').click()
    p.wait_for_selector('#qr')
    ctl=web.control28.bridge
    srv=ctl.receiver
    status,user=send(srv,dict(token=ctl.engine.room.invite,op='join',code='350007'))
    tls=ssl.create_default_context(cadata=ssl.get_server_certificate(srv.server_address))
    peer=http.client.HTTPSConnection(*srv.server_address,timeout=4,context=tls)
    def push(frame):
        data=dict(op='poll',token=user['token'],manual=True,control=False,source='screen',ready=True,frame=frame)
        peer.request('POST','/v1/bridge',json.dumps(data),{'Content-Type':'application/json'})
        res=peer.getresponse()
        assert res.status==200
        return json.loads(res.read())
    assert push(None)['state']=='ready'
    p.locator('#digits').fill('350007')
    p.locator('#accept button').click()
    p.locator('#stage').wait_for()
    p.evaluate("()=>{window.shown=0;document.getElementById('shot').addEventListener('load',()=>window.shown++)}")
    start=time.monotonic()
    for i,frame in enumerate(frames):
        assert push(frame)['state']=='live'
        time.sleep(max(0,start+(i+1)*.05-time.monotonic()))
    elapsed=time.monotonic()-start
    shown,w,h=p.evaluate("()=>[window.shown,document.querySelector('#shot').naturalWidth,document.querySelector('#shot').naturalHeight]")
    print('TLS loopback: %s x %s, %d of 60 sent, %.2f image loads/s, %d bytes/JPEG'%(w,h,shown,shown/elapsed,len(base64.b64decode(frames[-1]))))
    assert w==1280 and h==720 and shown>20
    p.locator('#stop').click()
    p.locator('#primary').wait_for()
    assert not ctl.receiver
    peer.close();b.close();web.shutdown()
