"""Offline tests. The hardware and GPU processes here are substitutes, not CUDA benchmarks."""
import json, subprocess, sys, tempfile, unittest
from pathlib import Path
from unittest.mock import patch, Mock
import numpy as np
import gpu_worker as worker
import hardware as hw
import install_gpu
import server

ALL={'trellis':True,'hunyuan':True}

def gpu(total=24576,free=23000,cap='8.9',uid='GPU-111'):
    return dict(name='Test GPU',uid=uid,total=total,free=free,cap=cap,cuda=True)

def order(cards,ready=ALL,choice='auto'):
    return [name for name,_ in hw.plan(cards,ready,choice)[0]]

class Hardware(unittest.TestCase):
    def test_smi(self):
        cards=hw.parse_smi('GPU-123, "RTX, A", 24564, 24000, 8.6\nGPU-aa, Second, 8016, 3000\nbad\nGPU-ab, Third, 11000, [N/A], [N/A]')
        self.assertEqual(len(cards),3)
        self.assertEqual((cards[0]['name'],cards[0]['total'],cards[0]['cap']),('RTX, A',24564,'8.6'))
        self.assertIsNone(cards[2]['free'])
        self.assertEqual(order(cards[1:]),['triposr'])
    def test_detection_without_smi(self):
        with patch.object(hw,'system_exe',return_value=None),patch.object(hw,'display_adapters',return_value=[('AMD',16384)]):
            cards=hw.detect()
            self.assertEqual(cards[0]['total'],16384)
            self.assertEqual(order(cards),['triposr'])
    def test_old_driver(self):
        with patch.object(hw,'system_exe',return_value='nvidia-smi'),patch.object(hw,'display_adapters',return_value=[]),patch.object(hw.subprocess,'run',side_effect=[Mock(returncode=1),Mock(returncode=0,stdout='GPU-1234, NVIDIA, 12288, 11230')]):
            self.assertEqual(order(hw.detect()),['hunyuan','triposr'])
    def test_timeout(self):
        with patch.object(hw,'system_exe',return_value='nvidia-smi'),patch.object(hw,'display_adapters',return_value=[]),patch.object(hw.subprocess,'run',side_effect=subprocess.TimeoutExpired('smi',4)):
            self.assertEqual(order(hw.detect()),['triposr'])
    def test_vram(self):
        for card,expected in [(gpu(8192,8100),'triposr'),(gpu(12000,9900),'triposr'),(gpu(12000,11000),'hunyuan'),
                              (gpu(24000,22000),'trellis'),(gpu(free=21999),'hunyuan'),(gpu(cap='7.5'),'hunyuan')]:
            self.assertEqual(order([card])[0],expected)
    def test_multiple(self):
        self.assertEqual(order([gpu(8192,8100),gpu(8192,7900)]),['triposr'])
        a,b=gpu(free=11000),gpu(uid='GPU-222')
        routes,_=hw.plan([a,b],ALL)
        self.assertIs(routes[0][1],b)
        self.assertIs(routes[1][1],b)
    def test_routes(self):
        self.assertEqual(order([gpu()]),['trellis','hunyuan','triposr'])
        self.assertEqual(order([gpu()],dict(ALL,trellis=False)),['hunyuan','triposr'])
        self.assertEqual(order([gpu()],dict.fromkeys(ALL,False)),['triposr'])
        self.assertEqual(order([gpu()],choice='triposr'),['triposr'])
        self.assertEqual(order([gpu()],choice='trellis'),['trellis','triposr'])
        self.assertEqual(order([gpu()],choice='hunyuan'),['hunyuan','triposr'])
        self.assertEqual(order([],choice='trellis'),['triposr'])
    def test_status_without_identifiers(self):
        with patch.object(hw,'detect',return_value=[gpu()]),patch.object(hw,'installed',return_value=True):
            _,report=hw.pick()
            self.assertEqual(report['selected'],'trellis')
            self.assertNotIn('GPU-111',json.dumps(report))
    def test_broken_install(self):
        with tempfile.TemporaryDirectory() as t,patch.object(hw,'HOME',Path(t)):
            root=Path(t)/'hunyuan'
            (root/'src'/'hy3dshape').mkdir(parents=True)
            py=hw.vpython(root)
            py.parent.mkdir(parents=True)
            py.touch()
            (root/'ready.json').write_text(json.dumps(dict(api=1,kind='hunyuan',weights={'test':3})))
            self.assertFalse(hw.installed('hunyuan'))
            (root/'test').write_bytes(b'123')
            self.assertTrue(hw.installed('hunyuan'))
            (root/'test').write_bytes(b'1')
            self.assertFalse(hw.installed('hunyuan'))
    def test_cuda_preflight(self):
        torch=Mock()
        torch.cuda.get_device_capability.return_value=(8,9)
        torch.cuda.mem_get_info.return_value=(1024**3,24*1024**3)
        with self.assertRaisesRegex(RuntimeError,'VRAM low'):worker.check_device(torch,'trellis')
        torch.cuda.mem_get_info.return_value=(23*1024**3,24*1024**3)
        worker.check_device(torch,'trellis')
        torch.cuda.is_available.return_value=False
        with self.assertRaisesRegex(RuntimeError,'CUDA unavailable'):worker.check_device(torch,'hunyuan')
    def test_conversion(self):
        v=np.array([[0.,0,0],[0.,1,0],[0.,0,1],[1.,0,0]])
        f=np.array([[0,1,2],[2,1,3],[3,1,0],[0,2,3],[0,0,1]])
        c=np.zeros_like(v,dtype=np.uint8)
        m=worker.raw_mesh('trellis',96,v,f,c)
        self.assertEqual(len(m['triangles']),12)
        for bad in (np.array([[0,1,5]]),np.array([[0,0,0]]),f.astype(float)):
            with self.assertRaises(ValueError):worker.raw_mesh('trellis',96,v,bad,c)
    def test_trellis_local_config(self):
        cfg=dict(name='Trellis2ImageTo3DPipeline',args=dict(models=dict(decoder='microsoft/TRELLIS-image-large/ckpts/dec',shape='ckpts/shape'),image_cond_model={'args':{}}))
        with tempfile.TemporaryDirectory() as t:
            folder=Path(t)
            (folder/'pipeline.json').write_text(json.dumps(cfg))
            for f in install_gpu.DINO:(folder/f).write_bytes(b'fixture')
            fetch=Mock()
            install_gpu.configure_trellis(folder,fetch,folder)
            a=json.loads((folder/'forma.json').read_bytes())['args']
            self.assertEqual(fetch.call_count,4)
            fetch.assert_any_call('decoder','ckpts/dec.safetensors')
            self.assertEqual(a['models']['decoder'],'ckpts/dec')
            self.assertTrue((Path(a['image_cond_model']['args']['model_name'])/'config.json').exists())
            self.assertTrue(a['low_vram'])
            self.assertEqual(a['rembg_model']['name'],'FormaInput')

class Adapters(unittest.TestCase):
    def test_hunyuan_contract(self):
        from PIL import Image
        mesh=Mock(vertices=[[1.,0,0],[0,1,0],[0,0,1]],faces=[[0,1,2]])
        cls=Mock()
        cls.from_single_file.return_value.return_value=[mesh]
        v,f,c=worker.run_hunyuan(cls,Mock(),Path('work'),Image.new('RGBA',(100,60)),160)
        self.assertEqual((v.shape,f.shape,c.shape),((3,3),(1,3),(3,3)))
        args=cls.from_single_file.return_value.call_args.kwargs
        self.assertEqual(args['image'].size,(104,64))
        self.assertEqual(args['octree_resolution'],256)
        self.assertEqual(args['output_type'],'trimesh')
        worker.run_hunyuan(cls,Mock(),Path('work'),Image.new('RGBA',(100,60)),320)
        self.assertEqual(cls.from_single_file.return_value.call_args.kwargs['octree_resolution'],512)
    def test_trellis_contract(self):
        from PIL import Image
        import torch
        model=Mock()
        model.layout={'base_color':slice(0,3)}
        model.vertices=torch.eye(3)
        model.faces=torch.tensor([[0,1,2]])
        model.query_vertex_attrs.return_value=torch.eye(3)
        cls=Mock()
        cls.from_pretrained.return_value.run.return_value=[model]
        for grid,mode in ((96,'512'),(224,'1024_cascade'),(320,'1536_cascade')):
            v,f,c=worker.run_trellis(cls,torch,Path('work'),Image.new('RGBA',(80,100)),grid)
            self.assertEqual(cls.from_pretrained.return_value.run.call_args.kwargs['pipeline_type'],mode)
            self.assertEqual(v[1].tolist(),[0.,0.,-1.])
            self.assertEqual(c[1].tolist(),[0,255,0])
    def test_installation_requires_mesh(self):
        def invalid(*cmd):
            Path(cmd[cmd.index('--out')+1]).write_text('{}')
        with patch.object(install_gpu,'run',side_effect=invalid):
            with self.assertRaises(ValueError):install_gpu.validate_generation('python','trellis',gpu())
    def test_stale_wsl(self):
        with tempfile.TemporaryDirectory() as t,patch.object(hw,'HOME',Path(t)),patch.object(hw,'WIN',True),patch.object(hw,'system_exe',return_value='wsl.exe'):
            (Path(t)/'trellis.wsl').touch()
            with patch.object(hw.subprocess,'run',return_value=Mock(returncode=1)):
                self.assertFalse(hw.installed('trellis'))
            with patch.object(hw.subprocess,'run',return_value=Mock(returncode=0)):
                self.assertTrue(hw.installed('trellis'))

class Jobs(unittest.TestCase):
    def setUp(self):
        server.job.clear()
        self.addCleanup(server.job.clear)
        self.payload=dict(image=b'photo-fixture',atlas=1024,grid=160,keepParts=False,cutout=True)
    def test_errors(self):
        for payload in [dict(image='',engine='external'),dict(text='vase',engine='auto'),dict(image='',engine='auto',fusion='round')]:
            with self.assertRaises(ValueError):server.run_job(payload)
    def test_gpu_failure_retries_to_cpu(self):
        with tempfile.TemporaryDirectory() as t,patch.object(server,'HERE',Path(t)),patch.object(hw,'pick',return_value=(hw.plan([gpu()],ALL)[0],{})),patch.object(hw,'gpu_command',return_value=[sys.executable,'-c','import sys; print("CUDA out of memory"); sys.exit(1)']) as run:
            Path(t,'photo.py').write_text("import sys,pathlib; assert pathlib.Path(sys.argv[sys.argv.index('--image')+1]).read_bytes()==b'photo-fixture'; pathlib.Path(sys.argv[sys.argv.index('--out')+1]).write_text('{}')")
            server.produce(self.payload)
            self.assertEqual(run.call_count,2)
            self.assertEqual(server.job['state'],'done')
            self.assertEqual(server.job['engine'],'triposr')
            for label in ['TRELLIS.2','Hunyuan3D 2.1','Недостаточно']:self.assertIn(label,server.job['fallback'])
    def test_cancel_skips_fallback(self):
        server.job.update(stopping=True)
        with patch.object(hw,'pick',return_value=(hw.plan([gpu()],ALL)[0],{})),patch.object(hw,'gpu_command') as run:
            server.produce(self.payload)
            self.assertEqual(server.job['state'],'cancelled')
            run.assert_not_called()
    def test_wsl_command(self):
        with patch.object(hw,'WIN',True),patch.object(hw,'system_exe',return_value='wsl.exe'):
            p='C:\\Mango Forma\\фото 1.png'
            args=hw.gpu_command('trellis',gpu(),['--image',p,'--out','output'])
            self.assertEqual(args[:3],['wsl.exe','--exec','python3'])
            self.assertEqual(args[-2:],['--watch',p])
            compile(hw.WSL_BOOT,'worker','exec')
if __name__=='__main__':unittest.main()
