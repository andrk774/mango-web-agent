"""Python 3.11+, run from workshop/qa. Uses isolated test users and a fake registry."""
from pathlib import Path
import os,json,sys,unittest,tempfile,copy,time,shutil,secrets,types,struct
from unittest.mock import patch
q=Path(__file__).resolve().parents[1]
sys.path[:0]=[str(q/'app'),str(q)]
import studio, WinPlan as win, FormaLocal as fl
from server import Workshop,Project,dump,uid

class Registry:
    user='qa';win=11
    def __init__(self):self.states={36:None,39:[4,1],68:[4,0]};self.locked=False
    def policies(self):
        if self.locked:raise ValueError('managed')
    def read(self,i):return self.states[i]
    def write(self,i,value):self.states[i]=value

class Windows(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory();self.addCleanup(tmp.cleanup)
        self.path=Path(tmp.name)/'record.json'
        self.reg=Registry();self.items=win.plan(self.reg,[36,39,68])
    def test_conflict(self):
        self.reg.states[39]=None
        self.assertRaises(ValueError,win.commit,self.reg,self.items,self.path)
        self.assertFalse(self.path.exists())
    def test_revert(self):
        initial=self.reg.states.copy()
        win.commit(self.reg,self.items,self.path)
        self.assertEqual(self.reg.read(36),[4,1])
        record=json.loads(self.path.read_bytes())
        actions=win.reverse(self.reg,record)
        self.assertEqual(len(actions),2)
        win.commit(self.reg,actions,self.path.with_suffix('.undo'),True)
        self.assertEqual(initial,self.reg.states)
        self.assertEqual(win.reverse(self.reg,record),[])
    def test_external_change(self):
        win.commit(self.reg,self.items,self.path)
        self.reg.states[36]=[4,2]
        self.assertRaises(ValueError,win.reverse,self.reg,json.loads(self.path.read_bytes()))
    def test_policy(self):
        self.reg.locked=True
        self.assertRaises(ValueError,win.commit,self.reg,self.items,self.path)
    def test_reject(self):
        obj=dict(schema='mango.win/1',os=11,rules=[39,40],apply=[39])
        self.assertEqual(win.profile(obj,11),[39])
        for change in [dict(apply=[40]),dict(os=10),dict(cmd='invalid'),dict(rules=[39,39]),dict(apply=[True])]:
            self.assertRaises(ValueError,win.profile,dict(obj,**change),11)
        self.assertRaises(ValueError,win.profile,dict(obj,os=10,rules=[68],apply=[68]),10)

class Studio(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory();self.addCleanup(tmp.cleanup);r=Path(tmp.name).resolve()
        env=patch.dict(os.environ,{'MANGO36_HOME':str(r/'store')});env.start();self.addCleanup(env.stop)
        self.a=Workshop(Project(Path(shutil.copytree(q/'demo',r/'project'))))
        self.s=self.a.sync;self.addCleanup(self.s.stop,True)
        self.s.command(dict(op='register',name='QA',create=True,password=secrets.token_urlsafe(24)))
        self.p=self.s.profile.active
        i=uid()
        self.row=dict(id=i,root=i,parent='',name='План',goal='',notes='',kind=0,unit='RUB',cost=100,features=[1],done=[],at=20)
        self.data=dict(rows=[self.row],jobs=[dict(title='Тест',due='',status=2,missing='Git')],baseline=[])
        self.call('save',version=0,data=self.data)
    def call(self,op,**kw):return self.a.dispatch(self.a.key,'studio',dump(dict(op=op,profile=self.p,**kw)))
    def test_stale(self):
        self.assertRaises(ValueError,self.call,'save',version=0,data=self.data)
        self.assertEqual(self.call('read')['version'],1)
    def test_rewrite(self):
        self.data['rows'][0]['notes']='перезаписать'
        self.assertRaises(ValueError,self.call,'save',version=1,data=self.data)
    def test_privacy(self):
        self.a.roles['other']=('edit',time.monotonic()+30)
        self.assertRaises(ValueError,self.a.dispatch,'other','studio',dump(dict(op='read')))
        self.assertRaises(ValueError,self.a.dispatch,self.a.key,'studio',dump(dict(op='save',profile=uid(),version=1,data=self.data)))
        self.assertEqual(studio.read(self.s,'guest')['data']['jobs'],[])
        self.assertRaises(ValueError,studio.exchange,self.s,self.p,{},dict(rows=[]))
    def test_permissions(self):
        dev=dict(role='read',studio=self.row['id'])
        got=studio.exchange(self.s,self.p,dev,{})
        self.assertEqual(got,dict(rows=[self.row]))
        child=dict(self.row,id=uid(),parent=self.row['id'],notes='Первая ветвь')
        for level in ['read','comment']:
            self.assertRaises(ValueError,studio.exchange,self.s,self.p,dict(dev,role=level),dict(rows=[self.row,child]))
        dev['role']='edit'
        for x in [child,child,dict(child,id=uid(),notes='Другая ветвь')]:
            studio.exchange(self.s,self.p,dev,dict(rows=[self.row,x]))
        self.assertEqual(self.call('read')['version'],3)
        self.assertEqual(len(self.call('read')['data']['rows']),3)
        self.assertEqual(self.call('read')['data']['jobs'],self.data['jobs'])
    def test_bad_records(self):
        for bad in [dict(cost=True),dict(parent='x'),dict(notes='a'*3001),dict(done=[9]),dict(features=[1,1]),dict(extra=3)]:
            self.assertRaises(ValueError,studio.validate,[dict(self.row,**bad)])
    def test_denied_network(self):
        for ev in ('socket.connect','socket.getaddrinfo','socket.sendto'):
            self.assertRaises(PermissionError,fl.guard,ev,())
    def test_missing_engines(self):
        for engine in fl.SPECS:
            self.assertRaises(ValueError,fl.files,types.SimpleNamespace(engine=engine,repo=None,blender='nonexistent_mango_blender'))
if __name__=='__main__':unittest.main()
