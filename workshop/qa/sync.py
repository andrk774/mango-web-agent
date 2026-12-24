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
    def send(a,event=None,known=None):
        req=dict(op='sync',known=known or {})
        if event:req['event']=event
        return remote(a,'send',request=req)
    with patch.dict(os.environ,{'MANGO_DEVICE_ONLY':'1'}),patch('socket.create_connection',side_effect=AssertionError('network')),patch('socket.getaddrinfo',side_effect=AssertionError('dns')):
        offline=Workshop(Project(d/'reader'))
        rejected(lambda:go(offline,'mode',lan=True))
        rejected(lambda:local(offline,'login',origin='https://id.mango.home.arpa'))
        rejected(lambda:remote(offline,'join',code='test'))
        assert not go(offline,'state')['lan'] and go(offline,'create',title='Local only')['id']
        print('Device-only: no LAN, network, DNS or external model needed')
    title=go(owner,'create',title='Primary')
    tid=title['id']
    def state():return go(owner,'state')['tasks'][tid]
    go(owner,'save',id=tid,token=state()['token'],plan='A',files=['index.html'])
    password=secrets.token_urlsafe(24)
    local(owner,'register',name='Dev',create=True,password=password)
    p=port()
    try:
        local(owner,'start',ip='127.0.0.1',port=p)
        def invite(role):return local(owner,'invite',label='test',role=role,files=True)['code']
        stale=invite('edit');local(owner,'cancel',code=stale)
        rejected(lambda:remote(client,'join',code=stale))
        stale=invite('edit');next(iter(owner.sync.ticket.values()))['until']=0
        rejected(lambda:remote(client,'join',code=stale))
        code=invite('edit');m=QR.fullmatch(code)
        rejected(lambda:transport(dict(ip=m[1],port=int(m[2]),pin='a'*64,token=m[4]),dict(op='join')))
        own=remote(client,'join',code=code)
        assert 'token' not in own
        rejected(lambda:remote(c2,'join',code=code))
        remote(c2,'join',code=invite('read'))
        view=send(client)
        assert view['changed'][tid]['plan']=='A' and send(client,known=view['manifest'])['changed']=={}
        change=dict(seq=1,id=tid,kind='edit',fields={'plan':'B'},base={'plan':'A'})
        rejected(lambda:send(c2,change))
        go(owner,'save',id=tid,token=state()['token'],plan='C')
        view=send(client,change);assert state()['plan']=='C' and len(state()['conflicts'])==1
        go(owner,'resolve',id=tid,token=state()['token'],conflict=next(iter(state()['conflicts'])),take='other')
        assert state()['plan']=='B' and send(c2)['changed'][tid]['plan']=='B'
        comment=dict(kind='comment',body='offline',seq=2,id=tid)
        local(owner,'off');rejected(lambda:send(client,comment))
        remote(client,'store',data=dict(device=own['device'],queue=[comment]))
        rejected(lambda:remote(client,'store',data=dict(device=own['device'],queue=[])))
        owner=create('host');client=create('client')
        local(owner,'register',password=password);local(owner,'start',ip='127.0.0.1',port=p)
        assert remote(client,'read')['data']['queue']==[comment]
        assert send(client,comment)['seq']==2
        send(client,comment);assert len(state()['comments'])==1
        print('TLS pin, pairing, ACL, merge, restart, replay OK')
        for i,body in enumerate([b'one',b'two']):
            send(client,dict(kind='attach',seq=3+i,id=tid,name='demo.stl',body=base64.b64encode(body).decode()))
        assert len(state()['attachments']['demo.stl'])==2
        obj=remote(c2,'send',request=dict(op='get',kind='attachment',name='demo.stl',id=tid,hash=sha(b'two')))
        assert base64.b64decode(obj['body'])==b'two'
        h=view['files']['index.html']
        src=remote(c2,'send',request=dict(op='get',kind='file',name='index.html',hash=h))
        assert sha(base64.b64decode(src['body']))==h
        send(client,dict(seq=5,id=tid,kind='propose',name='index.html',body='new file',**{'from':h}))
        assert len(state()['proposals'])==1 and sha(owner.p.source('index.html').encode())==h
        send(client,dict(seq=6,id=uid()[:24],kind='create',title='Peer card'))
        assert len(send(c2)['changed'])==2
        key=next(i['key'] for i in local(owner,'status')['devices'] if i['device']==own['device'])
        local(owner,'revoke',key=key);rejected(lambda:send(client))
        assert send(c2)['role']=='read'
        c3=create('commenter');remote(c3,'join',code=invite('comment'))
        rejected(lambda:send(c3,change))
        assert send(c3,dict(seq=1,id=tid,kind='comment',body='allowed'))['seq']==1
        local(owner,'logout');rejected(lambda:send(c2))
        rejected(lambda:local(owner,'register',password='wrong password!!'))
        print('Versions, file proposals, creation, revoke, logout, wrong password OK')
        other=create('federated')
        provider=other.sync.profile;provider.redirect='http://127.0.0.1:31001/mangoid'
        from urllib.parse import parse_qs,urlsplit
        with patch('identity.endpoint'),patch('identity.provider',side_effect=[dict(access_token='x',expires_in=300,refresh_token='r'),dict(sub='user1',preferred_username='test'),dict(access_token='x2',expires_in=300,refresh_token='r2'),dict(sub='user2')]):
            url=provider.begin(dict(origin='https://id.mango.home.arpa:8443'))['url']
            auth=parse_qs(urlsplit(url).query);assert auth['code_challenge_method']==['S256']
            rejected(lambda:provider.finish('state=wrong&code=test'))
            provider.finish('state='+auth['state'][0]+'&code=test')
            assert provider.authorize()['name']=='test'
            provider.check_at=0;rejected(provider.authorize);assert not provider.active
        print('OIDC state, PKCE, userinfo, subject switch OK (provider simulated)')
    finally:owner.sync.stop(True)
with tempfile.TemporaryDirectory() as d:run(Path(d))
