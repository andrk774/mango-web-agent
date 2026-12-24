import unittest,sys,json
from unittest.mock import patch
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from control28 import host,service,lan
from control28_test import send,allow_test
from mobile26.errors import HTTPException
sample=dict(schema='mango.mobile/1',time=1771000000000,model='Test',temp=27.1,tests={'front':'ok'})

class Service(unittest.TestCase):
    def test_schema(self):
        self.assertEqual(service.report(sample), sample)
        for change in [dict(imei='private'),dict(mv=40000),dict(temp=float('nan')),dict(ram=True),
                       dict(model=[]),dict(tests={'rear':'bad'}),dict(tests={'something':'ok'}),dict(model='\udddd')]:
            self.assertRaises(HTTPException,service.report,{**sample,**change})
    def test_permissions(self):
        with patch.object(lan,'private',allow_test):
            control=host.Control()
            self.addCleanup(control.close)
            center=control.center
            link=center.request(dict(op='new',ip='127.0.0.1',approved=True))
            peer=center.peers[link['token']]
            def pc(op,**kw):return center.request(dict(op=op,token=link['token'],**kw))
            status,phone=send(peer.receiver,dict(op='join',scopes=['service'],token=peer.invite,approved=True,code='012345'))
            self.assertEqual(status,200)
            def report(**kw):return send(peer.receiver,dict(op='report',token=phone['token'],report=sample,**kw))[0]
            self.assertEqual(report(approved=True),403)
            pc('allow',scopes=['service'],code='012345',approved=True)
            self.assertEqual(report(),403)
            self.assertEqual(report(approved=True),200)
            self.assertEqual(pc('status')['report'],sample)
            self.assertNotIn('report',send(peer.receiver,dict(op='status',token=phone['token']))[1])
            self.assertRaises(HTTPException,pc,'report',approved=True,report=sample)
            pc('allow',scopes=[],approved=True)
            self.assertNotIn('report',pc('status'))
            self.assertEqual(report(approved=True),403)
            pc('allow',scopes=['service'],approved=True)
            self.assertNotIn('report',pc('status'))
    def test_usb(self):
        u=service.ServiceUSB()
        for mode in ('adb','fastboot'):
            def run(m,args):
                self.assertEqual(m,mode)
                if args[0]=='devices':return 'A1 '+('device model:Pixel' if mode=='adb' else 'fastboot')+'\n--bad fastboot\n127.0.0.1:5000 device\n'
                self.assertEqual(args[:2],['-s','A1'])
                self.assertNotIn('flash',args)
                self.assertIn(args[2],('getvar','shell'))
                return 'product: Demo' if mode=='fastboot' else 'Demo'
            with patch.object(u,'run',run):
                def action(op='inspect',serial='A1',approved=True):return u.request(dict(mode=mode,op=op,serial=serial,approved=approved))
                self.assertEqual(len(action('scan')['items']),1)
                self.assertIn('Demo',list(action()['fields'].values())[0])
                for a in [dict(op='flash'),dict(serial='--help'),dict(approved=False),dict(serial='127.0.0.1:5000')]:
                    self.assertRaises(HTTPException,action,**a)
    def test_assets(self):
        a=host.assets()
        for f in ['service.js','artex30.json','sha256.js','service.html']:
            self.assertTrue(a[host.BASE+f][1])
        self.assertIn(b'Mobile Service',a[host.BASE][1])
        self.assertEqual(len(json.loads(a[host.BASE+'artex30.json'][1])),9)

if __name__=='__main__':unittest.main()
