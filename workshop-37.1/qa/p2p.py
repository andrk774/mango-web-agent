from pathlib import Path
import sys,os,time,base64,tempfile
sys.path.insert(0,str(Path('app').resolve()))
from torrent37 import *
def reject(fn,*a,**kw):
    try:fn(*a,**kw)
    except ValueError:return
    raise AssertionError(str(fn))
def wait(fn):
    for _ in range(200):
        if fn():return
        time.sleep(.12)
    raise AssertionError('Timeout')
with tempfile.TemporaryDirectory() as t:
    root=Path(t);a=Engine(root/'a');b=Engine(root/'b')
    def run(e,op,**d):return e.command(dict(op=op,**d))
    sample=os.urandom(7*MiB+7)
    ticket=run(a,'begin',name='пример.bin',size=len(sample))['upload']
    reject(run,a,'chunk',upload=ticket,body='AQ==',offset=1)
    for offset in range(0,len(sample),MiB):
        run(a,'chunk',upload=ticket,body=base64.b64encode(sample[offset:offset+MiB]),offset=offset)
    k=run(a,'finish',upload=ticket)['id']
    for v in ('../abc','NUL.dat','..','x\\y','A:foo','con','a.'):reject(segment,v)
    for v in ('magnet:?xt=urn:btih:a','https://example.invalid','magnet:?xt=urn:btih:'+'0'*40):reject(magnet,v)
    reject(address,'8.8.8.8:50');reject(run,b,'submit',body='QUJD')
    a.start('127.0.0.1');b.start('127.0.0.1');wait(lambda:a.summary(a.rows[0])['status']=='Раздача')
    share=run(a,'share',id=k)
    reject(run,b,'submit',magnet=share['magnet'],public=True)
    run(b,'settings',up=384,down=1400,slots=1,begin=0,end=0)
    run(b,'submit',magnet=share['magnet'])
    reject(run,b,'submit',body=share['body'])
    wait(lambda:0<b.summary(b.rows[0])['done']<len(sample))
    run(b,'pause',id=k);wait(lambda:k not in b.active)
    b.close();time.sleep(.4)
    b=Engine(root/'b');assert b.rows[0]['paused'] and not b.sessions and b.prefs['slots']==1
    b.start('127.0.0.1');run(b,'settings',up=0,down=0,slots=2,begin=0,end=0)
    run(b,'resume',id=k)
    wait(lambda:b.summary(b.rows[0])['status']=='Раздача')
    p=b.folder(k)/'пример.bin'
    assert sha(p.read_bytes())==sha(sample)
    print('Magnet pause, restart, resume, SHA-256 OK',len(sample),flush=True)
    run(b,'forget',id=k,confirm=True);assert p.is_file()
    b.close();b=Engine(root/'c');b.start('127.0.0.1')
    run(b,'submit',body=share['body'],peer=share['magnet'].split('x.pe=')[1],paused=True)
    run(b,'sequence',id=k);run(b,'select',id=k,selected=[0]);run(b,'resume',id=k)
    wait(lambda:b.summary(b.rows[0])['status']=='Раздача')
    assert (b.folder(k)/p.name).read_bytes()==sample
    print('.torrent transfer + selection OK',flush=True)
    a.close();b.close()
