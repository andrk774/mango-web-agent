"""Deterministic compatibility and planner checks. No GPU or model execution."""
from pathlib import Path
import json
import os
import sys
import struct
import tempfile
import threading
import time
import unittest
from unittest.mock import patch, Mock

root=Path(__file__).resolve().parents[1]
sys.path[:0]=[str(root/'app'),str(root/'qa')]
import compute
import compute_cuda as cuda
import fixture368
import gpu
import identity
import localai as ai
from server import Workshop,Project,dump


SMI='0, "NVIDIA, Test", 555, 10, 58, 112.4, 1800, 8200, 2192, 12288, 10096, 00000000:03:00.0, 220'
CARD=gpu.smi_csv(SMI)[0]
REPORT=dict(blas=True,note='',devices=[dict(pci='0000:03:00.0',cc=86,modes=['FP16','BF16','TF32'])])


class Planning(unittest.TestCase):
    def test_pci(self):
        self.assertEqual(CARD['powerLimit'],220)
        self.assertEqual(CARD['pci'],'0000:03:00.0')
        self.assertEqual(compute.matched(REPORT,CARD)['cc'],86)
        for value in ('','03:00.0','0001:03:00.0','0000:02:00.0','z000:03:00.0'):
            self.assertIsNone(compute.matched(REPORT,dict(CARD,pci=value)))
        self.assertIsNone(gpu.smi_csv(','.join(SMI.split(',')[:-2]))[0]['powerLimit'])

    def test_pressure(self):
        for metric,value in [('watts',210),('temp',82),('load',99),('free',900)]:
            card=dict(CARD,**{metric:value})
            self.assertTrue(compute.warnings(card))
            self.assertFalse(compute.cool([card]))
            self.assertEqual(compute.visual([card],16000,'speed')['forma'],'fast')
        self.assertFalse(compute.cool([CARD,CARD]))
        self.assertFalse(compute.warnings(dict(CARD,temp=None,watts=None,free=None)))

    def test_profiles(self):
        meta=json.loads((root/'app/qwen368.json').read_bytes())
        meta.update(locked=False)
        for mode in compute.PROFILES:
            plan=compute.tune(meta,24576,[CARD],True,mode)
            self.assertTrue(plan['ready'])
            self.assertTrue(plan['gpu'])
            self.assertLessEqual(plan['vram'],CARD['free'])
            self.assertLessEqual(plan['need'],plan['cap'])
        self.assertFalse(compute.tune(meta,8192,[],False,'speed')['ready'])
        self.assertFalse(compute.tune(meta,24576,[dict(CARD,temp=91)],True,'balanced')['gpu'])
        self.assertFalse(compute.tune(meta,24576,[CARD],False,'balanced')['gpu'])
        self.assertEqual(compute.tune(meta,24576,[CARD],True,'quiet',0,4096)['ctx'],4096)
        self.assertEqual(compute.limit(8192,4096),4096)
        self.assertEqual(compute.limit(0,4096),4096)
        self.assertEqual(compute.limit(4096,0),4096)

    def test_image_tiers(self):
        for vram,w in ((0,512),(4500,768),(16384,1024)):
            settings=compute.visual([dict(CARD,free=vram)],24576,'speed')['image']
            self.assertEqual(settings['edge'],w)
            self.assertEqual(settings['batch'],1)
        self.assertEqual(compute.visual([],24576,'balanced')['image']['edge'],512)

    def test_precision_vectors(self):
        for mode in cuda.MODES:
            n=8
            a,b=cuda.inputs(mode,n)
            def unpack(data,i):
                if mode=='BF16':
                    return struct.unpack('<f',b'\0\0'+data[i*2:i*2+2])[0]
                fmt='<e' if mode=='FP16' else '<f'
                return struct.unpack_from(fmt,data,i*struct.calcsize(fmt))[0]
            out=bytearray()
            for j in range(n):
                for i in range(n):
                    dot=sum(unpack(a,i+n*k)*unpack(b,k+n*j) for k in range(n))
                    out.extend(struct.pack('<f',dot))
            cuda.validate(out,n)
            out[:4]=b'\0'*4
            with self.assertRaises(ValueError):cuda.validate(out,n)

    def test_unavailable(self):
        with patch.object(cuda,'library',side_effect=OSError()):
            self.assertFalse(cuda.run()['blas'])
        with patch.object(cuda,'library',side_effect=[Mock(),OSError()]),patch.object(cuda,'devices',return_value=REPORT['devices']):
            result=cuda.run()
            self.assertFalse(result['blas'])
            self.assertEqual(result['devices'],REPORT['devices'])


class ProfileStorage(unittest.TestCase):
    def test_profile_is_outside_project(self):
        with tempfile.TemporaryDirectory() as temp:
            base=Path(temp).resolve()
            root=base/'project'
            root.mkdir()
            project=Project(root)
            nested=root/'profile'
            with patch.dict(os.environ,{'MANGO36_HOME':str(nested)}):
                with self.assertRaisesRegex(ValueError,'Хранилище профиля'):
                    identity.filespace(project)
                self.assertFalse(nested.exists())
            with patch.dict(os.environ,{'MANGO36_HOME':str(base/'user')}):
                profile=identity.filespace(project)
                self.assertEqual(profile.parent,base/'user')
                self.assertTrue(profile.is_dir())


class Service(unittest.TestCase):
    def setUp(self):
        temp=tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        base=Path(temp.name).resolve()
        home=base/'project'
        home.mkdir()
        file=home/'qwen.gguf'
        file.write_bytes(fixture368.binary())
        env=patch.dict(os.environ,{'MANGO36_HOME':str(base/'user')})
        env.start()
        self.addCleanup(env.stop)
        self.app=Workshop(Project(home),models=[file])
        self.addCleanup(self.app.sync.stop,True)
        self.addCleanup(self.app.sync.close_event.set)
        self.center=self.app.gpu
        self.center.engine={'ok':True,'detail':'GPU + CPU'}
        self.center.compute.cuda=REPORT
        self.center.data=dict(cards=[CARD],at='test',note='')
        self.center.stamp=time.monotonic()+360
        self.center.infer=Mock(return_value=dict(backend='test'))
        self.m=self.center.compute

    def command(self,op,**d):
        return self.app.dispatch(self.app.key,'gpu',dump(dict(op=op,**d)))

    def test_owner_only(self):
        self.app.roles['viewer']=('edit',time.monotonic()+50)
        for op in ('computeApply','computeInfo','computeTensor','computeStop'):
            with self.assertRaises(ValueError):self.app.dispatch('viewer','gpu',dump(dict(op=op)))
        for data in [dict(op='computeApply',profile='broken'),dict(op='computeApply',budget=25),
                     dict(op='computeTensor',pci='--version'),dict(op='computeCompare',index=-1,stamp='a'*24)]:
            with self.assertRaises(ValueError):self.command(**data)

    def test_apply(self):
        data=self.command('computeInfo',profile='quiet')
        self.assertEqual(len(data['adapters'][0]['modes']),3)
        self.command('computeApply',profile='quiet',budget=8192)
        self.assertEqual(self.center.render_mode(),'fast')
        self.center.route(self.app.models[0],'test',threading.Event(),memory=4096)
        call=self.center.infer.call_args
        self.assertEqual(call.args[5],4096)
        self.assertEqual(call.kwargs['gpu']['batch'],64)
        self.assertEqual(call.kwargs['gpu']['ctx'],data['models'][0]['ctx'])
        self.center.data['cards']=[dict(CARD,temp=90)]
        self.center.route(self.app.models[0],'test',threading.Event(),ctx=1024)
        self.assertFalse(self.center.infer.call_args.kwargs['gpu']['accelerated'])
        self.assertEqual(self.center.infer.call_args.kwargs['gpu']['ctx'],1024)
        self.command('computeApply',profile='speed')
        self.command('computeReset')
        self.assertEqual(self.center.render_mode(),'normal')
        self.assertEqual(self.m.applied(),(None,0))

    def test_stale_model(self):
        with self.assertRaisesRegex(ValueError,'изменился'):
            self.m.compare(0,'b'*24,'quiet',0)
        self.center.infer.assert_not_called()

    def test_gpu_series(self):
        with patch.object(self.m,'probe',return_value=REPORT),patch('gpu.sample',return_value=([CARD],'')), \
             patch('compute.cuda_process',return_value=dict(tflops=1,ms=2)) as run:
            rows=self.m.tensor(CARD['pci'])['rows']
            self.assertEqual([x['mode'] for x in rows],list(cuda.MODES))
            self.assertEqual([args.args[-1] for args in run.call_args_list],list(cuda.MODES))
        with patch.object(self.m,'probe',return_value=REPORT),patch('gpu.sample',return_value=([dict(CARD,free=99)],'')):
            with self.assertRaisesRegex(ValueError,'видеопамяти'):
                self.m.tensor(CARD['pci'])

    def test_cancel_and_single_job(self):
        with patch.object(self.m,'tensor',side_effect=lambda *_:self.m.stop.wait(3)):
            self.command('computeTensor',pci=CARD['pci'])
            with self.assertRaises(ValueError):self.command('computeTensor',pci=CARD['pci'])
            with self.assertRaises(ValueError):self.command('computeApply')
            self.command('computeStop')
            for _ in range(100):
                if self.command('computeStatus')['status']=='cancelled':return
                time.sleep(.01)
            self.fail('cancel timeout')


if __name__=='__main__':unittest.main(verbosity=2)
