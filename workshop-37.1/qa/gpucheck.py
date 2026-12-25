"""Local regression. No native executable is launched, no hardware required."""
import sys,os,time,shutil,secrets,tempfile,threading,struct,unittest
from types import SimpleNamespace
from unittest.mock import patch
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
q=Path(__file__).resolve().parents[1];sys.path.insert(0,str(q/'app'))
import gpu,engine
from server import Workshop,Project,dump
from project import sha
data='0, "NVIDIA, Test", 999, 77, 50, [N/A], 1800, 8200, 3200, 8192, 4992'
class GPU(unittest.TestCase):
    def setUp(self):
        td=tempfile.TemporaryDirectory();self.addCleanup(td.cleanup);self.root=Path(td.name).resolve()
        self.rows=gpu.smi_csv(data)
    def test_readings(self):
        self.assertEqual(self.rows[0]['name'],'NVIDIA, Test')
        self.assertIsNone(self.rows[0]['watts'])
        self.assertEqual(gpu.smi_csv('bad, -1, 0'),[])
        for v in ('nan','inf','-2','101','N/A'):self.assertIsNone(gpu.number(v,100))
        with patch('gpu.cpu_ticks',side_effect=[(10,40),(14,60)]):
            self.assertEqual(gpu.Center(None,None).cpu_load(),80)
    def test_model(self):
        good=self.root/'small.gguf';good.write_bytes(__import__('fixture368').binary())
        invalid=self.root/'bad.gguf';invalid.write_bytes(b'corrupt')
        def plan(rows,ram=4096):return gpu.model_plan([invalid,good,self.root/'missing.gguf'],rows,ram)
        self.assertEqual(plan(self.rows)['selected'],1)
        self.assertIsNone(plan(self.rows,480)['selected'])
        self.assertTrue(plan(self.rows)['models'][1]['gpu'])
        for rows in ([],self.rows*2,[dict(self.rows[0],temp=85)],[dict(self.rows[0],free=700)]):
            self.assertFalse(plan(rows)['models'][1]['gpu'])
        with patch('engine._run_model',side_effect=[ValueError(),{'body':'ok'}]) as runner:
            self.assertIn('CPU',engine.call_model(good,'test',threading.Event(),gpu=True)['backend'])
            self.assertEqual([c.args[-1] for c in runner.call_args_list],[True,False])
    def test_winrust(self):
        for tool in ['disk','task']:
            exe=gpu.verify(tool)
            with patch.object(gpu,'WIN',True),patch.object(os,'startfile',create=True) as start:
                gpu.launch(tool)
                start.assert_called_once_with(str(exe),cwd=str(exe.parent))
            (self.root/exe.name).write_bytes(exe.read_bytes()[:-1]+bytes([exe.read_bytes()[-1]^1]))
            with self.assertRaises(ValueError):gpu.verify(tool,self.root)
        with self.assertRaises(ValueError):gpu.verify('../x')
        with self.assertRaises(ValueError):gpu.Center(None,None).command(dict(op='winrust',tool='task'))
    def test_profile(self):
        with patch.dict(os.environ,{'MANGO36_HOME':str(self.root/'accounts'),'MANGO_DEVICE_ONLY':'0'}):
            app=Workshop(Project(Path(shutil.copytree(q/'demo',self.root/'work'))))
            app.dispatch(app.key,'mode',dump(dict(lan=True)))
            app.roles['guest']=('edit',time.monotonic()+10)
            with self.assertRaises(ValueError):app.dispatch('guest','gpu',dump(dict(op='winrust',confirm=True,tool='disk')))
            s=app.sync
            s.command(dict(op='register',name='QA',password=secrets.token_hex(16),create=True))
            h=SimpleNamespace(ip='127.0.0.1',server_port=20001,pin='a'*64)
            s.live=h
            try:
                app.gpu.data=dict(cards=self.rows,note='',at='test')
                app.gpu.stamp=time.monotonic()
                for grant in (False,True):
                    i=s.command(dict(op='invite',role='read',label='QA phone',**({'gpu':True} if grant else {})))
                    t=i['code'].rsplit('/',1)[1]
                    d=s.exchange(h,t,{'op':'join'})
                    with self.assertRaises(ValueError):s.exchange(h,t,{'op':'join'})
                    def peer(op):return s.exchange(h,d['token'],dict(op=op,device=d['device'],project=d['project']))
                    if grant:self.assertEqual(set(peer('gpu')),{'cards','at','note'})
                    else:self.assertRaises(ValueError,peer,'gpu')
                    self.assertRaises(ValueError,peer,'winrust')
                    s.command(dict(op='revoke',key=sha(d['token'].encode())))
                    self.assertRaises(ValueError,peer,'gpu')
                v=s.vault(s.profile.authorize()['id'])
                app.gpu.owner=v.ident
                with app.gpu.storage(v) as db:
                    db.executemany('INSERT INTO samples(stamp,value) VALUES(?,?)',[('0','[]')]*720)
                app.gpu.record(v);app.gpu.record(v)
                r=app.gpu.command(dict(op='history'))
                self.assertEqual(len(r['history']),720)
                self.assertEqual(r['history'][0]['data'],self.rows)
                app.gpu.command(dict(op='record',on=False))
                self.assertIsNone(app.gpu.owner)
            finally:s.live=None;s.close_event.set();s.stop(True)
if __name__=='__main__':unittest.main()
