import sys,tempfile,io,zipfile,unittest,json,threading,os
from pathlib import Path
from unittest.mock import patch
q=Path(__file__).resolve().parents[1];sys.path.insert(0,str(q/'app'))
from server import *
import resources36
class Build(unittest.TestCase):
    def setUp(self):
        folder=tempfile.TemporaryDirectory();self.addCleanup(folder.cleanup);self.root=Path(folder.name)
        self.p=Project(self.root);self.app=Workshop(self.p)
        self.ref=self.do('create',title='test')
        self.names=['sample.py','doc.md','mango-tests.json']
        (self.root/'sample.py').write_text('def example():\n    return 1\nraise AssertionError("do not run")')
        (self.root/'doc.md').write_text('# Mango')
        (self.root/'mango-tests.json').write_bytes(dump([dict(file='sample.py',rule='function',value='example'),dict(file='doc.md',rule='heading',value='Mango')]))
        self.do('save',**self.ref,files=self.names,token=self.task()['token'])
    def do(self,op,**kw):return self.app.dispatch(self.app.key,op,dump(kw))
    def task(self):return self.do('state')['tasks'][self.ref['id']]
    def go(self,action,**kw):return self.do('run',nonce=self.do('prepare',action=action,**self.ref,**kw)['nonce'])
    def test_build(self):
        r=self.go('build');self.assertTrue(len(r['checks'])==3 and all(v['ok'] for v in r['checks']),r)
        contents=self.do('artifact',**self.ref)
        with zipfile.ZipFile(io.BytesIO(contents)) as z:
            self.assertEqual(sorted(z.namelist()),sorted(self.names))
            for f in self.names:self.assertEqual(z.read(f),(self.root/f).read_bytes())
        self.go('build');self.assertEqual(self.do('artifact',**self.ref),contents)
        (self.root/'doc.md').write_text('# Banana')
        self.assertRaises(ValueError,self.do,'artifact',**self.ref)
        r=self.go('build');self.assertFalse(r['checks'][1]['ok'])
        self.assertNotIn('artifact',self.task())
    def test_trial(self):
        file=self.root/'sample.py';file.write_text('def bad():pass')
        self.app.models=[file]
        with patch('server.call_model',side_effect=[dict(body='def fail():pass'),dict(body='def example():pass')]):
            r=self.go('repair',file=file.name)
        self.assertFalse(r['original']['ok'])
        self.assertEqual([a['ok'] for a in r['attempts']],[False,True])
        self.assertEqual(file.read_text(),'def bad():pass')
        self.assertEqual(len(r['attempts'][1]['checks']),3)
    def test_mem(self):
        if sys.platform=='linux':
            import subprocess
            output=subprocess.check_output([sys.executable,'-B','-c',"import resources36,resource; resources36.limit(320,10); print(resource.getrlimit(resource.RLIMIT_AS)[1])"],cwd=q/'app')
            self.assertEqual(int(output),320*1024**2)
    def test_stale_build(self):
        original=build36.parallel
        def side_effect(*args):
            v=original(*args)
            (self.root/'doc.md').write_text('changed manually');return v
        with patch.object(build36,'parallel',side_effect=side_effect):
            self.assertRaises(ValueError,self.go,'build')
        self.assertNotIn('artifact',self.task())
        self.assertEqual((self.root/'doc.md').read_text(),'changed manually')
if __name__=='__main__':unittest.main(verbosity=2)
