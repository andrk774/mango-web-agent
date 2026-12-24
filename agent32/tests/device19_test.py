"""Offline tests for rendering, validation, rollback, model selection and lighting."""
import sys
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock
import time

root = Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root))
from device19.hardware import Device, razer, openrgb_device, ACTIONS
from device19.service import Service, local
from device19.engine import choose


class Tests(unittest.TestCase):
    def setUp(self):
        self.values = dict(dpi=800,poll=500)
        self.d = Device('test','01','Mouse','mouse')
        for k,l in [('dpi',dict(min=100,max=3200)),('poll',[125,500,1000])]:
            self.d.add(k,lambda k=k:self.values[k],lambda v,k=k:self.values.update({k:v}),l)
        self.hw = Mock()
        self.hw.scan.return_value = [self.d],[]
        self.s = Service(self.hw)
        self.uid = self.s.call({'op':'scan'})['devices'][0]['id']
        self.frames = []
        self.d.light(self.frames.append,True)

    def tearDown(self):
        self.s.close()

    def test_origin(self):
        self.assertTrue(local('127.0.0.1:37819','http://127.0.0.1:37819','127.0.0.1'))
        self.assertFalse(local('localhost:3000','http://localhost:3000','192.168.1.2'))
        self.assertFalse(local('localhost:3000','https://localhost','127.0.0.1'))

    def test_undo(self):
        request=dict(id=self.uid,op='apply',values={'dpi':1200})
        with self.assertRaises(ValueError):self.s.call(request)
        self.s.call(dict(request,confirm=True))
        self.assertEqual(self.values['dpi'],1200)
        self.s.call(dict(id=self.uid,op='undo',confirm=True))
        self.assertEqual(self.values['dpi'],800)

    def test_range(self):
        for v in (99,3201,True,201.1,'800'):
            with self.assertRaises(ValueError):self.d.apply(dict(poll=1000,dpi=v))
            self.assertEqual(self.values['poll'],500)

    def test_external_change(self):
        self.values['poll']=125
        with self.assertRaisesRegex(ValueError,'изменились'):self.d.apply(dict(poll=1000))
        self.assertEqual(self.values['poll'],125)

    def test_rollback(self):
        self.d.writers['poll']=lambda _:None
        with self.assertRaisesRegex(ValueError,'отменены'):self.d.apply(dict(dpi=1400,poll=1000))
        self.assertEqual(self.values,dict(dpi=800,poll=500))

    def test_lights(self):
        request=dict(op='sync',ids=[self.uid],confirm=True,color='#020304')
        key=self.s.call(request)['key']
        with self.assertRaises(ValueError):self.s.call(request)
        with self.assertRaises(ValueError):self.s.call(dict(op='frame',key=key,color='not-rgb'))
        self.s.call(dict(op='frame',key=key,color='#ff0000'))
        self.assertEqual(self.frames[-1],(255,0,0))
        self.s.call(dict(op='stop',key=key))
        self.assertEqual(self.frames[-1],(2,3,4))

    def test_timeout(self):
        self.s.call(dict(op='sync',ids=[self.uid],confirm=True,color='#aa00cc'))
        self.s.session['until']=time.monotonic()-1
        time.sleep(1.3)
        self.assertIsNone(self.s.session)
        self.assertEqual(self.frames[-1],(170,0,204))

    def test_static(self):
        self.d.light(self.frames.append,False)
        with self.assertRaises(ValueError):self.s.call(dict(op='sync',ids=[self.uid],color='#aabbcc',confirm=True))
        self.assertFalse(self.frames)

    def test_monitor(self):
        from device19.monitor import load_percent
        self.assertIsNone(load_percent(None,(500,20)))
        self.assertEqual(load_percent((100,40),(200,65)),75)
        self.assertGreater(self.s.call(dict(op='monitor'))['total'],0)

    def test_select(self):
        files=[('tiny.gguf',1000),('big.gguf',6000)]
        cards=[dict(uid='GPU-1',free=4800),dict(uid='GPU-2',free=5600)]
        self.assertEqual(choose(files,cards,16000)['split'],[4032,4832])
        self.assertEqual(choose(files,cards,16000,False)['backend'],'CPU')
        self.assertEqual(choose(files,cards[:1],12000)['model'],'tiny.gguf')
        self.assertEqual(choose(files,[],4600)['model'],'tiny.gguf')
        self.assertIsNone(choose(files,[],600))
        self.assertEqual(choose(files,[dict(uid='GPU-3',free=15000)],4096)['ids'],['GPU-3'])

    def test_razer(self):
        obj=Mock()
        obj.capabilities.return_value=dict(pid=153,type='mouse',zones={'logo':{'effects':['static']}},
            dpi=True,max_dpi=26000,battery=True,onboard_buttons=True)
        obj.name='Mouse'
        obj.serial='fake'
        obj.get_dpi.return_value=(800,800)
        obj.get_battery_level.return_value=61
        obj.get_onboard_profiles.return_value={'active':0}
        obj.get_active_onboard_profile.return_value=0
        obj.get_buttons.return_value=[{'id':n} for n in range(1,6)]
        obj.get_button_binding.return_value={'action':'back'}
        d=razer(obj)
        self.assertEqual(set(d.data['values']),{'button4','button5','dpi'})
        self.assertEqual(d.data['battery'],61)
        obj.get_active_onboard_profile.return_value=1
        with self.assertRaises(ValueError):d.apply(dict(button4='middle'))
        obj.set_button_binding.assert_not_called()

    @unittest.skipUnless((root/'work/device19/vendor').is_dir(),'Optional extracted vendor sources')
    def test_definitions(self):
        sys.path.insert(0,str(root/'work/device19/vendor'))
        from openrazer_win.core.device import RazerDevice
        from openrazer_win.devices.database import get_database
        from openrazer_win.protocol import buttons
        from openrgb.utils import ModeColors, RGBColor
        for a in ACTIONS:self.assertEqual(buttons.describe(buttons.parse_action(a)),a)
        db=get_database()
        transport=SimpleNamespace(info=SimpleNamespace(path='',interface=0),argb_info=None,wait=0)
        caps=[RazerDevice(row,transport,persistence=Mock()).capabilities() for row in db]
        self.assertEqual(len(caps),295)
        self.assertEqual(sum(bool(c['onboard_buttons']) for c in caps),3)
        obj=Mock()
        obj.name='LED'
        obj.modes=[SimpleNamespace(color_mode=ModeColors.PER_LED,name='Direct')]
        obj.active_mode=0
        obj.leds=[0]
        dev=openrgb_device(obj)
        dev.paint((11,20,31))
        obj.set_color.assert_called_once_with(RGBColor(11,20,31),fast=True)


if __name__=='__main__':
    unittest.main(verbosity=2)
