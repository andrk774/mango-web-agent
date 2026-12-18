"""Checks for one-image reconstruction and camera conventions."""
from pathlib import Path
from unittest.mock import patch,Mock
from tempfile import TemporaryDirectory
import unittest,base64
from PIL import Image
import numpy as np
import novel,vision,server,mesh_cache
from finish import has_mask
from reconstruct import bounds
DATA=Path(__file__).resolve().parent.parent/'examples'

class Tests(unittest.TestCase):
    def test_views_and_crossings(self):
        field=np.full((8,8,8),-1,'f4')
        field[2,3,4]=1
        for key,xy in zip(novel.CAMERAS,[(4,2),(4,3),(4,5),(4,4),(4,2),(3,2)]):
            mask,indices=novel.camera_rays(field,key)
            self.assertEqual(tuple(np.argwhere(mask)[0]),xy)
            axis,sign=novel.CAMERAS[key][-2:]
            expected=np.array([2.,3.,4.])
            expected[axis]+=.5*sign
            np.testing.assert_allclose(indices[0],expected)
    def test_frontmost(self):
        field=np.full((10,10,10),-1,'f4')
        field[2,2,[2,7]]=1
        for key,z in [('front',7.5),('back',1.5)]:
            self.assertEqual(novel.camera_rays(field,key)[1][0,2],z)
    def test_matte_priority(self):
        with patch.object(vision,'matte',side_effect=AssertionError):
            obj,k=novel.object_photo(DATA/'pawn/front.png',True,False)
            self.assertEqual(k,'alpha')
            self.assertTrue(has_mask(obj))
            with TemporaryDirectory() as folder:
                p=Path(folder)/'input.png'
                pic=Image.new('RGB',(512,512),'white')
                pic.paste(obj,(75,75),obj)
                pic.save(p)
                self.assertEqual(novel.object_photo(p,True,False)[1],'plain')
                self.assertEqual(novel.object_photo(p,False,False)[1],'none')
    def test_side_disagreement(self):
        vol=np.full((32,)*3,-1,'f4')
        vol[3:-3,3:-3,3:-3]=1
        box=bounds(vol)
        img=Image.new('RGBA',(32,32),'red')
        self.assertTrue(novel.side_check(vol,box,vol,box,img)[2])
        sparse=vol.copy()
        sparse[6:-6]=-1
        self.assertFalse(novel.side_check(sparse,box,vol,box,img)[2])
    def test_no_geometry_on_side(self):
        obj,_=novel.object_photo(DATA/'pawn/front.png',True,False)
        field=np.ones((12,)*3,'f4')
        net=Mock()
        net.field.side_effect=ValueError('No surface')
        depth=np.zeros((16,16),'f4')
        with patch.object(vision,'depth',return_value=(depth,depth>0)),patch.object(novel,'synthesize',return_value=obj):
            guide,count=novel.prepare(net,dict(front=field),dict(front=bounds(field)),
                      dict(front=None),obj,lambda m:None,'free','alpha',12)
        self.assertTrue(guide['info']['sideEmpty'])
        self.assertFalse(guide['info']['sideAccepted'])
        self.assertIsNone(guide['side'])
        self.assertEqual(count,0)
    def test_round_validation(self):
        obj,_=novel.object_photo(DATA/'pawn/front.png',True,False)
        self.assertTrue(novel.single_profile(obj,{},None,'round'))
        self.assertFalse(novel.single_profile(obj,{},None,'free'))
        with self.assertRaisesRegex(ValueError,'Round profile'):
            novel.single_profile(Image.new('RGBA',(90,70),'green'),{},None,'round')
        other,_=novel.object_photo(DATA/'case/front.png',True,False)
        with self.assertRaisesRegex(ValueError,'Round profile'):
            novel.single_profile(other,{},None,'round')
    def test_depth_residual(self):
        x,y,z=np.indices((42,42,42),dtype='f4')
        vol=np.minimum(z-5,22+.24*x+.008*y*y-z).clip(-3,3)
        planes={0:np.full((42,42),7)}
        guide={'side':None,'info':{'roundBody':False,'depthApplied':False},'depth':np.ones((36,36),'f4')}
        before=vol.copy()
        novel.adjust(vol,[36]*3,planes,guide)
        np.testing.assert_array_equal(vol,before)
        guide['depth']=(x[3:-3,3:-3,0]/42).T.copy()
        novel.adjust(vol,[36]*3,planes,guide)
        self.assertTrue(guide['info']['depthApplied'])
        np.testing.assert_array_equal(vol[:,:,:12],before[:,:,:12])
        self.assertGreater(np.max(abs(vol-before)),0)
    def test_request(self):
        image=base64.b64encode((DATA/'pawn/front.png').read_bytes()).decode()
        with patch.object(server,'job',{}),patch.object(server,'ready',return_value=True),patch.object(server.threading,'Thread') as th:
            for extra in [dict(delight=2),dict(faceBudget=12345),dict(upscale=1),dict(novel='unknown'),dict(recover=True),dict(views={}),dict(engine='trellis'),dict(fusion='neural')]:
                with self.assertRaises(ValueError):server.run_job(dict({'image':image,'novel':'auto'},**extra))
            self.assertEqual(server.run_job(dict(image=image,novel='free'))[0],202)
            job=th.call_args.kwargs['args'][0]
            self.assertEqual(job['novel'],'free')
            self.assertEqual(job['engine'],'triposr')
    def test_cache(self):
        with TemporaryDirectory() as tmp,patch.object(mesh_cache,'MODELS',Path(tmp)):
            (Path(tmp)/'triposr-q8.pt').touch()
            keys={mesh_cache.key_for('triposr',dict(image=b'a',grid=96,novel=k)) for k in [None,'auto','free','round']}
            self.assertEqual(len(keys),4)
            base=dict(image=b'a',grid=96,novel='free')
            for option in [dict(upscale=True),dict(delight=True),dict(faceBudget=480000)]:
                self.assertNotIn(mesh_cache.key_for('triposr',dict(base,**option)),keys)
    def test_light_and_alpha(self):
        from preprocess import prepare_input
        arr=np.zeros((128,160,4),'uint8')
        arr[:,:,0:3]=np.linspace(60,188,160,dtype='uint8')[None,:,None]
        arr[10:-10,10:-10,3]=255
        obj=Image.fromarray(arr)
        flat=np.asarray(prepare_input(obj,delight=True))
        np.testing.assert_array_equal(arr[:,:,3],flat[:,:,3])
        self.assertLess(flat[60,12:-12,0].std(),.85*arr[60,12:-12,0].std())
        self.assertIs(obj,prepare_input(obj))
        self.assertEqual(prepare_input(obj,True,True).size,(320,256))
        self.assertEqual(prepare_input(obj.resize((700,42)),True).size,(1024,61))
    def test_budget(self):
        from reconstruct import remesh
        axis=np.linspace(-1,1,80,dtype='f4')
        vol=.75-np.sqrt(axis[:,None,None]**2+axis[None,:,None]**2+axis[None,None,:]**2)
        field={'front':vol}
        guide=dict(faceBudget=100000,info=dict(roundBody=False),side=None)
        v,f,uv,fill,grid,rot=remesh(field,{'front':bounds(vol)},{},160,guide=guide)
        self.assertLessEqual(len(f),100000)
        self.assertLess(grid,160)
        self.assertTrue(np.isfinite(v).all())
    @unittest.skipUnless(vision.ready(),'weights not installed')
    def test_depth_weights(self):
        im,_=novel.object_photo(DATA/'pawn/front.png',True,False)
        z,mask=vision.depth(im)
        self.assertTrue(np.isfinite(z).all())
        self.assertGreater(np.ptp(z[mask]),.9)
        self.assertTrue(novel.single_profile(im,{'front':np.array([[1,50],[1,90],[1,50]])},z,'auto'))
    @unittest.skipUnless(vision.ready(),'weights not installed')
    def test_matte_weights(self):
        im=Image.open(DATA/'corgi-input.png').convert('RGBA')
        im.putalpha(255)
        obj,k=vision.matte(im)
        self.assertEqual(k,'u2netp')
        self.assertTrue(has_mask(obj))
if __name__=='__main__':unittest.main()
