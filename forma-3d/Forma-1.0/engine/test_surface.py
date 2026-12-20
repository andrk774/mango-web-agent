"""Regression checks for adaptive evaluation and normal filtering."""
import unittest, base64
from unittest.mock import patch
from pathlib import Path
import numpy as np
from scipy.ndimage import gaussian_filter
from skimage.measure import marching_cubes
from refinement import fair, surface_normals
from sampling import density
import server

class Surface(unittest.TestCase):
    def values(self,n,adaptive):
        def field(i):
            x=i//(n*n)-n*.5
            y=(i//n)%n-n*.5
            z=i%n-n*.5
            return n*.24-np.sqrt(x*x+y*y+z*z)
        return density(n,field,lambda _:None,adaptive)
    def test_coarse_and_dense(self):
        n=128
        a,na=self.values(n,False)
        b,nb=self.values(n,True)
        self.assertEqual(na,n**3)
        self.assertLess(nb,na//2)
        u=gaussian_filter(a,.54)
        v=gaussian_filter(b,.54)
        self.assertTrue(np.array_equal(u>0,v>0))
        p,f,*_=marching_cubes(u,0.)
        q,g,*_=marching_cubes(v,0.)
        self.assertTrue(np.array_equal(f,g))
        self.assertTrue(np.array_equal(p,q))
    def test_small_is_dense(self):
        a,n=self.values(96,True)
        self.assertEqual(n,96**3)
        self.assertTrue(np.array_equal(a,self.values(96,False)[0]))
    def test_thin_when_no_coarse_hit(self):
        def feature(i):return np.where(i==129,2.,-5.)
        v,count=density(128,feature,lambda _:None)
        self.assertEqual(count,128**3)
        self.assertEqual(v.ravel()[129],2)
    def test_sharp_edges(self):
        v=np.array([[x,y,z] for x in (0.,1.) for y in (0.,1.) for z in (0.,1.)],np.float32)
        f=np.array([[0,1,3],[0,3,2],[4,6,7],[4,7,5],[0,4,5],[0,5,1],[2,3,7],[2,7,6],
                    [0,2,6],[0,6,4],[1,5,7],[1,7,3]])
        self.assertTrue(np.array_equal(v,fair(v,f)))
    def test_open_boundary_and_plane(self):
        y,x=np.mgrid[0:13,0:13]
        v=np.stack((x,y,np.zeros_like(y)),axis=-1).reshape(-1,3).astype(np.float32)
        ids=np.arange(len(v)).reshape(x.shape)
        a=ids[:-1,:-1].ravel()
        f=np.vstack((np.stack((a,a+1,a+14),1),np.stack((a,a+14,a+13),1)))
        self.assertTrue(np.array_equal(v,fair(v,f)))
        v[ids[6,6],2]=.15
        v[ids[0,6],2]=.1
        u=fair(v,f)
        self.assertLess(abs(u[ids[6,6],2]),.15)
        self.assertTrue(np.array_equal(v[ids[0]],u[ids[0]]))
        self.assertTrue(np.all((surface_normals(v,f)*surface_normals(u,f)).sum(1)>0))
        self.assertLessEqual(np.linalg.norm(u-v,axis=1).max(),.0031*12.)
    def test_hd_keeps_better_framing(self):
        from PIL import Image
        from finish import align_hd
        obj=Image.new('RGBA',(64,64),'white')
        square=np.array([[0,0,0],[1,0,0],[1,1,0],[0,1,0]],np.float32)
        f=np.array([[0,1,2],[0,2,3]])
        start=square*np.array([.6,1.,1.])
        with patch('finish.align',side_effect=[square,start]) as fit:
            out=align_hd(start,f,obj)
            self.assertTrue(np.array_equal(out,square))
            self.assertEqual([call.args[-1] for call in fit.call_args_list],[256,512])
    def test_hd_api(self):
        png=base64.b64encode((server.HERE.parent/'examples'/'corgi-input.png').read_bytes()).decode()
        server.job.clear()
        self.addCleanup(server.job.clear)
        with patch.object(server,'ready',return_value=True),patch.object(server.threading,'Thread') as thread:
            item=dict(image=png,grid=320,atlas=4096,engine='auto',adaptive=True,refine=True)
            for change in [dict(grid=400),dict(atlas=16384)]:
                with self.assertRaises(ValueError):server.run_job(dict(item,**change))
            self.assertEqual(server.run_job(item)[0],202)
            body=thread.call_args.kwargs['args'][0]
            self.assertEqual((body['grid'],body['atlas']),(320,4096))
            self.assertTrue(body['adaptive'] and body['refine'])
    def test_hd_alpha(self):
        from finish import View
        from PIL import Image
        v=np.array([[-1.,-1.,0.],[1.,-1.,0.],[0.,1.,0.]],np.float32)
        pixels=np.zeros((12,12,4),dtype=np.uint8)
        pixels[:,:,0]=255
        pixels[3:8,3:8]=[0,0,255,255]
        with patch('finish.depth_map',return_value=np.zeros((2,2))):
            view=View('front',Image.fromarray(pixels),v,np.array([[0,1,2]]),n=769)
        self.assertEqual(view.rgb[:,:,0].max(),0.)
        self.assertGreater(view.rgb[4,4,2],250)
    def test_api_contract(self):
        for body in [dict(image='',adaptive=1),dict(image='',refine=2),dict(adaptive=True,text='chair')]:
            with self.assertRaises(ValueError):server.run_job(body)

if __name__=='__main__':unittest.main()
