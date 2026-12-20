import unittest,tempfile,json,struct
from pathlib import Path
from unittest.mock import Mock,patch
import native,hardware,server
import numpy as np
from finish import balance

class Production(unittest.TestCase):
 def test_rig(self):
    rig=native.camera_rig(['left','image','back','right'])
    self.assertEqual([x['file_path'] for x in rig['frames']],['image.png','right.png','back.png','left.png'])
    for frame in rig['frames']:
        a=np.array(frame['transform_matrix'])
        self.assertAlmostEqual(np.linalg.det(a),1)
        np.testing.assert_allclose(a[:3,3]/np.linalg.norm(a[:3,3]),a[:3,2])
    for n in (0,91):
        with self.assertRaises(ValueError):native.camera_rig(['image','left'],n)
 def test_views(self):
    root=Path(__file__).resolve().parents[1]/'examples/pawn'
    with tempfile.TemporaryDirectory() as d:
        native.prepare_views(dict(image=root/'front.png',right=root/'90.png'),Path(d),40)
        self.assertTrue(Path(d,'right.png').is_file())
        self.assertEqual(len(json.loads(Path(d,'transforms.json').read_text())['frames']),2)
 def test_sf_geometry(self):
    with tempfile.TemporaryDirectory() as d:
        p=Path(d,'mesh.obj')
        p.write_text('mtllib temp.mtl\nv 0 0 0\nv 0 0 1\nv 1 0 0\nf 1/2/3 2 3')
        self.assertEqual(native.geometry(p,Path(d,'flat.obj'))['triangles'],1)
        self.assertNotIn('mtllib',Path(d,'flat.obj').read_text())
        p.write_text('v 1 2 3\nf 1 2 3')
        with self.assertRaises(ValueError):native.geometry(p,Path(d,'invalid.obj'))
 def test_native_policy(self):
    card=dict(cuda=True,total=16000,free=15000,uid='GPU-test',name='demo')
    with patch.object(native,'installed',return_value=True),patch.object(hardware,'detect',return_value=[card]):
        self.assertEqual(server.routes_for({'engine':'pixal'})[0][0],'pixal')
        self.assertEqual(server.routes_for({'engine':'auto','views':{'back':b'file'}})[0][0],'pixal_mv')
        self.assertEqual(native.choose([dict(card,free=1000)],'pixal')[0],None)
        with patch.object(native,'installed',return_value=False):
            self.assertEqual(server.routes_for({'engine':'pixal'})[0][0],'triposr')
 def test_exposure(self):
    front=Mock();side=Mock();front.read.return_value=np.full((64,3),.55),np.ones(64);side.read.return_value=np.full((64,3),.5),np.ones(64)
    balance([front,side],np.zeros((64,3)),np.zeros((64,3)))
    self.assertAlmostEqual(side.gain,1.1)
    side.gain=1;side.read.return_value=np.full((64,3),.5),np.zeros(64)
    balance([front,side],np.zeros((64,3)),np.zeros((64,3)))
    self.assertEqual(side.gain,1)
 def test_glb(self):
    with tempfile.TemporaryDirectory() as t:
        p=Path(t,'test.glb')
        obj={'buffers':[{}],'meshes':[{'primitives':[{'attributes':{'POSITION':0}}]}],'accessors':[{'count':3}]}
        head=json.dumps(obj).encode()
        p.write_bytes(struct.pack('<4sIII4s',b'glTF',2,len(head)+32,len(head),b'JSON')+head+struct.pack('<I4sI',4,b'BIN\0',0))
        self.assertEqual(native.inspect_glb(p)['triangles'],1)
        p.write_bytes(p.read_bytes()[:-2])
        with self.assertRaises(ValueError):native.inspect_glb(p)
