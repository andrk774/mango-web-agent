import json,sys,subprocess,unittest,threading,os,http.client
from pathlib import Path
from unittest.mock import patch
root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root/'app'))
import mobile369 as u

SAMPLE=[
 dict(hardware='VID_0E8D&PID_2000',name='MediaTek PreLoader USB VCOM (COM14)',code=28,inf='oem9.inf',signed=False),
 dict(hardware='VID_18D1&PID_4EE7&MI_01',name='Android Composite ADB Interface',code=0,driver='Google',signed=True,version='2.1'),
 dict(hardware='VID_04E8&PID_1234',name='MTP USB',code=10),
]
ADB='List of devices attached\nPHONE1 device usb:2-1 model:Demo_One transport_id:9\nPHONE2 unauthorized transport_id:11'
BOOT='PHONE1 fastboot'
def request(b,op='scan',mode='adb',**extra):
    return b.request(dict(approved=True,op=op,mode=mode,**extra))

class Usb(unittest.TestCase):
    def test_drivers(self):
        a,b,c=u.drivers(json.dumps(SAMPLE))
        self.assertEqual((a['port'],a['mtk'],a['signed']),('COM14',True,False))
        self.assertIn('28',a['hint'])
        self.assertEqual((b['kind'],b['signed']),('ADB',True))
        self.assertEqual((c['kind'],c['signed']),('MTP',None))
        self.assertNotIn('Demo',str(u.drivers('[{"hardware":"VID_0E8D&PID_1234","name":"Demo"}]')))
    def test_no_drivers(self):
        self.assertEqual(u.drivers('\ufeff[]'),[])
        self.assertRaises(ValueError,u.drivers,'{}')
        self.assertRaises(ValueError,u.drivers,'bad')
        self.assertEqual(u.drivers('[{"hardware":"VID_0E8D&PID_1234/Serial"}]'),[])
    def test_watch(self):
        with patch.object(u,'win_dir',return_value=Path('/system')),patch.object(u,'process',return_value=json.dumps(SAMPLE)) as proc:
            self.assertEqual(len(u.Bench().request(dict(op='watch',approved=True))['items']),3)
            self.assertIn('AddSeconds(10)',proc.call_args.args[0][-1])
    def test_parse(self):
        rows=u.parse_devices('adb',ADB+'\n127.0.0.1:5555 device\nemulator-123 device\n--x device\nadb-q._adb-tls-connect._tcp device\nA3 offline')
        self.assertEqual(len(rows),3)
        self.assertEqual(rows[0],('PHONE1','device','9','Demo One',True))
        self.assertFalse(rows[1][-1] or rows[2][-1])
        self.assertFalse(any(r[-1] for r in u.parse_devices('adb','X device\nX device')))
        self.assertEqual(len(u.parse_devices('fastboot','X fastboot\nY device\n--help fastboot')),1)
    def test_battery(self):
        fields,notes=u.battery('  level: 14\n  scale: 200\n  temperature: 454\n  voltage: 3980\n  health: 2\n  serial: SECRET')
        self.assertNotIn('SECRET',str(fields))
        self.assertEqual(fields['Заряд'],'7 %')
        self.assertEqual(fields['Температура'],'45.4 °C')
        self.assertEqual(len(notes),2)
        self.assertEqual(u.battery('level: 98\nscale: 0\ntemperature: -999'),({},[]))
    def test_free(self):
        self.assertTrue(u.storage('Filesystem\n/dm-2 10485760 10000000 485760 95% /data')[1])
        self.assertFalse(u.storage('bad 1 2 3 0% /data')[0])
    def test_query(self):
        b=u.Bench()
        def fake(args,*a):
            if args[1]=='devices':return ADB
            self.assertEqual(args[1:4],['-t','9','shell'])
            self.assertIn(args[4:], [['getprop',name] for name in u.ADB.values()]+[['dumpsys','battery'],['df','-k','/data']])
            return 'level: 9' if args[4]=='dumpsys' else 'Demo'
        with patch.object(u,'binary',return_value='adb'),patch.object(u,'process',fake):
            items=request(b)['items']
            self.assertNotIn('PHONE1',str(items));self.assertEqual(items[1]['token'],'')
            tok=items[0]['token']
            r=request(b,'inspect',token=tok)
            self.assertEqual(r['fields']['Заряд'],'9 %')
            self.assertRaises(ValueError,request,b,'inspect',token=tok)
    def test_bootloader(self):
        b=u.Bench()
        def fake(args,timeout,combine=False):
            if args[1]=='devices':return BOOT
            self.assertTrue(combine);self.assertEqual(args[1:4],['-s','PHONE1','getvar'])
            self.assertIn(args[-1],u.BOOT.values())
            return '(bootloader) product: eagle\nFinished.' if args[-1]=='product' else 'FAILED'
        with patch.object(u,'binary',return_value='fastboot'),patch.object(u,'process',fake):
            key=request(b,mode='fastboot')['items'][0]['token']
            self.assertEqual(request(b,'inspect','fastboot',token=key)['fields'],{'Код устройства':'eagle'})
    def test_device_loss(self):
        for output in ['',ADB.replace('id:9','id:12'),ADB.replace('device usb','offline usb')]:
            b=u.Bench()
            with patch.object(u,'binary',return_value='adb'),patch.object(u,'process',side_effect=[ADB,output]) as p:
                key=request(b)['items'][0]['token']
                self.assertRaises(ValueError,request,b,'inspect',token=key)
                self.assertEqual(p.call_count,2)
    def test_unexpected_output(self):
        self.assertRaises(ValueError,u.process,['/nonexistent/mango-test'],1)
        with patch.object(subprocess,'run',side_effect=subprocess.TimeoutExpired('adb',4)):
            self.assertRaises(ValueError,u.process,['adb'],1)
        with patch.dict(os.environ,{'ADB_SERVER_SOCKET':'unexpected','ANDROID_SERIAL':'bad'}),patch.object(subprocess,'run',return_value=subprocess.CompletedProcess([],0,b'ok')) as r:
            self.assertEqual(u.process(['adb'],1),'ok')
            self.assertNotIn('ADB_SERVER_SOCKET',r.call_args.kwargs['env'])
            self.assertNotIn('ANDROID_SERIAL',r.call_args.kwargs['env'])
    def test_access(self):
        b=u.Bench()
        bad=[{},None,{'approved':1,'op':'drivers'},dict(op='reset',approved=True),dict(op='scan',approved=True,mode='adb',args=['x'])]
        with patch.object(u,'process') as p:
            for r in bad:self.assertRaises(ValueError,b.request,r)
            self.assertRaises(ValueError,request,b,'inspect',token='x'*32)
            b.lock.acquire()
            self.assertRaises(ValueError,request,b)
            p.assert_not_called()
    def test_bundle(self):
        if not u.ROOT.exists():
            self.skipTest('Requires the Windows bundle')
        import hashlib
        for mode,files in u.MANIFEST.items():
            self.assertEqual(set(files),{mode+'.exe','AdbWinApi.dll','AdbWinUsbApi.dll'})
            for name,digest in files.items():
                with (u.ROOT/mode/name).open('rb') as f:self.assertEqual(hashlib.file_digest(f,'sha256').hexdigest(),digest)
    def test_loopback(self):
        if not (root/'app/usbserver.py').exists():
            self.skipTest('Standalone service only')
        import usbserver
        with usbserver.serve() as h:
            th=threading.Thread(target=h.serve_forever,daemon=True);th.start()
            try:
                def call(key=h.key,host=h.host,origin='http://'+h.host,data='{}'):
                    conn=http.client.HTTPConnection(h.host,timeout=5)
                    conn.request('POST','/api/mobileusb',data,{'Host':host,'Origin':origin,'X-Workshop':key,'Content-Type':'application/json'})
                    res=conn.getresponse();res.read();conn.close();return res.status
                self.assertEqual(call(key='wrong'),403)
                self.assertEqual(call(host='other'),403)
                self.assertEqual(call(origin='https://not-local.invalid'),403)
                self.assertEqual(call(data='x'*1025),413)
                self.assertEqual(call(),400)
                with patch.object(u.bench,'request',return_value=dict(items=[])):
                    self.assertEqual(call(),200)
            finally:h.shutdown();th.join(2)
if __name__=='__main__':unittest.main()
