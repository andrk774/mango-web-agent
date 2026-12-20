"""0.7 regression cases. All volumes are synthetic and need no weights."""
from pathlib import Path
from unittest import TestCase
from unittest.mock import patch
from tempfile import TemporaryDirectory
import base64
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from skimage.measure import marching_cubes
import mesh_cache, server
from finish import foreground, centered, depth_map, remap, photo_canvas, score, View
from reconstruct import orient, bounds, remesh, masks_for
from relief import emboss, split
from refinement import surface_normals

ROOT=Path(__file__).resolve().parents[1]/'examples'/'rear'

def incidence(f,n):
    edges=(f.astype('int64')*n+np.roll(f,-1,axis=1)).ravel()
    reverse=edges%n*n+edges//n
    return (np.array_equal(np.sort(edges),np.sort(reverse))
            and len(np.unique(edges))==len(edges))

def sphere():
    x,y,z=np.mgrid[-1:1:34j,-1:1:34j,-1:1:34j]
    return (.71-np.sqrt(x*x+y*y+z*z)).astype('float32')*25

class Recovery(TestCase):
    def tearDown(self):server.job.clear()

    def test_local_frames(self):
        q=np.zeros((7,7,7),np.float32)
        q[1,4,5]=1.
        for name,pt in dict(front=(4,5,1),back=(2,5,5),right=(1,5,2),
                            left=(5,5,4),mirror=(2,5,1)).items():
            self.assertEqual(orient(q,name)[pt],1)

    def test_side_profile_restores_missing_handle(self):
        # The starting volume has no hole and no appendages at all.
        names=['front','right','back']
        photos={k:foreground(ROOT/(k+'.png')) for k in names}
        fields={name:sphere() for name in names}
        boxes={k:bounds(x) for k,x in fields.items()}
        v,f,uvw,filled,grid,axial=remesh(fields,boxes,photos,96)
        self.assertTrue(axial)
        self.assertTrue(incidence(f,len(v)))
        self.assertEqual(2*len(v),len(f))  # one through-hole
        p=v[:,[2,1]]*np.array([-1,1],np.float32)
        n=224
        xy=remap(p,*centered(p,n),n)
        mask=depth_map(xy,v[:,0],f,n,n)>-1e5
        target=photo_canvas(photos['right'],n)[...,3]>.5
        self.assertGreater(score(mask,target),.93)
        self.assertGreater(score(ndi.binary_fill_holes(mask)^mask,ndi.binary_fill_holes(target)^target),.83)

    def test_inner_colour(self):
        from reconstruct import line_vessel
        v=np.array([[-.5,.5,0],[.5,.5,0],[.45,0,0],[.5,0,0],[0,-.43,0]],np.float32)
        normals=np.array([[-1,0,0],[1,0,0],[-1,0,0],[1,0,0],[0,1,0]],np.float32)
        c=np.zeros((5,3),np.uint8)
        line_vessel(v,normals,c,Image.new('RGBA',(24,24),(12,65,211,255)))
        self.assertTrue(np.all(c[[2,4]]==[12,65,211]))
        self.assertTrue(np.all(c[[0,1,3]]==0))

    def test_hollow_floor(self):
        names=['front','right','back']
        photos={k:foreground(ROOT/(k+'.png')) for k in names}
        fields={name:sphere() for name in names}
        boxes={k:bounds(x) for k,x in fields.items()}
        for wall in [3,5,8]:
            v,f,*_=remesh(fields,boxes,photos,96,wall)
            self.assertTrue(incidence(f,len(v)))
            p=v[:,[0,2]]
            uv=remap(p,*centered(p,192),192)
            above=depth_map(uv,v[:,1],f,192,192)
            # Rays near the axis enter through the top, hit the floor and
            # terminate above the outer base. The rim extends to full height.
            self.assertAlmostEqual(float(above[75,96]),-.5+1.38*wall/100,delta=.01)
            self.assertGreater(above.max(),.46)
        with self.assertRaisesRegex(ValueError,'Vessel profile'):
            remesh(fields,boxes,{'front':photos['front']},96,5)

    def test_general_blend(self):
        fields={'front':sphere(),'mirror':sphere()}
        v,f,uvw,filled,grid,axial=remesh(fields,{k:bounds(a) for k,a in fields.items()},{},64)
        self.assertFalse(axial)
        self.assertTrue(incidence(f,len(v)))
        self.assertTrue(np.isfinite(uvw).all())
        self.assertEqual(2*len(v)-len(f),4)

    def test_incompatible_masks(self):
        src=np.zeros((72,64,4),np.uint8)
        src[:,:16]=255
        pic=Image.fromarray(src)
        with self.assertRaisesRegex(ValueError,'Opposite'):
            masks_for(dict(front=pic,back=pic),[64,72,64])

    def test_closed_matte(self):
        a=np.full((160,160,3),245,np.uint8)
        a[12:-12,12:-12]=[14,61,77]
        a[50:-50,55:-55]=245
        a[26:28,26:28]=245
        with TemporaryDirectory() as d:
            p=Path(d)/'matte.png'
            Image.fromarray(a).save(p)
            self.assertEqual(foreground(p).getpixel((68,68))[3],255)
            im=foreground(p,openings=True)
            self.assertLess(im.getpixel((68,68))[3],8)
            self.assertGreater(im.getpixel((15,15))[3],245)

    def test_cache(self):
        with TemporaryDirectory() as d,patch.object(mesh_cache,'MODELS',Path(d)):
            for k in mesh_cache.HASHES:(Path(d)/k).write_bytes(b'x')
            def key(**kw):return mesh_cache.key_for('triposr',dict(image=b'x',grid=160,**kw))
            k=key(fusion='volume',views=dict(right=b'a',back=b'b'))
            self.assertEqual(k,key(fusion='volume',views=dict(back=b'b',right=b'a'),relief=33))
            self.assertNotEqual(k,key(fusion='volume',views=dict(right=b'a',back=b'c')))
            self.assertNotEqual(k,key(fusion='volume',views=dict(right=b'a',back=b'b'),wall=3))
            self.assertNotEqual(k,key(fusion='neural',views=dict(right=b'a',back=b'b')))
            self.assertNotEqual(key(),key(recover=True))
            self.assertNotEqual(key(recover=True),key(recover=True,openings=True))

    def test_requests(self):
        pic=base64.b64encode((ROOT/'front.png').read_bytes()).decode()
        with patch.object(server,'ready',return_value=True),patch.object(server.threading,'Thread') as worker:
            for kw in [dict(recover=True),dict(fusion='volume',views=dict(left=pic))]:
                server.job.clear()
                self.assertEqual(server.run_job(dict(image=pic,relief=30,**kw))[0],202)
                req=worker.call_args.kwargs['args'][0]
                self.assertEqual(req['engine'],'triposr')
                self.assertEqual(req['relief'],30)
            server.job.clear()
            for kw in [dict(wall=3),dict(wall=777),dict(wall=3,fusion='volume',views=dict(back=pic)),dict(relief=True),dict(relief=-1),dict(relief=101),dict(recover=1),dict(openings=True),dict(recover=True,openings=True,cutout=False),
                       dict(recover=True,engine='trellis'),dict(fusion='volume'),
                       dict(fusion='volume',views={}),dict(recover=True,views=dict(right=pic))]:
                with self.assertRaises(ValueError):server.run_job(dict(image=pic,**kw))

    def test_conforming_splits(self):
        v,f,*_=marching_cubes(sphere(),0.,allow_degenerate=False)
        rng=np.random.default_rng(5)
        for budget in (0,2,22,500,5000):
            u,g,c=split(v,f,v*.1,rng.random(len(v)),len(f)+budget)
            self.assertTrue(incidence(g,len(u)))
            self.assertLessEqual(len(g),len(f)+budget)
            self.assertEqual(len(c),len(u))
            def area(a,b):return np.linalg.norm(surface_normals(a,b),axis=1).sum()
            self.assertAlmostEqual(area(v,f)/area(u,g),1,places=5)

    def test_visible_relief(self):
        v,f,*_=marching_cubes(sphere(),0.,allow_degenerate=False)
        f=f[:,::-1].copy()
        a=np.full((192,192,4),255,np.uint8)
        a[:,::4,:3]=8
        view=View('front',Image.fromarray(a),v,f,384)
        u,g,c,h=emboss(v,f,v*.02,[view],65)
        self.assertIs(type(h),float)
        self.assertGreater(h,1.e-6)
        self.assertLessEqual(h,.0035*.65+1.e-7)
        self.assertTrue(incidence(g,len(u)))
        back=v[:,2]<16
        self.assertTrue(np.array_equal(u[:len(v)][back],v[back]))
        self.assertEqual(emboss(v,f,v*.02,[],65)[-1],0)
        plain=View('front',Image.new('RGBA',(96,96),'white'),v,f,256)
        self.assertEqual(emboss(v,f,v*.02,[plain],100)[-1],0)

