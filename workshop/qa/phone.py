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
        import tempfile,shutil
        from server import Workshop,Project,dump
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)/'project';shutil.copytree(Path(__file__).resolve().parents[1]/'demo',root)
            app=Workshop(Project(root));app.agent=a;app.lan=True
            def do(op,**kw):return app.dispatch(app.key,op,dump(kw))
            tid=do('create',title='QA')['id']
            def state():return do('state')['tasks'][tid]
            do('save',id=tid,token=state()['token'],files=['index.html'],route='index.html',steps=[dict(op='click',role='button',name='Подробнее')])
            do('run',nonce=do('prepare',action='dry',id=tid)['nonce'])
            nonce=do('prepare',action='before',id=tid)['nonce']
            with ThreadPoolExecutor() as pool:
                result=pool.submit(do,'run',nonce=nonce,phone=True)
                answers={}
                limit=time.monotonic()+38
                while not result.done() and time.monotonic()<limit:
                    time.sleep(.08)
                    x=send(p.receiver,dict(op='status',token=phone['token']))[1]['assist']
                    if not x.get('id') or x['id'] in answers:continue
                    answers[x['id']]=x['text']
                    c,_=send(p.receiver,dict(op='assist-yes',token=phone['token'],id=x['id'],serial=x['serial'],approved=True));assert c==200
                result.result()
            assert len(answers)==4 and all(any(str(w)+' px' in t and 'Подробнее' in t for t in answers.values()) for w in [390,768,1440])
            assert len(state()['captures']['before'])==3
            print('Bridge simulation: 4 distinct approvals for one run + 3 screen sizes OK')
        a.close()
    finally:web.shutdown()
