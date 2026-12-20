"""Cache identity and bounded in-memory reuse. No real model weights required."""
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
import sys, unittest, json
import mesh_cache as cache

class Cache(unittest.TestCase):
    def setUp(self):
        d=TemporaryDirectory()
        self.addCleanup(d.cleanup)
        self.root=Path(d.name)
        p=patch.object(cache,'MODELS',self.root)
        p.start()
        self.addCleanup(p.stop)
        for f in cache.HASHES:(self.root/f).write_bytes(b'size-check-placeholder')
    def test_photo_identity(self):
        item=dict(image=b'example',grid=224,cutout=True,atlas=1024)
        key=cache.key_for('triposr',item)
        self.assertIsNotNone(key)
        self.assertEqual(key,cache.key_for('triposr',dict(item,atlas=2048,refine=True,keepParts=True)))
        for delta in [dict(image=b'other'),dict(grid=96),dict(cutout=False),dict(adaptive=True)]:
            self.assertNotEqual(key,cache.key_for('triposr',dict(item,**delta)))
        self.assertIsNone(cache.key_for('hunyuan',item))
        (self.root/'triposr-q8.pt').write_bytes(b'new')
        self.assertNotEqual(key,cache.key_for('triposr',item))
    def test_prompt_identity(self):
        item=dict(text='house',steps=28,seed=17,grid=72)
        key=cache.key_for('shap-e',item)
        self.assertIsNotNone(key)
        for delta in [dict(text='cat'),dict(steps=48),dict(seed=2),dict(grid=64)]:
            self.assertNotEqual(key,cache.key_for('shap-e',dict(item,**delta)))
    def test_size_and_expiry(self):
        last=cache.LastMesh()
        path=self.root/'raw'
        path.write_bytes(b'abc')
        with patch.object(cache,'MAX_BYTES',2):
            last.save('a',path)
            self.assertIsNone(last.get('a'))
        last.save('a',path)
        self.assertEqual(last.get('a'),b'abc')
        self.assertIsNone(last.get('b'))
        self.assertIsNone(last.get('a'))
        with patch.object(cache.time,'monotonic',return_value=12):last.save('a',path)
        with patch.object(cache.time,'monotonic',return_value=913):self.assertIsNone(last.get('a'))
    def test_no_overwrite(self):
        p=self.root/'raw'
        p.write_text('unchanged')
        cache.save_raw(p,dict(triangles=[0,1,2]))
        self.assertEqual(p.read_text(),'unchanged')
    def test_cli(self):
        import cpu
        for text in [False,True]:
            raw=self.root/'mesh'
            out=self.root/'output'
            kwargs=['--text=house'] if text else ['--image','input.png']
            with patch.object(sys,'argv',['test',*kwargs,'--out',str(out),'--capture',str(raw)]):
                fn=cpu.text_main if text else cpu.photo_main
                fn(lambda *a,**k:dict(triangles=[0,1,2]))
            saved=self.root/'second'
            with patch.object(sys,'argv',['test',*kwargs,'--out',str(saved),'--reuse',str(raw)]):
                fn()
            self.assertEqual(out.read_bytes(),saved.read_bytes())
            self.assertEqual(json.loads(out.read_bytes())['triangles'],[0,1,2])
            raw.unlink()
            out.unlink()
            saved.unlink()
if __name__=='__main__':unittest.main()
