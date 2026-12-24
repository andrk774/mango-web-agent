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
    from vault import Vault
    from library36 import SPACES
    from native36 import Agent,Memory
    from concurrent.futures import ThreadPoolExecutor
    import subprocess,sqlite3
    j=Path(os.environ['J']);src=q/'android-build/android'
    if not src.exists():src=q/'Source/mobile-bridge'
    subprocess.run([j/'javac','-d',d,src/'app/src/main/java/app/mango/bridge/WorkshopWire.java',q/'qa/BridgeTransport.java'],check=True)
    proc=subprocess.Popen([j/'java','-cp',d,'app.mango.bridge.BridgeTransport'],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True)
    try:
        local(owner,'register',name='QA',password=secrets.token_hex(16),create=True)
        ident=owner.sync.profile.active
        v=owner.sync.vault(ident)
        other=Vault(d/'elsewhere',ident)
        assert len(v.command(dict(op='dbinfo'))['apps'])==27
        def put(k,value,base=0,app='Docs',**more):return v.command(dict(op='dbput',app=app,key=k,value=value,base=base,nonce=uid(),**more))
        for a in SPACES:put('t',dict(body='first'),app=a)
        assert not other.command(dict(op='dbdelta'))['rows']
        assert not Vault(d/'accounts',uid()).command(dict(op='dbdelta'))['rows']
        p=port()
        local(owner,'start',ip='127.0.0.1',port=p)
        code=local(owner,'invite',role='edit',approve=True,dbs=['Docs'],label='Phone')['code']
        addr,pr,pin,token=QR.fullmatch(code).groups()
        def wire(msg,fp=pin):
            print(p,fp,token,base64.b64encode(dump(msg)).decode(),file=proc.stdin,flush=True)
            raw=proc.stdout.readline().strip()
            if raw=='FAILED':raise ValueError('denied')
            response=json.loads(base64.b64decode(raw))
            if 'error' in response:raise ValueError('denied')
            return response
        rejected(lambda:wire(dict(op='join'),'0'*64))
        phone=wire(dict(op='join'));token=phone.pop('token')
        def send(msg):return wire(dict(msg,device=phone['device'],project=phone['project']))
        r=send(dict(op='dbdelta'));assert [x['app'] for x in r['rows']]==['Docs']
        edit=dict(op='dbput',app='Docs',key='t',value=dict(body='second'),generation=r['generation'],base=r['rows'][0]['rev'],nonce=uid())
        rev=send(edit)['rev']
        assert send(edit)['rev']==rev
        rejected(lambda:send(dict(edit,value={})))
        rejected(lambda:send(dict(edit,app='Memory',base=0,nonce=uid())))
        rejected(lambda:send(dict(edit,generation='obsolete',nonce=uid())))
        response=put('t',{'body':'third'},base=edit['base'])
        assert response['conflict']
        assert v.command(dict(op='dbread',app='Docs',key='t',conflict=response['conflict']))['value']['body']=='third'
        put('t',dict(body='both'),rev,resolve=response['conflict'])
        assert not v.command(dict(op='dbinfo'))['conflicts']
        def mirror():other.bridge(phone,send)
        mirror()
        def read(src):return src.command(dict(op='dbread',app='Docs',key='t'))
        assert read(other)['value']==dict(body='both')
        def remoteedit(val):other.command(dict(op='dbput',app='Docs',key='t',value=val,base=read(other)['rev'],nonce=uid()))
        remoteedit(dict(body='upstream'));mirror();assert read(v)['value']==dict(body='upstream')
        mirror();remoteedit(dict(body='B'));put('t',dict(body='A'),base=read(v)['rev']);mirror()
        assert read(other)['value']==dict(body='B') and len(other.command(dict(op='dbinfo'))['conflicts'])==1
        print('27 partitions, account separation, deltas, replay, update, conflict, resolution OK',flush=True)
        with ThreadPoolExecutor() as pool:
            for decision in (True,False):
                f=pool.submit(owner.sync.approval,'Desktop · Artex · поиск',threading.Event())
                for _ in range(50):
                    request=send(dict(op='approval'))['request']
                    if request:break
                    time.sleep(.04)
                op=dict(op='answer',id=request['id'],answer=decision)
                send(op)
                if decision:f.result(4)
                else:rejected(lambda:f.result(4))
                rejected(lambda:send(op))
        key=next(v['key'] for v in local(owner,'status')['devices'] if v['device']==phone['device'])
        local(owner,'revoke',key=key);rejected(lambda:send(dict(op='approval')))
        print('Bridge JDK transport TLS pin, one-time approval, refusal and revoke OK',flush=True)
        f=d/'agent.sqlite';s=sqlite3.connect(f)
        s.execute('CREATE TABLE items(kind text,id text primary key,updated integer,body text,result text)')
        key='b'*20;prompt=dict(id=key,area='Mango',state='ready',name='note',prompt='Text')
        s.execute('INSERT INTO items VALUES(?,?,?,?,?)',('prompt',key,0,json.dumps(prompt),None))
        s.execute('INSERT INTO items VALUES(?,?,?,?,?)',('provider','private',0,'secret',None))
        s.commit();ad=Agent(f);v.reconcile(ad)
        assert 'secret' not in str(v.command(dict(op='dbdelta')))
        k='agent/prompt/'+key
        record=lambda:v.command(dict(op='dbread',app='Web-Agent',key=k))
        put(k,dict(body=dict(prompt,prompt='Edited'),result=None),record()['rev'],app='Web-Agent')
        v.reconcile(ad)
        assert 'Edited' in s.execute("SELECT body FROM items WHERE kind='prompt'").fetchone()[0]
        s.execute("DELETE FROM items WHERE kind='prompt'");s.commit()
        v.reconcile(ad);assert record()['value']==None
        s.execute('CREATE TABLE records(id INTEGER PRIMARY KEY,source TEXT,chat TEXT,mid TEXT,stamp TEXT,author TEXT,body TEXT,media TEXT,UNIQUE(source,mid))')
        s.execute("INSERT INTO records(source,mid,body) VALUES('test','001','sample')");s.commit()
        v.reconcile(Memory(f));s.close()
        print('SQLite prompt, private provider exclusion, deletions, memory OK')
    finally:
        proc.stdin.close();proc.wait(timeout=6)
        for app in (owner,client,c2):
            app.sync.close_event.set();app.sync.stop(True)
if __name__=='__main__':
    with tempfile.TemporaryDirectory() as td:run(Path(td))
