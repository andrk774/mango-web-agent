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
    def wait(condition):
        for _ in range(190):
            if condition():return
            time.sleep(.08)
        raise AssertionError(client.sync.last_mirror)
    password=secrets.token_urlsafe(21)
    local(owner,'register',name='QA',create=True,password=password)
    root=Path(local(owner,'library')['path'])
    try:
        p=port()
        local(owner,'start',ip='127.0.0.1',port=p)
        code=local(owner,'invite',role='edit',label='Laptop',spaces=['Docs'])['code']
        remote(client,'join',code=code)
        folder=Path(remote(client,'mirror-switch',on=True)['path'])
        x=root/'Docs'/'record.txt';y=folder/'Docs'/'record.txt'
        x.write_bytes(b'one')
        wait(lambda:y.is_file() and y.read_bytes()==b'one')
        y.write_bytes(b'two')
        wait(lambda:x.read_bytes()==b'two')
        remote(client,'mirror-switch',on=False)
        y.write_bytes(b'three')
        time.sleep(6)
        assert x.read_bytes()==b'two'
        remote(client,'mirror-switch',on=True)
        wait(lambda:x.read_bytes()==b'three')
        local(c2,'policy',locked=True)
        wait(lambda:not client.lan)
        x.write_bytes(b'four')
        time.sleep(1)
        assert y.read_bytes()==b'three'
        local(c2,'policy',locked=False)
        go(client,'mode',lan=True)
        wait(lambda:y.read_bytes()==b'four')
        print('Background auto-sync both directions, pause, resume, policy propagation OK')
    finally:
        for a in (owner,client,c2):a.sync.close_event.set();a.sync.stop(True)
if __name__=='__main__':
    with tempfile.TemporaryDirectory() as td:run(Path(td))
