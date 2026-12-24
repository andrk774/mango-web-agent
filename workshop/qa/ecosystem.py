from pathlib import Path
import sys,os,tempfile,json,threading,secrets,shutil,socket,base64,time,hashlib
q=Path(__file__).resolve().parents[1];sys.path.insert(0,str(q/'app'))
from server import *
from replica import transport,QR
from unittest.mock import patch
from identity import Profile

def port():
    with socket.socket() as sock:
        sock.bind(('127.0.0.1',0));return sock.getsockname()[1]
def rejected(work):
    try:work()
    except (ValueError,OSError,KeyError):return
    raise AssertionError('unexpected permission')
def run(d):
    os.environ['MANGO36_HOME']=str(d/'accounts')
    def create(folder):
        root=d/folder
        if not root.exists():shutil.copytree(q/'demo',root)
        a=Workshop(Project(root));a.dispatch(a.key,'mode',dump(dict(lan=True)));return a
    owner=create('host');client=create('client');c2=create('reader')
    def go(a,op,**kw):return a.dispatch(a.key,op,dump(kw))
    def local(a,k,**kw):return a.dispatch(a.key,'sync',dump(dict(op=k,**kw)))
    def remote(a,k,**kw):return local(a,'remote',action=k,**kw)
    from library36 import SPACES,BIG
    from concurrent.futures import ThreadPoolExecutor
    from identity import filespace
    password=secrets.token_urlsafe(21)
    acc=local(owner,'register',name='QA',create=True,password=password)
    assert (d/'accounts/local-owner.json').exists()
    second=create('second')
    assert local(second,'status')['existing']
    assert local(second,'register',password=password)['id']==acc['id']
    root=Path(local(owner,'select')['path'])
    assert root.is_relative_to(d/'accounts/libraries') and (d/'accounts/selected.json').exists()
    assert Path(local(second,'library')['path'])==root
    for space in SPACES:(root/space/'пример.txt').write_text(space,encoding='utf-8')
    big=os.urandom(2**20+5511)
    (root/'Forma'/'велосипед.stl').write_bytes(big)
    (root/'Shared'/'passwords.txt').write_bytes(b'Skip')
    (root/'Shared'/'backup.db').write_bytes(b'Skip')
    assert len(local(owner,'library')['items'])==len(SPACES)+1
    print('Local account shared across projects. Filter, spaces',len(SPACES),flush=True)
    def send(op,a=client,**kw):return remote(a,'send',request=dict(op=op,**kw))
    try:
        p=port()
        local(owner,'start',ip='127.0.0.1',port=p)
        code=local(owner,'invite',role='edit',label='Laptop',approve=True,spaces=SPACES)['code']
        joined=remote(client,'join',code=code)
        assert joined['approve'] and joined['account']==acc['id']
        code=local(owner,'invite',role='read',label='Read',spaces=['Shared'])['code']
        remote(c2,'join',code=code)
        assert list(send('catalog',c2)['items'])==['Shared/пример.txt']
        rejected(lambda:send('approval',c2))
        rejected(lambda:send('fetch',c2,name='Forma/велосипед.stl'))
        rejected(lambda:send('archive',c2,name='Shared/пример.txt',base=sha(b'Shared'),hash=''))
        for path in ['../test.txt','Shared/../Docs/пример.txt','Shared/passwords.txt','Shared/.env','Docs/CON.txt']:
            rejected(lambda:send('fetch',name=path))
        client.sync.close_event.set()
        dest=Path(remote(client,'mirror-switch',on=True)['path'])
        def tick():return remote(client,'mirror')
        assert tick()['files']==len(SPACES)+1
        for space in SPACES:assert (dest/space/'пример.txt').read_text(encoding='utf-8')==space
        assert (dest/'Forma'/'велосипед.stl').read_bytes()==big
        assert tick()['changed']==0
        assert remote(client,'mirror-select')['path']==str(dest)
        local(owner,'off')
        (dest/'Docs'/'пример.txt').write_bytes(b'B')
        (root/'Docs'/'пример.txt').write_bytes(b'A')
        (dest/'Artex'/'new.json').write_bytes(big)
        rejected(tick)
        local(owner,'start',ip='127.0.0.1',port=p)
        assert tick()['conflicts']==1
        assert {f.read_bytes() for f in (root/'Docs').glob('*.txt')}=={b'A',b'B'}
        assert (root/'Artex'/'new.json').read_bytes()==big
        assert tick()['changed']==0
        x=dest/'Shared'/'пример.txt';y=root/'Shared'/'пример.txt'
        with x.open('wb') as f:f.truncate(BIG+1)
        tick();assert y.read_bytes()==b'Shared'
        x.write_bytes(b'Shared')
        if os.name!='nt':
            y.unlink();y.symlink_to(d/'outside')
            tick();assert x.read_bytes()==b'Shared'
            y.unlink();y.write_bytes(b'Shared')
        x.unlink();tick();assert not y.exists()
        his=next(v for v in local(owner,'library')['history'] if v['name']=='Shared/пример.txt')
        local(second,'restore',key=his['key']);tick();assert x.read_bytes()==b'Shared'
        print('TLS, 27 folders, ACL, chunks, reconnect, edit conflict, oversized, links, history OK',flush=True)
        tid=go(owner,'create',title='Action')['id']
        state=lambda:go(owner,'state')['tasks'][tid]
        go(owner,'save',id=tid,token=state()['token'],files=['index.html'],route='index.html')
        def job():
            nonce=go(owner,'prepare',action='test',id=tid)['nonce']
            return pool.submit(go,owner,'run',nonce=nonce,phone='direct')
        def ask(f):
            for _ in range(80):
                if f.done():raise AssertionError(f.result())
                req=send('approval')['request']
                if req:return req['id']
                time.sleep(.08)
            raise AssertionError('Expected approval')
        with ThreadPoolExecutor() as pool:
            future=job();token=ask(future)
            rejected(lambda:send('answer',id='old',answer=True))
            send('answer',id=token,answer=True)
            future.result(timeout=10)
            rejected(lambda:send('answer',id=token,answer=True))
            for mode in ['no','timeout','revoked']:
                future=pool.submit(owner.sync.approval,'Request',threading.Event())
                token=ask(future)
                if mode=='no':send('answer',id=token,answer=False)
                if mode=='timeout':owner.sync.pending_approval['until']=0
                if mode=='revoked':
                    key=next(v['key'] for v in local(owner,'status')['devices'] if v['device']==joined['device'])
                    local(owner,'revoke',key=key)
                rejected(lambda:future.result(timeout=6))
                rejected(lambda:send('answer',id=token,answer=True))
        print('Direct Workshop run approval, stale and replayed responses, rejection, expired, revoked OK')
        local(owner,'policy',locked=True)
        rejected(lambda:go(second,'mode',lan=True))
        rejected(lambda:send('catalog',c2))
        assert not owner.lan
        local(owner,'policy',locked=False)
        go(second,'mode',lan=True)
        print('Account device-only policy OK')
    finally:
        for app in (owner,client,c2,second):
            app.sync.close_event.set()
            app.sync.stop(True)

if __name__=='__main__':
    with tempfile.TemporaryDirectory() as temp:run(Path(temp))

