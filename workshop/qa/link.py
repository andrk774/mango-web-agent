import os,sys,threading,time
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch
from concurrent.futures import ThreadPoolExecutor
w=Path(os.environ['W']);sys.path[:0]=[str(Path(__file__).resolve().parents[1]/'app'),str(w),str(w/'tests')]
from control28_test import send,allow_test,launch,host,lan
from engine import Agent
empty=SimpleNamespace(close=lambda:None)
with patch.object(lan,'private',allow_test),patch.object(host,'interfaces',lambda:['127.0.0.1']),launch.server(0,empty,empty) as web:
    threading.Thread(target=web.serve_forever,daemon=True).start()
    a=Agent(web.server_port)
    try:
        qr=a.link(dict(op='new',ip='127.0.0.1'));assert qr['qr'].startswith('data:image/')
        p=web.control28.center.peers[a.pair]
        c,phone=send(p.receiver,dict(op='join',approved=True,code='472315',scopes=['assist','file'],token=p.invite))
        assert c==200 and a.link(dict(op='status'))['state']=='ready'
        assert a.link(dict(op='allow',code='472315',files=True))['live']
        for accept in [True,False]:
            with ThreadPoolExecutor() as worker:
                job=worker.submit(a.approve,'Mango · снимки',threading.Event())
                for _ in range(25):
                    time.sleep(.08)
                    x=send(p.receiver,dict(op='status',token=phone['token']))[1]['assist']
                    if x.get('id'):break
                assert x['text']=='Mango · снимки'
                c,_=send(p.receiver,dict(op='assist-yes' if accept else 'assist-stop',token=phone['token'],id=x['id'],serial=x['serial'],approved=True));assert c==200
                if accept:assert job.result() is None
                else:assert isinstance(job.exception(),ValueError)
                assert not a.peer('status')['assist'].get('id')
                print('confirmed' if accept else 'rejected')
        import base64
        payload=(Path(__file__).parent/'Example.mreview').read_bytes()+bytes(150000)
        original=a.call
        def broken(target,op,**kw):
            if op=='chunk' and kw['offset']:raise ConnectionError('simulated loss')
            return original(target,op,**kw)
        with patch.object(a,'call',broken):
            try:a.send(payload,threading.Event());raise AssertionError('should fail')
            except ConnectionError:pass
        assert not send(p.receiver,dict(op='status',token=phone['token']))[1].get('incoming')
        print('interrupted at chunk 2, incomplete file unavailable')
        info=a.send(payload,threading.Event())
        def mobile(op,**kw):
            c,r=send(p.receiver,dict(op=op,token=phone['token'],**kw));assert c==200,(op,c,r);return r
        incoming=mobile('status')['incoming']
        actual=b''
        while len(actual)<len(payload):actual+=base64.b64decode(mobile('read',id=incoming['id'],offset=len(actual))['data'])
        assert actual==payload
        mobile('drop',id=incoming['id'])
        info=mobile('put',**info)
        for n in range(0,len(actual),98304):
            mobile('chunk',id=info['id'],offset=n,data=base64.b64encode(actual[n:n+98304]).decode())
        assert a.receive(info['id'],threading.Event())==payload
        print('roundtrip',len(actual),'bytes')
        a.close();assert not p.active
        if os.getenv('MANGO_VOICE_DIR'):
            sample=w/'work/artex31'
            rec=a.call('artex','listen',audio=base64.b64encode((sample/'command.pcm').read_bytes()).decode())
            print('Vosk:',rec['text'])
            assert rec['text']==(sample/'command.txt').read_text().strip()
        print('QR, TLS, Web Agent + Mobile Bridge protocol OK')
    finally:web.shutdown()
