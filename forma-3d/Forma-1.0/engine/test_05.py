"""Additional release checks using local images and isolated processes."""
import base64, tempfile, time, unittest
from pathlib import Path
from unittest.mock import patch
import numpy as np
from PIL import Image
from finish import foreground, has_mask, View, shade
from hull import visual_hull
import server

def cylinder_benchmark():
    # A cylinder of height 1 and radius 0.28125 has identical orthogonal silhouettes.
    im=Image.new('RGBA',(500,850))
    im.paste((199,122,23,255),(25,25,475,825))
    with tempfile.TemporaryDirectory() as tmp:
        path=Path(tmp)/'profile.png'
        im.save(path)
        profile=foreground(path)
    assert has_mask(profile) and profile.size==(450,800)
    expected=450/800/2
    def error(rounded):
        mesh=visual_hull(dict(front=profile,right=profile),96,progress=lambda _:None,rounded=rounded)
        v=np.asarray(mesh['positions']).reshape(-1,3)
        v=v[np.abs(v[:,1])<.3]
        return float(np.mean(abs(np.hypot(v[:,0],v[:,2])/expected-1)))
    return error(False),error(True)

class Upgrades(unittest.TestCase):
    def setUp(self):
        server.job.clear()
        self.png=base64.b64encode((server.HERE.parent/'examples/corgi-input.png').read_bytes()).decode()
    def tearDown(self):
        server.job.clear()
    def test_cylinder(self):
        hard,rounded=cylinder_benchmark()
        self.assertLess(rounded,.012)
        self.assertLess(rounded,hard*.15)
    def test_preserve_high_resolution(self):
        with tempfile.TemporaryDirectory() as tmp:
            path=Path(tmp)/'stripes.png'
            a=np.zeros((32,2048,4),np.uint8)
            a[:,:,3]=255
            a[:,::2,0]=255
            Image.fromarray(a).save(path)
            self.assertEqual(foreground(path,False).width,1024)
            hi=foreground(path,False,2048)
            self.assertEqual(hi.width,2048)
            self.assertTrue(np.array_equal(np.asarray(hi),a))
    def test_project_back(self):
        v=np.array([[-1,-1,0],[1,-1,0],[1,1,0],[-1,1,0]],np.float32)
        f=np.array([[0,1,2],[0,2,3]])
        a=View('front',Image.new('RGB',(40,40),'red'),v,f,64)
        b=View('back',Image.new('RGB',(40,40),'blue'),v,f,64)
        n=np.array([[0,0,1],[0,0,-1]],np.float32)
        zeros=np.zeros_like(n)
        c=shade(zeros,n,zeros,[a,b])
        self.assertTrue(c[0,0]>.9 and c[1,2]>.9)
        self.assertTrue(c[0,2]==0 and c[1,0]==0)
    def test_fusion_settings(self):
        with patch.object(server.threading,'Thread') as worker,patch.object(server,'ready',return_value=False):
            for opts in [{'fusion':'round'},{'views':{'right':self.png},'fusion':'bad'},
                         {'fusion':'round','views':{'left':self.png}},{'fusion':'neural','views':{}}]:
                with self.assertRaises(ValueError):server.run_job(dict(image=self.png,**opts))
            self.assertEqual(server.run_job(dict(image=self.png,fusion='neural',views={'back':self.png}))[0],503)
            self.assertEqual(server.run_job(dict(image=self.png,fusion='round',views={'right':self.png}))[0],202)
            self.assertEqual(worker.call_args.kwargs['args'][0]['fusion'],'round')
    def test_cancel_cleanup(self):
        with tempfile.TemporaryDirectory() as tmp,patch.object(server,'HERE',Path(tmp)),patch.object(server,'ready',return_value=True):
            worker=Path(tmp,'infer.py')
            worker.write_text('import time\ntime.sleep(15)\n',encoding='utf8')
            data=dict(text='cup',steps=16,seed=4)
            status,item=server.run_job(data)
            self.assertEqual(status,202)
            self.assertEqual(server.cancel_job('no-match')[0],404)
            for _ in range(120):
                if server.active_worker is not None:break
                time.sleep(.025)
            self.assertIsNotNone(server.active_worker)
            self.assertEqual(server.cancel_job(item['id'])[0],202)
            for _ in range(150):
                if server.job['state']!='running':break
                time.sleep(.025)
            self.assertEqual(server.job['state'],'cancelled')
            self.assertIsNone(server.active_worker)
            self.assertEqual(server.cancel_job(item['id'])[0],409)
            self.assertNotIn('mesh',server.job)

if __name__=='__main__':
    print('Cylinder relative error, faceted and rounded',cylinder_benchmark())
    unittest.main()
