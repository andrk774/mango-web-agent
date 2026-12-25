"""No network, GPU or real weights required."""
from pathlib import Path
from unittest.mock import patch
import unittest,tempfile,os,hashlib,sys,threading,time,shutil
root=Path(__file__).resolve().parents[1]
sys.path[:0]=[str(root/'app'),str(root/'qa')]
import localai as a,engine,add368
from server import Workshop,Project,dump,uid
from fixture368 import binary

class Local(unittest.TestCase):
    def setUp(self):
        td=tempfile.TemporaryDirectory();self.addCleanup(td.cleanup)
        self.home=h=Path(td.name).resolve()
        self.p=h/'тест.gguf';self.p.write_bytes(binary())
        self.stop=threading.Event()
        self.digest=hashlib.sha256(self.p.read_bytes()).hexdigest()
        self.expected=self.p.with_name(self.p.name+'.sha256')
    def app(self):
        ctx=patch.dict(os.environ,dict(MANGO_DEVICE_ONLY='1',MANGO36_HOME=str(self.home/'profiles')))
        ctx.start();self.addCleanup(ctx.stop)
        return Workshop(Project(Path(shutil.copytree(root/'demo',self.home/'demo'))),models=[self.p])
    def test_meta(self):
        v=a.inspect(self.p)
        self.assertEqual((v['arch'],v['blocks'],v['weights']),('qwen2',2,(512,512)))
        self.assertEqual(v['context'],16384)
    def test_truncated(self):
        for data in [b'GGUF',binary()[:24]+b'test',binary()[:-1],binary()[:24]+b'\xff'*8]:
            self.p.write_bytes(data)
            self.assertFalse(a.catalog([self.p],[],4000)['models'][0]['valid'])
    def test_bad_dims(self):
        self.p.write_bytes(binary(0))
        self.assertRaises(ValueError,a.inspect,self.p)
    def test_files(self):
        (self.home/'mmproj-model-f16.gguf').write_bytes(binary())
        (self.home/'other.gguf').mkdir()
        (self.home/'link.gguf').symlink_to(self.p)
        self.assertEqual(a.scan(self.home),[self.p])
    def test_hash(self):
        report=a.verify(self.p,self.stop)
        self.assertFalse(report['matched'])
        self.assertEqual(report['digest'],self.digest)
        self.expected.write_text(self.digest+'  test.gguf\n')
        self.assertTrue(a.verify(self.p,self.stop)['matched'])
    def test_mismatch_blocks(self):
        self.assertRaises(ValueError,a.verify,self.p,self.stop,'1'*64)
        self.assertTrue(a.inspect(self.p)['locked'])
        self.assertRaises(ValueError,engine.call_model,self.p,'?',self.stop)
        self.assertTrue(a.verify(self.p,self.stop,self.digest,True)['matched'])
    def test_update_invalidates(self):
        self.expected.write_text(self.digest)
        a.verify(self.p,self.stop)
        self.p.write_bytes(binary(3))
        self.assertFalse(a.inspect(self.p)['matched'])
        self.assertRaises(ValueError,a.verify,self.p,self.stop)
    def test_bad_sidecar(self):
        self.expected.write_text('0'*64+'\n'+'1'*64)
        self.assertRaises(ValueError,a.inspect,self.p)
    def test_cancel(self):
        self.stop.set()
        self.assertRaises(ValueError,a.verify,self.p,self.stop)
        self.assertEqual(a.progress(),{})
        self.stop.clear()
        self.assertEqual(a.verify(self.p,self.stop)['digest'],self.digest)
    def test_import(self):
        folder=self.home/'models';folder.mkdir()
        self.expected.write_text(self.digest)
        self.assertEqual(add368.add(self.p,folder),self.digest)
        self.assertRaises(ValueError,add368.add,self.p,folder)
        self.p.write_bytes(binary(4))
        self.assertEqual((folder/self.p.name).read_bytes(),binary())
        self.assertEqual(a.expected(folder/self.p.name),self.digest)
    def test_bad_import(self):
        folder=self.home/'models';folder.mkdir()
        self.expected.write_text('f'*64)
        self.assertRaises(ValueError,add368.add,self.p,folder)
        self.assertFalse(list(folder.iterdir()))
    def test_owner(self):
        app=self.app()
        app.lan=True;app.roles['viewer']=('edit',time.monotonic()+120)
        for action in ['library','hash','run']:
            self.assertRaises(ValueError,app.dispatch,'viewer','taskpanel',dump(dict(action=action)))
    def test_session(self):
        app=self.app()
        for action in ['library','hash']:
            self.assertRaises(ValueError,app.dispatch,app.key,'taskpanel',dump(dict(action=action,profile='guest',epoch='bad')))
    def test_pinned_27b(self):
        p=self.home/next(k for k in a.KNOWN if '27b' in k)
        p.write_bytes(binary())
        self.assertRaisesRegex(ValueError,'Размер',a.inspect,p)
    def test_select(self):
        b=self.home/'larger.gguf';b.write_bytes(binary(8,1024))
        self.assertEqual(a.catalog([self.p,b],[],8000)['selected'],1)
        self.assertIsNone(a.catalog([self.p,b],[],8000,budget=1024)['selected'])
    def test_gate(self):
        with engine._model_gate:
            self.assertRaisesRegex(ValueError,'Другой модуль',engine.call_model,self.p,'hello',self.stop)
    @unittest.skipUnless(sys.platform.startswith('linux'),'RLIMIT_AS')
    def test_isolation(self):
        import resources36,resource
        with patch('resource.getrlimit',return_value=(-1,-1)), patch('resource.setrlimit') as bound:
            resources36.limit(300,5)
            bound.assert_any_call(resource.RLIMIT_AS,(300*a.MIB,300*a.MIB))
            self.assertRaises(ValueError,resources36.limit,300,gpu=True)
            self.assertRaises(ValueError,resources36.limit,32768)
            resources36.limit(32768,model=True)
            bound.assert_any_call(resource.RLIMIT_AS,(34816*a.MIB,34816*a.MIB))
    def test_settings(self):
        for fields in [dict(layers=True),dict(budget=2**40),dict(ctx=64),dict(layers=-2),dict(layers=777),dict(budget=0.0)]:
            self.assertRaises(ValueError,a.policy,fields)
    def test_changed(self):
        m=a.inspect(self.p)
        self.p.write_bytes(binary(3))
        with patch('engine.subprocess.Popen') as start:
            self.assertRaisesRegex(ValueError,'изменился',engine.call_model,self.p,'?',self.stop,gpu={'stamp':m['stamp']})
            start.assert_not_called()

class Sizing(unittest.TestCase):
    # Estimates for Qwen3.8 27B Q4_K_S. 64 blocks of assumed 220 MiB, not real tensors.
    q=dict(blocks=64,weights=[220*a.MIB]*64,hybrid=True,locked=False,context=262144,
           size=15624084384,kv=16*4*256*4)
    card=dict(source='nvidia-smi',total=12288,free=11000,temp=54)
    def calc(self,free=15000,**kw):
        return a.plan(self.q,free,cards=[self.card],accelerated=True,**kw)
    def test_cpu(self):
        self.assertTrue(self.calc(24576,layers=0)['ready'])
        self.assertFalse(self.calc(16384,layers=0)['ready'])
        self.assertFalse(self.calc(32768,budget=4096)['ready'])
    def test_partial(self):
        r=self.calc()
        self.assertTrue(r['ready'] and r['gpu'] and not r['cpu'])
        self.assertTrue(0<r['layers']<64)
        self.assertLess(r['vram'],self.card['free'])
    def test_manual(self):
        self.assertEqual(self.calc(24576,layers=8)['layers'],8)
        self.assertFalse(self.calc(24576,layers=64)['ready'])
    def test_context(self):
        self.assertGreater(self.calc(ctx=16384)['kvMiB'],self.calc(ctx=1024)['kvMiB'])
        self.assertLess(self.calc(ctx=16384)['layers'],self.calc(ctx=1024)['layers'])
    def test_full(self):
        r=a.plan(self.q,9000,cards=[dict(self.card,total=24576,free=23000)],accelerated=True)
        self.assertTrue(r['ready'])
        self.assertEqual(r['layers'],64)
    def test_no_offload(self):
        for cards in [[],[self.card]*2,[dict(self.card,temp=89)],[dict(self.card,free=400)]]:
            self.assertEqual(a.plan(self.q,32000,cards=cards,accelerated=True)['layers'],0)
        self.assertFalse(a.plan(self.q,32000,cards=[self.card])['gpu'])
    def test_os_reserve(self):
        r=self.calc(free=8192)
        self.assertLessEqual(r['cap'],8192-1024)
        self.assertFalse(r['ready'])
    def test_real_header_forecast(self):
        import json
        data=json.loads((root/'app/qwen368.json').read_bytes())
        self.assertEqual(len(data['weights']),65)
        self.assertEqual(a.plan(data,24576)['cpuNeed'],17393)
        r=a.plan(data,12288,cards=[self.card],accelerated=True)
        self.assertEqual((r['layers'],r['need'],r['vram']),(37,9835,9359))
    def test_budget(self):
        self.assertLessEqual(self.calc(70000,budget=24576)['cap'],24576)
        self.assertLessEqual(self.calc(12000,budget=32768)['cap'],12000)
if __name__=='__main__':unittest.main()
