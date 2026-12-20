"""Regression tests for the handle, aspect and fallbacks. Synthetic fixtures only."""
from pathlib import Path
import unittest
import numpy as np
from PIL import Image, ImageDraw
import enclosure
from finish import foreground
SAMPLES=Path(__file__).resolve().parent.parent/'examples'

class EnclosureTests(unittest.TestCase):
    def test_profile(self):
        obj=foreground(SAMPLES/'case/front.png')
        self.assertAlmostEqual(enclosure.detect(obj,'auto'),.84,delta=.05)
        self.assertIsNone(enclosure.detect(obj,'free'))
        self.assertIsNone(enclosure.detect(obj,'round'))
        self.assertIsNone(enclosure.detect(foreground(SAMPLES/'pawn/front.png'),'auto'))
    def test_ambiguous(self):
        obj=Image.new('RGBA',(128,128))
        d=ImageDraw.Draw(obj)
        d.rectangle([0,24,127,127],fill='gray')
        d.rectangle([30,0,97,24],fill='gray')
        self.assertIsNone(enclosure.detect(obj,'auto'))
        self.assertGreater(enclosure.detect(obj,'case'),.7)
        d.rectangle([40,8,87,23],fill=(0,0,0,0))
        self.assertIsNotNone(enclosure.detect(obj,'auto'))
        d.rectangle([36,65,87,95],fill=(0,0,0,0))
        self.assertIsNone(enclosure.detect(obj,'auto'))
    def test_depth(self):
        f=np.zeros((36,40,22),dtype='f4')
        mask=np.full(f.shape[:2],4,dtype='f4')
        mask[14:22,29:34]=-2
        enclosure.reshape(f,mask,(30,34,16),.72)
        self.assertFalse((f[18,31]>0).any())
        self.assertGreater(np.sum(f[10,13]>0),np.sum(f[10,32]>0))
        self.assertGreater(np.sum(f[10,32]>0),0)
        np.testing.assert_allclose(f,f[:,:,::-1])

class LargeAtlasTests(unittest.TestCase):
    def test_padding_across_tiles(self):
        from finish import bleed
        pixels=np.zeros((127,133,3),dtype='u1')
        valid=np.zeros((127,133),bool)
        valid[20:41,32:52]=True
        pixels[valid]=[123,45,67]
        bleed(pixels,valid,tile=32,pad=12)
        self.assertTrue((pixels[15:46,26:58]==[123,45,67]).all())
    def test_large_api(self):
        import base64,server
        from unittest.mock import patch
        server.job.clear()
        self.addCleanup(server.job.clear)
        with patch.object(server,'ready',return_value=True),patch.object(server.threading,'Thread') as worker:
            data=dict(image=base64.b64encode((SAMPLES/'case/front.png').read_bytes()).decode(),
                      atlas=8192,grid=96,novel='case')
            self.assertEqual(server.run_job(data)[0],202)
            self.assertEqual(worker.call_args.kwargs['args'][0]['atlas'],8192)
