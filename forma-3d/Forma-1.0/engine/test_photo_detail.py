"""HD 0.6.1 regression tests with synthetic fixtures, no network or GPU."""
import base64
from io import BytesIO
from unittest import TestCase
from unittest.mock import patch
from PIL import Image
import numpy as np

from detail import source_rgb, surface_map, fit_contour
from finish import View, depth_map, score, foreground, photo_canvas, enhance, centered, remap
from refinement import surface_normals
import server


class PhotoDetail(TestCase):
    def tearDown(self):
        server.job.clear()

    def test_flat_is_neutral(self):
        im = np.full((96,96,3),122,np.uint8)
        n = surface_map(im,np.ones(im.shape[:2],bool))
        self.assertTrue(np.all(n==[128,128,255]))

    def test_relief_has_safe_boundaries(self):
        im = np.zeros((192,192,3),np.uint8)
        im[:,96:] = 255
        mask = np.ones((192,192),bool)
        mask[80:112] = False
        normals = surface_map(im,mask)
        self.assertTrue((normals[80:112]==[128,128,255]).all())
        self.assertLess(int(normals[20,95,0]),128)
        self.assertGreater(int(normals[...,2].min()),245)
        vertical = surface_map(np.transpose(im,(1,0,2)),mask.T)
        self.assertGreater(int(vertical[95,20,1]),128)

    def test_transparent_background(self):
        pixels = np.zeros((32,32,4),np.uint8)
        pixels[:,:,0]=255
        pixels[5:-5,5:-5]=[0,0,255,255]
        rgb=source_rgb(Image.fromarray(pixels),128)
        self.assertTrue(np.all(rgb[20:108,20:108,0]==0))
        self.assertTrue(np.all(rgb[21:107,21:107,2]>250))

    def test_contrast_limits(self):
        a = np.full((120,120,4),255,np.uint8)
        a[:,:60,:3]=40
        a[:,60:,:3]=180
        rgb=source_rgb(Image.fromarray(a),120)
        self.assertEqual((rgb.min(),rgb.max()),(40,180))

    def test_stripes(self):
        a=np.full((64,64,4),255,np.uint8)
        a[:,:,:3]=32
        a[:,::2,:3]=220
        b=source_rgb(Image.fromarray(a),256)
        self.assertGreater(b[20,2:-2,0].std(),48)

    def test_diagonal_edge_roughness(self):
        from detail import smooth_diagonals
        y,x=np.mgrid[:64,:64]
        a=np.where(y > .37*x+12,200,50).astype(np.uint8)
        pixels=np.asarray(Image.fromarray(a).resize((256,256),Image.Resampling.LANCZOS))
        b=smooth_diagonals(np.repeat(pixels[...,None],3,axis=2),np.ones((256,256),np.float32),4)
        def roughness(p):
            q=p.astype(float)
            d=np.maximum(np.diff(q,axis=0),0)
            centroid=(d*np.arange(255)[:,None]).sum(0)/d.sum(0)
            return np.std(np.diff(centroid[12:-12],n=2))
        self.assertLess(roughness(b[...,0]),roughness(pixels))
        self.assertTrue(np.all(b[0]==50))
        self.assertTrue(np.all(b[-1]==200))

    def test_same_shape_keeps_depth(self):
        from skimage.measure import marching_cubes
        y,x,z=np.mgrid[-1:1:40j,-1:1:40j,-1:1:40j]
        v,f,*_=marching_cubes(.7-np.sqrt(x*x+y*y+z*z),0,allow_degenerate=False)
        y,x=np.mgrid[-1.:1.:128j,-1.:1.:128j]
        a=np.full((128,128,4),255,np.uint8)
        a[(x**2+y**2)>1,3]=0
        img=Image.fromarray(a)
        v[:,0]*=.96
        result=fit_contour(v,f,img,n=192)
        self.assertTrue(np.array_equal(v[:,2],result[:,2]))
        self.assertTrue(np.all((surface_normals(v,f)*surface_normals(result,f)).sum(1)>0))
        def iou(pts):
            xy=remap(pts[:,:2],*centered(pts[:,:2],192),192)
            return score(depth_map(xy,pts[:,2],f,192,192)>-1e5,photo_canvas(img,192)[...,3]>.5)
        self.assertGreater(iou(result),iou(v))

    def test_atlas_maps(self):
        mesh={'format':'forma/1','positions':[0,0,0,1,0,0,0,1,0,0,0,1],
              'triangles':[0,2,1,0,1,3,1,2,3,2,0,3],'colors':[120,90,20]*4}
        for detail in [False,True]:
            result=enhance(mesh,resolution=1024,detail=detail,progress=lambda _:None)
            a=result['atlas']
            self.assertEqual('normal' in a,detail)
            if detail:
                image=Image.open(BytesIO(base64.b64decode(a['normal'].split(',')[1])))
                self.assertEqual(image.size,(1024,1024))
                self.assertEqual(image.mode,'RGB')
                image.verify()

    def test_api_switch(self):
        server.job.clear()
        photo=base64.b64encode((server.HERE.parent/'examples'/'corgi-input.png').read_bytes()).decode()
        with patch.object(server,'ready',return_value=True),patch.object(server.threading,'Thread') as t:
            for bad in (1,None,'1',[],{}):
                with self.assertRaises(ValueError):server.run_job({'image':photo,'detail':bad})
            with self.assertRaises(ValueError):server.run_job({'text':'chair','detail':True})
            self.assertEqual(server.run_job(dict(image=photo,grid=320,detail=True))[0],202)
            self.assertIs(t.call_args.kwargs['args'][0]['detail'],True)

