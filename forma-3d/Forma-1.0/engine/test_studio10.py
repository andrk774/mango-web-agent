import unittest,tempfile,sys,base64,json,struct
from unittest.mock import patch,Mock
from pathlib import Path
from types import SimpleNamespace
import numpy as np
from PIL import Image
import selection,native,gpu_worker as gpu,server,hardware,mesh_cache
from finish import foreground

ROOT=Path(__file__).resolve().parents[1]/'examples/case'
def cube():
    v=np.array([[x,y,z] for x in (-1,1) for y in (-1,1) for z in (-1,1)],'f4')
    f=np.array([[0,1,3],[0,3,2],[4,5,7],[4,7,6],[4,6,0],[2,6,0],[5,7,1],[3,7,1],[4,5,0],[1,5,0],[6,7,2],[3,7,2]],'i4')
    return v,f,np.ones_like(v)

class Rank(unittest.TestCase):
 def setUp(self):
    self.image=Image.new('RGBA',(64,64),'green')
    self.image.info['isolated']=True
 def test_masks(self):
    v,f,c=cube()
    front=selection.evaluate(v,f,self.image)
    thin=selection.evaluate(v*[.35,1,1],f,self.image)
    self.assertGreater(front['score'],thin['score'])
    self.assertEqual(front['badEdges'],0)
    self.assertEqual(selection.evaluate(v,f[:-1],self.image)['badEdges'],3)
    side=selection.evaluate(v,f,self.image,dict(right=self.image))
    self.assertGreater(side['predicted']['right'],.94)
 def test_memory(self):
    with tempfile.TemporaryDirectory() as d,patch.object(mesh_cache,'MODELS',Path(d)):
        (Path(d)/'triposr-q8.pt').touch()
        base=dict(image=b'front',novel='auto',grid=96)
        keys=[mesh_cache.key_for('triposr',dict(base,**k)) for k in ({},{'compare':True},{'compare':True,'guides':{'back':b'A'}},{'compare':True,'guides':{'back':b'B'}})]
        self.assertEqual(len(set(keys)),4)
 def test_paired_only(self):
    total=np.ones((38,38,38),'f4')
    other={'right':foreground(ROOT/'right.png')}
    selection.add_prior(total,[32]*3,other,2)
    self.assertTrue(np.all(total==1))
    other['left']=foreground(ROOT/'left.png')
    selection.add_prior(total,[32]*3,other,2)
    self.assertLess(total.min(),1)
    self.assertTrue(np.all(total[:,:,-1]==1))
 def test_nonempty_ranking(self):
    import reconstruct
    field=((((np.indices((36,36,36))-18)**2).sum(0)<210)*5.-2.).astype('f4')
    volumes={'front':field,'mirror':field}
    boxes={k:reconstruct.bounds(v) for k,v in volumes.items()}
    photo=foreground(ROOT/'front.png')
    other={k:foreground(ROOT/(k+'.png')) for k in ['right','left','back']}
    guide=dict(info=dict(roundBody=False),side=None,depth=np.zeros((36,36),'f4'))
    selection.rank(volumes,boxes,{'front':photo},96,guide,other,lambda *_:None)
    rank=guide['info']['ranking']
    self.assertEqual(len(rank['candidates']),3)
    self.assertEqual(set(rank['candidates'][0]['predicted']),set(other))
    self.assertEqual(rank['chosen'],max(rank['candidates'],key=lambda x:x['score'])['name'])
 def test_chosen_seed(self):
    calls=[]
    def run(*a,seed,**kw):
        calls.append(seed)
        v,f,c=cube()
        if seed!=43:v[:,0]*=.5
        return v,f,c
    o=SimpleNamespace(compare=True,grid=96,guided=False,engine='hunyuan')
    arrays,info=gpu.choose_mesh(o,None,None,None,self.image,run)
    self.assertEqual(calls,[17,43,101])
    self.assertEqual(info['seed'],43)
    self.assertEqual(len(info['ranking']['candidates']),3)
    self.assertEqual(np.ptp(arrays[0][:,0]),2)
 def test_recover_gpu_color(self):
    o=SimpleNamespace(compare=True,grid=96,guided=False,engine='trellis',out=Path('a.json'),budget=100000,pbr=True,atlas=4096)
    with patch.object(gpu,'export_material',side_effect=ValueError):
        arrays,info=gpu.choose_mesh(o,Mock(),None,None,self.image,lambda *a,**k:cube())
        self.assertTrue(info['bakeFailed'])
        self.assertEqual(len(arrays[0]),8)
 def test_maps(self):
    with tempfile.TemporaryDirectory() as d:
        p=Path(d)/'mesh.glb'
        obj={'buffers':[{}],'meshes':[{'primitives':[{'attributes':{'POSITION':0,'TEXCOORD_0':1},'material':0}]}],'accessors':[{'count':3},{'count':3}],
             'materials':[{'pbrMetallicRoughness':{'baseColorTexture':{'index':0},'metallicRoughnessTexture':{'index':1}}}],
             'textures':[{'source':0},{'source':1}],'images':[{'bufferView':0},{'bufferView':1}]}
        def write():
            meta=json.dumps(obj).encode()
            p.write_bytes(struct.pack('<4sIII4s',b'glTF',2,len(meta)+32,len(meta),b'JSON')+meta+struct.pack('<I4sI',4,b'BIN\0',0))
        write()
        fake=Mock()
        with patch.dict(sys.modules,{'o_voxel':fake}):
            gpu.export_material(Mock(faces=[1]),p,8192,480000)
            params=fake.postprocess.to_glb.call_args.kwargs
            self.assertEqual((params['texture_size'],params['decimation_target']),(4096,480000))
        obj['textures'][1]['source']=0
        write()
        with self.assertRaisesRegex(ValueError,'Missing PBR'):native.inspect_glb(p,require_pbr=True)

class Jobs(unittest.TestCase):
 def setUp(self):
    server.job.clear()
    self.addCleanup(server.job.clear)
    self.photo=(ROOT/'front.png').read_bytes()
 def test_inputs(self):
    base=dict(image=base64.b64encode(self.photo).decode(),novel='auto',engine='trellis')
    with patch.object(server,'ready',return_value=True),patch.object(server.threading,'Thread') as thread:
        for extra in [dict(autoViews='y'),dict(compare=1),dict(novel='round')]:
            with self.assertRaises(ValueError):server.run_job(dict(base,**extra))
        self.assertEqual(server.run_job(base)[0],202)
        payload=thread.call_args.kwargs['args'][0]
        self.assertEqual(payload['engine'],'trellis')
        self.assertTrue(payload['compare'] and payload['autoViews'])
 def test_gpu_params(self):
    params=[]
    def gpu_fn(kind,card,argv):
        params.extend(argv)
        self.assertTrue(Path(argv[argv.index('--image')+1]).is_file())
        return [sys.executable,'-c',"import pathlib,sys;pathlib.Path(sys.argv[1]).write_text('{\"format\":\"forma/1\",\"positions\":[1],\"triangles\":[1]}')",argv[argv.index('--out')+1]]
    payload=dict(image=self.photo,grid=96,atlas=4096,cutout=True,novel='auto',engine='auto',keepParts=False,compare=True,autoViews=True,upscale=True,delight=True)
    views={'back':'data:image/png;base64,'+base64.b64encode(self.photo).decode()}
    with patch.object(server.wonder,'installed',return_value=True),patch.object(server,'predict',return_value=views),patch.object(server,'routes_for',return_value=[('trellis',dict(name='CUDA'))]),patch.object(hardware,'gpu_command',side_effect=gpu_fn):
        server.produce(payload)
    self.assertEqual(server.job['state'],'done')
    for flag in ['--pbr','--guided','--compare']:self.assertIn(flag,params)
    for flag in ['--novel','--delight','--upscale','--face-budget']:self.assertNotIn(flag,params)
 def test_priority(self):
    card=dict(cuda=True,total=24576,free=23000,uid='GPU-test',name='demo',cap='8.6')
    with patch.object(native,'installed',return_value=True),patch.object(hardware,'detect',return_value=[card]),patch.object(hardware,'pick',return_value=([('trellis',card),('triposr',None)],{})):
        self.assertEqual(server.routes_for(dict(novel='auto'))[0][0],'trellis')
        self.assertEqual(server.routes_for(dict(novel='auto',guides={'right':b'fake'}))[0][0],'pixal_mv')
