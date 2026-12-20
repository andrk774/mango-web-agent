import base64,unittest
from io import BytesIO
from PIL import Image
from unittest.mock import patch
import numpy as np
import server
from unwrap import unwrap,png,decode

class UnwrapTests(unittest.TestCase):
    def setUp(self):
        self.part=dict(v=[0,0,0,1,0,0,1,1,0,0,1,0],f=[0,1,2,0,2,3])
        self.request=dict(size=1024,padding=4,mode='primary',parts=[self.part])
    def test_duplicated_uv_edges(self):
        # Two parts with independent UV islands must not share an atlas region.
        self.request['parts'].append(self.part.copy())
        out=unwrap(self.request)
        self.assertEqual(len(out['parts']),2)
        self.assertEqual(out['faces'],4)
        self.assertGreaterEqual(out['charts'],2)
        self.assertGreater(out['coverage'],0)
        for record in out['parts']:
            self.assertEqual(np.array(record['map'])[record['f']].tolist(),self.part['f'])
            self.assertTrue(all(0<=x<=1 for x in record['uv']))
        self.assertEqual(decode(out['layout']).shape,(1024,1024,4))
    def test_bake_orientation(self):
        self.part.update(image=0,uv=[0,0,1,0,1,1,0,1])
        pic=Image.new('RGBA',(32,32),'red')
        pic.paste('blue',(0,16,32,32))
        self.request.update(images=[png(pic)])
        out=unwrap(self.request)
        data=decode(out['texture'])
        p=out['parts'][0]
        f=np.array(p['f']).reshape(-1,3)
        u=np.array(p['uv']).reshape(-1,2)
        for i,expected in enumerate([[0,0,255,255],[255,0,0,255]]):
            x,y=u[f[i]].mean(0)
            self.assertEqual(data[int((1-y)*1024),int(x*1024)].tolist(),expected)
    def test_island_layout_samples(self):
        self.part.update(v=[0,0,0,1,0,0,.49,.003,0,.44,.75,0])
        out=unwrap(self.request)
        a=out['parts'][0]
        uv=np.array(a['uv']).reshape(-1,2)
        uv[:,1]=1-uv[:,1]
        triangles=uv[np.array(a['f']).reshape(-1,3)]
        x,y=np.floor(triangles.mean(1)*1024).astype(int).T
        self.assertTrue(decode(out['layout'])[y,x,3].all())
    def test_secondary(self):
        self.request['mode']='secondary'
        self.assertNotIn('texture',unwrap(self.request))
    def test_reject_input(self):
        for args in ({'parts':[]},{'mode':'x'},{'size':5000},{'padding':-1},
                     {'parts':[dict(self.part,f=[0,-1,7])]}, {'parts':[dict(self.part,f=[1,1,0])]},
                     {'parts':[dict(self.part,v=[0,float('nan'),0])]}):
            with self.assertRaises(ValueError):unwrap(dict(self.request,**args))
    def test_single_worker(self):
        server.job.clear()
        self.addCleanup(server.job.clear)
        with patch.object(server.threading,'Thread'):
            code,task=server.start_uv(self.request)
            self.assertEqual(code,202)
            self.assertEqual(server.start_uv(self.request)[0],409)
            self.assertEqual(server.cancel_job(task['id'])[0],202)

if __name__=='__main__':unittest.main()
