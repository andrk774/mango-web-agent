"""Owner-only local acceptance tests. Everything is under a disposable directory."""
import base64
import io
import json
import os
import secrets
import sys
import tempfile
import time
import unittest
import zipfile
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'app'))
from server import Workshop, Project, dump
import atlas372
import depot372
import offline372


def b64(data):
    return base64.b64encode(data).decode()


class Offline(unittest.TestCase):
    def setUp(self):
        # Windows TEMP commonly lives under AppData, which the real app
        # protects. Exercise ordinary files under a user-selected test root.
        t=tempfile.TemporaryDirectory(dir=os.getenv("MANGO_TEST_ROOT"))
        self.addCleanup(t.cleanup)
        base=Path(t.name).resolve()
        root=base/'project'
        root.mkdir()
        self.folder=base/'shelf'
        self.folder.mkdir()
        env=patch.dict(os.environ,{'MANGO36_HOME':str(base/'home'),'MANGO_DEVICE_ONLY':'0','MANGO_SHELF':str(self.folder)})
        env.start()
        self.addCleanup(env.stop)
        self.app=Workshop(Project(root))
        self.addCleanup(self.app.sync.stop,True)
        self.init()

    def init(self):
        state=self.app.dispatch(self.app.key,'hub',dump(dict(op='init')))
        self.h=self.app.hub37
        self.ctx=dict(user=state['user'],epoch=state['epoch'])
        self.addCleanup(self.h.close)

    def call(self,op,**data):
        return self.app.dispatch(self.app.key,'hub',dump(dict(op=op,request=data,**self.ctx)))

    def local(self,cmd,**kw):
        return self.app.dispatch(self.app.key,'hub',dump(dict(op='local',request=dict(op=cmd,**kw),**self.ctx)))

    def offline(self,action,**kw):
        return self.call('offline',action=action,**kw)

    def complete(self):
        for _ in range(300):
            state=self.offline('state')
            if not state['running']:
                self.assertFalse(state['errorText'])
                return state
            time.sleep(.01)
        self.fail('scan timeout')

    def copies(self):
        for name in ('one.pdf','two.pdf'):
            (self.folder/name).write_bytes(b'%PDF-test')
        state=self.complete()
        self.assertEqual((state['copies'],state['potential']),(1,9))
        return dict(rev=state['revision'],id=next(r['id'] for r in state['rows'] if r.get('original')))

    def test_appdata_is_protected(self):
        secure=self.folder/'AppData'
        secure.mkdir()
        for name in ('one.pdf','two.pdf'):
            (secure/name).write_bytes(b'%PDF-test')
        self.assertEqual(self.complete()['copies'],0)

    def test_protection(self):
        for name in ('backup','project','code','docs'):
            p=self.folder/name
            p.mkdir()
            (p/'file.pdf').write_bytes(b'data')
        (self.folder/'code/.git').mkdir()
        for name in ('first.gguf','second.gguf','a.zip','b.zip','a.bak','b.bak'):
            (self.folder/name).write_bytes(b'data')
        s=self.complete()
        self.assertEqual(s['copies'],0)
        self.assertEqual(len(s['rows']),7)
        for row in s['rows']:
            self.assertRaises(ValueError,self.offline,'quarantine',id=row['id'],rev=s['revision'],confirm=True)

    def test_links(self):
        p=self.folder/'test.txt'
        p.write_text('X')
        try:
            (self.folder/'link.txt').symlink_to(p)
            os.link(p,self.folder/'other.txt')
        except OSError:
            self.skipTest('no permission for links')
        self.assertEqual(self.complete()['count'],0)

    def test_quarantine_restore(self):
        params=self.copies()
        self.assertRaises(ValueError,self.offline,'quarantine',**params)
        self.offline('quarantine',**params,confirm=True)
        state=self.complete()
        self.assertEqual(state['copies'],0)
        v=state['vault'][0]
        path=self.folder/'two.pdf'
        path.write_bytes(b'NEW')
        self.assertRaises(ValueError,self.offline,'restore',id=v['id'],confirm=True)
        self.assertEqual(path.read_bytes(),b'NEW')
        path.rename(self.folder/'new.pdf')
        self.offline('restore',id=v['id'],confirm=True)
        self.assertEqual(self.complete()['copies'],1)
        self.assertEqual(path.read_bytes(),b'%PDF-test')

    def test_stale(self):
        params=self.copies()
        (self.folder/'one.pdf').write_bytes(b'%PDF-xxxx')
        self.assertRaises(ValueError,self.offline,'quarantine',**params,confirm=True)
        self.assertTrue((self.folder/'two.pdf').exists())

    def test_byte_check_and_versions(self):
        (self.folder/'sub').mkdir()
        (self.folder/'x.txt').write_text('one')
        (self.folder/'sub/x.txt').write_text('two')
        with patch.object(offline372,'digest',return_value='same'):
            self.assertEqual(self.complete()['copies'],0)
        (self.folder/'sub/x.txt').write_text('newer')
        self.offline('scan')
        self.assertTrue(all(x['version'] for x in self.complete()['rows']))

    def test_journal(self):
        self.copies()
        self.offline('watch',on=True)
        self.assertTrue(self.complete()['watch'])
        (self.folder/'one.pdf').rename(self.folder/'three.pdf')
        self.offline('scan')
        events=self.complete()['events']
        self.assertTrue(any(' → ' in v['message'] for v in events))
        self.offline('watch',on=False)
        self.assertFalse(self.complete()['watch'])

    def test_data_pack(self):
        raw=depot372.archive([('doc.txt',b'example')],'Example','v1')
        (self.folder/'data.mango-pack').write_bytes(raw)
        state=self.complete()
        params=dict(id=state['rows'][0]['id'],rev=state['revision'],confirm=True)
        self.offline('install',**params)
        current=self.complete()
        self.assertEqual(current['packs'][0]['version'],'v1')
        params['rev']=current['revision']
        self.assertRaises(ValueError,self.offline,'install',**params)
        self.assertEqual(self.offline('search',query='example')['results'][0]['snippet'],'example')

    def test_broken_pack(self):
        self.assertRaises(ValueError,depot372.archive,[('../file.txt',b'a')],'test','v1')
        self.assertRaises(ValueError,depot372.archive,[('app.exe',b'a')],'test','v1')
        raw=depot372.archive([('doc.txt',b'ab')],'Example','v2')
        dest=self.folder/'bad.mango-pack'
        with zipfile.ZipFile(io.BytesIO(raw)) as clean,zipfile.ZipFile(dest,'w') as bad:
            bad.writestr('doc.txt',b'cd')
            bad.writestr('manifest.json',clean.read('manifest.json'))
        state=self.complete()
        self.assertRaises(ValueError,self.offline,'install',id=state['rows'][0]['id'],rev=state['revision'],confirm=True)
        self.assertFalse(self.complete()['packs'])

    def test_export(self):
        (self.folder/'=sum(1).txt').write_text('test')
        self.complete()
        raw=self.offline('export',excel=True)
        with zipfile.ZipFile(io.BytesIO(raw)) as z:
            self.assertNotIn(b'<f>',z.read('xl/worksheets/sheet1.xml'))
        self.assertTrue(self.offline('export').startswith(b'\xef\xbb\xbf'))

    def test_search(self):
        self.local('note',path='one.md',body='зарядить аккумулятор')
        self.assertEqual(self.offline('search',query='батарея')['results'][0]['title'],'one.md')

    def test_shelf_isolation(self):
        self.offline('receive',name='one.txt',data=b64(b'test'))
        self.complete()
        old=self.h
        s=self.app.sync
        s.command(dict(op='register',name='Local',password=secrets.token_urlsafe(20),create=True))
        self.assertRaises(ValueError,self.offline,'state')
        self.init()
        self.assertEqual(self.complete()['count'],0)
        self.assertTrue(old.shelf.shutdown.is_set())

    def test_mobile_bridge(self):
        s=self.app.sync
        s.command(dict(op='register',name='Local',password=secrets.token_urlsafe(20),create=True))
        self.init()
        self.app.lan=True
        s.live=SimpleNamespace(ip='127.0.0.1',server_port=5500,pin='1'*64,shutdown=lambda:None,server_close=lambda:None)
        inv=s.deck.desktop(dict(action='invite',label='Android'))
        peer=s.exchange(s.live,inv['code'].split('/')[-1],dict(op='deckJoin'))
        dev=peer['device']
        def get(cap):
            return s.exchange(s.live,peer['token'],dict(op='deck',device=dev,cap=cap,action='get'))
        self.assertRaises(ValueError,self.offline,'send',value='hi',device=dev)
        for cap in ('clip','file'):
            s.deck.desktop(dict(action='grant',cap=cap,device=dev,on=True))
        self.offline('send',value='Привет',device=dev)
        self.assertEqual(get('clip')['value'],'Привет')
        (self.folder/'a.txt').write_bytes(b'Mango')
        state=self.complete()
        self.offline('sendFile',id=state['rows'][0]['id'],rev=state['revision'],device=dev)
        self.assertEqual(get('file')['body'],b64(b'Mango'))

    def upload(self,raw):
        course=self.local('course',name='Test')['id']
        k=self.local('mediaStart',course=course,name='one.pdf',size=len(raw))['id']
        for i in range(0,len(raw),5):
            self.local('mediaBlock',id=k,data=b64(raw[i:i+5]),offset=i)
        self.local('mediaFinish',id=k)
        return course,k

    def test_media(self):
        body=b'%PDF-1.6 ABC'
        c,k=self.upload(body)
        self.local('completion',course=c,lesson=k,done=True)
        c2,k2=self.upload(body)
        self.assertEqual(len(list(self.h.root.glob('*.media'))),1)
        self.assertEqual(self.local('mediaOpen',course=c2,id=k2),body)
        self.local('position',course=c2,lesson=k2,position=4)
        lessons=self.local('state')['courses']
        self.assertEqual(lessons[1]['lessons'][0]['position'],1)
        self.assertTrue(lessons[1]['lessons'][0]['done'])
        c3=self.local('course',name='Next')['id']
        k3=self.local('reference',course=c3,source=c2,original=k2)['id']
        self.assertEqual(self.local('mediaOpen',course=c3,id=k3),body)
        self.upload(b'%PDF-1.6 XYZ')
        self.assertEqual(len(list(self.h.root.glob('*.media'))),2)

    def test_format_errors(self):
        for cls in (atlas372.Book,atlas372.Tiles):
            self.assertRaises(ValueError,cls,io.BytesIO(bytes(200)))
        self.assertRaises(ValueError,atlas372.hilbert,12,-1,2)
        self.assertEqual(atlas372.hilbert(1,1,0),4)

if __name__=='__main__':
    unittest.main(verbosity=2)
