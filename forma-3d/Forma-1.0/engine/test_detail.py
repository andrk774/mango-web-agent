"""Local checks for silhouettes, projection, mesh integrity and UV export."""
import base64, unittest, json
from pathlib import Path
from io import BytesIO
from unittest.mock import patch
from PIL import Image
import numpy as np
from finish import enhance, foreground, depth_map, tidy, align
from hull import visual_hull
import server
from check_mesh import inspect

def synthetic(side):
    # Projections of a test bottle with a narrow neck and a square shoulder.
    y,x=np.mgrid[-1.1:1.1:202j,-.8:.8:152j]
    width=np.interp(y,[-1,-.89,-.84,-.50,-.26,-.2,.9,1],[.18,.22,.16,.16,.48,.54,.54,.48])
    inside=(abs(y)<1)&(abs(x)<width*(.66 if side in ('right','left') else 1))
    rgba=np.zeros((len(y),x.shape[1],4),dtype=np.uint8)
    rgba[inside]=[221,102,49,255] if side in ('front','back') else [19,172,168,255]
    rgba[inside&(abs(y-.12)<.24)]=[243,231,199,255]
    return Image.fromarray(rgba)

def projected(side):
    obj=synthetic(side)
    return obj.crop(obj.getbbox())

class Details(unittest.TestCase):
    def test_server_options(self):
        png=base64.b64encode((server.HERE.parent/'examples/corgi-input.png').read_bytes()).decode()
        server.job.clear()
        with patch.object(server.threading,'Thread') as worker:
            for extra in ({'atlas':True},{'atlas':512},{'keepParts':1},{'views':[]},
                    {'views':{'back':png}},{'views':{'right':'-'}},{'views':{'right':png,'extra':png}}):
                with self.assertRaises(ValueError):server.run_job({'image':png,**extra})
            self.assertEqual(server.run_job({'image':png,'views':{'right':png},'atlas':2048,'keepParts':True})[0],202)
            arg=worker.call_args.kwargs['args'][0]
            self.assertEqual(arg['atlas'],2048)
            self.assertIsInstance(arg['views']['right'],bytes)
            self.assertIs(arg['keepParts'],True)
        server.job.clear()
    def test_hull(self):
        for sides in [('front','right'),('front','right','back','left')]:
            v={k:projected(k) for k in sides}
            mesh=visual_hull(v,48,progress=lambda _:None)
            points=np.array(mesh['positions']).reshape(-1,3)
            x,y,z=np.ptp(points,axis=0)
            self.assertTrue(.94<y<1.05 and .47<x<.60 and .58<z/x<.75)
            m=enhance(mesh,v,resolution=0,progress=lambda _:None)
            colors=np.array(m['colors']).reshape(-1,3)
            self.assertGreater((colors[:,0]>200).sum(),50)
            self.assertGreater((colors[:,0]<80).sum(),50)
    def test_bad_views(self):
        with self.assertRaisesRegex(ValueError,'Missing mask'):
            visual_hull({'front':projected('front'),'right':Image.new('RGBA',(80,80),'white')},48)
        with self.assertRaisesRegex(ValueError,'Missing view'):visual_hull({'front':projected('front')},48)
    def test_depth(self):
        xy=np.array([[1,1],[12,1],[1,12]]*2,float)
        z=np.array([2,2,2,1,1,1],float)
        self.assertAlmostEqual(depth_map(xy,z,np.arange(6).reshape(-1,3),16,16)[4,4],2,5)
    def test_keep_parts(self):
        v=np.array([[0,0,0],[1,0,0],[0,1,0],[4,0,0],[5,0,0],[4,1,0]],np.float32)
        f=np.arange(6).reshape(-1,3)
        self.assertEqual(tidy(v,f,v,True)[3],1)
        self.assertEqual(tidy(v,f,v,False)[3],0)
    def test_atlases(self):
        # Read the exact meshes the installed editor opens. The source tree
        # can have symlinks to an older checkout, absent on a user's machine.
        import tempfile,zlib
        folder=tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        source=(server.HERE.parent/'Forma.html').read_text(encoding='utf8')
        samples=json.loads(source.split('window.FORMA_SAMPLES=',1)[1].split(';',1)[0])
        for key,name in [('corgi-detail','Корги · фото'),('mushroom-detail','Гриб · текст')]:
            path=Path(folder.name)/(key+'.forma.json')
            path.write_bytes(zlib.decompress(base64.b64decode(samples[name],validate=True)))
            m=json.loads(path.read_bytes())
            a=m['atlas']
            self.assertTrue(np.array_equal(np.array(a['map'])[a['triangles']],m['triangles']))
            self.assertEqual(len(a['uv']),2*len(a['map']))
            im=Image.open(BytesIO(base64.b64decode(a['png'].split(',')[1])))
            self.assertEqual(im.size,(1024,1024))
            im.verify()
            result=inspect(path)
            for k in ('edge_incidence_errors','orientation_errors','zero_area_triangles'):
                self.assertEqual(result[k],0)
            self.assertGreater(result['signed_volume_raw'],0)
if __name__=='__main__':unittest.main()
