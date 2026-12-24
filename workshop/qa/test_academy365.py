"""Run from the workshop with Python 3.11+. Local TLS, no external network."""
import copy, os, sys, tempfile, time, threading, socket, secrets, shutil, unittest
from pathlib import Path
from unittest.mock import patch
q=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(q/'app'))
from server import Workshop,Project,dump
from replica import QR,transport
from project import uid,sha
import academy365 as ac

def deck():
    rev,x,y=uid(),uid(),uid()
    card=dict(id=uid(),prompt='2+2?',correct=[x],note='',options=[dict(id=x,label='4'),dict(id=y,label='3')])
    return dict(name='Тест',id=rev,parent='',root=rev,cards=[card])
def doc(*ds):return dict(decks=list(ds),tries=[])
def response(d):
    c=d['cards'][0]
    return dict(id=uid(),rev=d['id'],card=c['id'],picks=c['correct'],at=int(time.time()*1000))
class Academy(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory();self.addCleanup(tmp.cleanup)
        r=Path(tmp.name).resolve()
        env=patch.dict(os.environ,{'MANGO36_HOME':str(r/'store'),'MANGO_DEVICE_ONLY':'0'})
        env.start();self.addCleanup(env.stop)
        app=self.app=Workshop(Project(Path(shutil.copytree(q/'demo',r/'project'))))
        self.s=app.sync;self.addCleanup(self.s.stop,True)
        app.dispatch(app.key,'mode',dump(dict(lan=True)))
        self.s.command(dict(op='register',name='QA',create=True,password=secrets.token_urlsafe(24)))
        self.owner=self.s.profile.active
        self.d,self.other=deck(),deck()
        self.cmd('update',data=doc(self.d,self.other))
    def cmd(self,op,**kw):
        return self.app.dispatch(self.app.key,'academy',dump(dict(op=op,profile=self.owner,**kw)))
    def test_idempotent_and_parallel(self):
        d=self.d;both=doc(d)
        for name in ('laptop','phone'):both['decks'].append(dict(d,parent=d['id'],id=uid(),name=name))
        both['tries']=[response(d),response(d)]
        before=self.cmd('update',data=both)
        self.assertEqual(before,self.cmd('update',data=both))
        self.assertEqual(len(before['tries']),2)
        self.assertEqual(len(self.cmd('choices')),2)
        both['decks'][0]['name']='rewrite'
        self.assertRaises(ValueError,self.cmd,'update',data=both)
        self.assertEqual(before,self.cmd('update'))
    def test_reject_wrong_profile(self):
        self.app.roles['other']=('edit',time.monotonic()+15)
        self.assertRaises(ValueError,self.app.dispatch,'other','academy',dump(dict(op='info')))
        self.assertRaises(ValueError,self.app.dispatch,self.app.key,'academy',dump(dict(op='update',profile=uid())))
        self.s.profile.logout()
        self.assertRaises(ValueError,self.cmd,'update')
    def test_guest_persists_and_is_separate(self):
        self.s.profile.logout()
        self.owner=''
        self.assertEqual(self.cmd('update'),doc())
        guest=doc(deck())
        self.cmd('update',data=guest)
        self.cmd('intervals',days=[2,4])
        self.assertRaises(ValueError,self.cmd,'intervals',days=[2,2])
        second=Workshop(self.app.p)
        self.addCleanup(second.sync.stop,True)
        self.assertEqual(ac.command(second,dict(op='info'))['days'],[2,4])
        self.assertEqual(ac.command(second,dict(op='update',profile='')),guest)

    def test_invalid(self):
        for item in (dict(self.d,parent=uid()),dict(self.d,name=''),dict(self.d,cards=[]),dict(self.d,screenshot='x')):
            self.assertRaises(ValueError,self.cmd,'update',data=doc(item))
        a=response(self.d);a['card']=uid()
        self.assertRaises(ValueError,self.cmd,'update',data=dict(decks=[self.d],tries=[a]))
        self.assertEqual(self.cmd('update'),doc(self.d,self.other))
    def test_cancel_local_model(self):
        self.app.models=[q/'missing.gguf'];called=threading.Event();job=uid();cancelled=threading.Event()
        def fake(model,prompt,stop,**kw):
            called.set();stop.wait(3)
            return dict(body='old',seconds=.1,backend='CPU')
        def task():
            try:self.cmd('explain',model=0,material='test',job=job)
            except ValueError:cancelled.set()
        with patch.object(ac,'call_model',fake):
            t=threading.Thread(target=task);t.start();self.assertTrue(called.wait(2))
            self.cmd('cancel',job=job);t.join(4);self.assertTrue(cancelled.is_set())
        self.assertEqual(self.cmd('update')['tries'],[])
    def test_pair_tls(self):
        with socket.socket() as sock:
            sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
        self.s.command(dict(op='start',ip='127.0.0.1',port=port))
        for grant in ('',self.d['id']):
            qr=self.s.command(dict(op='invite',role='read',label='QA',academy=grant))['code']
            m=QR.fullmatch(qr);self.assertIsNotNone(m)
            connection=dict(ip=m[1],port=int(m[2]),pin=m[3],token=m[4])
            if not grant:
                next(iter(self.s.ticket.values()))['until']=0
                self.assertRaises(ValueError,transport,connection,dict(op='join'))
                qr=self.s.command(dict(op='invite',role='read',label='QA'))['code']
                connection['token']=QR.fullmatch(qr)[4]
            joined=transport(connection,dict(op='join'))
            self.assertRaises(ValueError,transport,connection,dict(op='join'))
            connection['token']=joined['token']
            req=dict(op='academy',project=joined['project'],device=joined['device'])
            self.assertEqual(joined['academy'],grant)
            if not grant:
                self.assertRaises(ValueError,transport,connection,req);continue
            self.assertEqual(transport(connection,req),doc(self.d))
            self.assertRaises(ValueError,transport,connection,dict(req,data=doc(self.other)))
            send=doc(self.d);send['tries'].append(response(self.d))
            for _ in range(2):self.assertEqual(transport(connection,dict(req,data=send)),send)
            self.assertEqual(self.cmd('update')['tries'],send['tries'])
            self.s.command(dict(op='revoke',key=sha(joined['token'].encode())))
            self.assertRaises(ValueError,transport,connection,req)

if __name__=='__main__':unittest.main()

