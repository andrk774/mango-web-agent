import os, unittest, tempfile, zipfile, json
from pathlib import Path
from unittest.mock import Mock, patch
from PIL import Image
import numpy as np
import local_weights as lw, hardware as hw, gpu_worker as worker, register_triposg as reg

class Local09(unittest.TestCase):
    def test_weight_archive(self):
        with tempfile.TemporaryDirectory() as t,patch.object(lw,'MODELS',Path(t)):
            path=Path(t)/'test.zip'
            with zipfile.ZipFile(path,'w') as z:z.writestr('Mango-Forma/engine/models/triposr-q8.pt',b'wrong file')
            with patch.dict(os.environ,{'FORMA_MODEL_ZIP':str(path)}):
                self.assertFalse(lw.packed('fake.pt'))
                self.assertTrue(lw.packed('triposr-q8.pt'))
                with self.assertRaisesRegex(ValueError,'Bad SHA'):lw.unpack('triposr-q8.pt')
                (Path(t)/'triposr-q8.pt').touch()
                self.assertFalse(lw.packed('triposr-q8.pt'))
    def test_sg(self):
        torch=Mock()
        cls=Mock()
        mesh=Mock(vertices=np.array([[1,0,0],[0,1,0],[0,0,1]]),faces=np.array([[0,1,2]]))
        pipe=cls.from_pretrained.return_value.to.return_value
        pipe.return_value.meshes=[mesh]
        v,f,c=worker.run_triposg(cls,torch,Path('local'),Image.new('RGBA',(80,100),'red'),160)
        cls.from_pretrained.assert_called_once_with(str(Path('local/weights')),local_files_only=True)
        img=pipe.call_args.kwargs['image']
        self.assertEqual((img.size,img.mode,img.getpixel((0,0)),img.getpixel((60,60))),((120,120),'RGB',(255,255,255),(255,0,0)))
        self.assertEqual(v.shape,c.shape)
        self.assertEqual(len(f),1)
    def test_registration(self):
        card=dict(cuda=True,cap='8.6',uid='GPU-1',total=8192,free=7800)
        self.assertEqual(hw.plan([card],{'triposg':True})[0][0][0],'triposg')
        self.assertEqual(hw.plan([dict(card,free=4000)],{'triposg':True})[0][0][0],'triposr')
        with tempfile.TemporaryDirectory() as t,patch.object(reg,'HOME',Path(t)),patch.object(hw,'HOME',Path(t)),patch.object(reg,'detect',return_value=[card]):
            root=Path(t)/'triposg'
            for p in [hw.vpython(root),root/'src/triposg/pipelines/pipeline_triposg.py',root/'weights/model_index.json',root/'weights/model.safetensors']:
                p.parent.mkdir(exist_ok=True,parents=True)
                p.write_text('test')
            with patch.object(reg,'validate_generation',side_effect=ValueError('failed')):
                with self.assertRaises(ValueError):reg.register()
                self.assertFalse(hw.installed('triposg'))
            with patch.object(reg,'validate_generation'):reg.register()
            self.assertTrue(hw.installed('triposg'))
            (root/'weights/model.safetensors').write_text('bad')
            self.assertFalse(hw.installed('triposg'))
