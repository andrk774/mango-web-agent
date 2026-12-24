import asyncio
import base64
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import httpx
from fastapi import FastAPI, HTTPException
from mobile26 import server as m

HOST = "https://mango.example"
FRAME = base64.b64encode(b'\xff\xd8\xffabc\xff\xd9').decode()


class BridgeTests(unittest.TestCase):
    def setUp(self):
        self.now = 100
        self.b = m.Bridge(lambda: self.now)
        self.b.local = True
        self.new = self.call('new',approved=True)
        self.owner = self.new['token']
        self.invite = self.new['url'].split('#pair=')[1]

    def call(self, op, token=None, **kw):
        return self.b.exchange(dict(op=op,token=token,**kw),HOST)

    def ready(self,control=True,assistant=True):
        self.device = self.call('join', self.invite, code='001234')['token']
        return self.call('poll',self.device,ready=True,assistant=assistant,control=control)

    def live(self,control=True,assistant=True,approve=True):
        self.ready(control,assistant)
        self.call('accept',self.owner,code='001234',approved=True,assistant=approve)
        self.call('poll',self.device,ready=True,control=control,assistant=assistant,frame=FRAME)

    def test_invite_and_roles(self):
        self.assertTrue(self.new['qr'].startswith('data:image/png;base64,'))
        self.assertNotEqual(self.invite,self.owner)
        with self.assertRaises(HTTPException):self.call('status',self.invite)
        with self.assertRaises(HTTPException):self.call('new',approved=True)
        self.ready()
        with self.assertRaises(HTTPException):self.call('join',self.invite,code='123456')
        with self.assertRaises(HTTPException):self.call('status',self.device)
        with self.assertRaises(HTTPException):self.call('poll',self.owner)
        info=self.call('status',self.owner)
        self.assertNotIn('code',info)
        self.assertNotIn('frame',info)
        for _ in range(3):
            with self.assertRaises(HTTPException):self.call('accept',self.owner,approved=True,code='123458')
        self.assertIsNone(self.b.room)

    def test_invite_expiration(self):
        self.now+=120
        self.b.room.owner_at=self.now
        with self.assertRaises(HTTPException):self.ready()

    def test_read_only(self):
        self.live(False,False)
        self.assertFalse(self.b.room.assist)
        with self.assertRaises(HTTPException):
            self.call('input',self.owner,version=1,action={'kind':'back'})
        self.assertEqual(self.call('status',self.owner)['frame'],FRAME)

    def test_no_legacy_gestures(self):
        self.live(approve=False)
        self.assertFalse(self.b.room.assist)
        for a in ({'kind':'tap','x':True,'y':0},{'kind':'tap','x':1.1,'y':0},
                  {'kind':'swipe'},{'kind':'back','key':'home'},{'kind':'shell'}):
            with self.assertRaises(HTTPException):self.call('input',self.owner,version=1,action=a)
        with self.assertRaises(HTTPException):self.call('input',self.owner,version=0,action={'kind':'back'})
        for action in ({'kind':'tap','x':.5,'y':.3},{'kind':'back'}):
            with self.assertRaises(HTTPException):self.call('input',self.owner,version=1,action=action)
        poll=dict(ready=True,control=True,assistant=True)
        self.assertFalse(self.b.room.control)
        self.now+=4
        self.assertNotIn('cmd',self.call('poll',self.device,**poll))
        self.now+=2
        self.assertNotIn('frame',self.call('status',self.owner))
        with self.assertRaises(HTTPException):self.call('input',self.owner,version=1,action={'kind':'back'})

    def test_stop(self):
        self.live()
        self.assertTrue(self.b.room.assist)
        self.call('disableAssistant',self.owner)
        self.assertIsNone(self.b.room.features.pending)
        self.call('poll',self.device,ready=True,assistant=True,control=False)
        self.assertFalse(self.b.room.assist)
        self.assertFalse(self.b.room.control)
        self.call('stop',self.device)
        with self.assertRaises(HTTPException):self.call('status',self.owner)
        self.assertIsNone(self.b.room)

    def test_disconnect(self):
        self.live()
        self.now+=19
        with self.assertRaises(HTTPException):self.call('status',self.owner)
        self.assertIsNone(self.b.room)

    def test_legacy_hard_limit(self):
        self.live()
        self.now+=600
        self.b.room.owner_at=self.b.room.device_at=self.now
        with self.assertRaises(HTTPException):self.call('status',self.owner)

    def begin_stream(self,*,manual=True,source="screen",owner=True):
        self.device=self.call('join',self.invite,code='012345')['token']
        self.call('poll',self.device,ready=True,control=False,manual=manual,source=source,assistant=True)
        return self.call('accept',self.owner,approved=True,code='012345',manual=owner,assistant=True)

    def test_manual_long_stream(self):
        r=self.begin_stream()
        self.assertTrue(r['manual'])
        self.assertIsNone(r['seconds'])
        start=self.now
        poll=dict(ready=True,control=False,assistant=True)
        self.call('poll',self.device,**poll,frame=FRAME)
        for _ in range(9001):
            self.now+=10
            self.call('poll',self.device,**poll,same=1)
            r=self.call('status',self.owner,known=1)
            self.assertTrue(r['fresh'])
            self.assertNotIn('frame',r)
        self.assertEqual(r['elapsed'],self.now-start)
        self.assertEqual(self.call('status',self.owner)['frame'],FRAME)
        self.assertIsNone(r['seconds'])
        self.assertFalse(r['control'])
        self.call('disableAssistant',self.device)
        self.assertFalse(self.call('status',self.owner)['assistant'])
        self.call('stop',self.owner)
        self.assertIsNone(self.b.room)

    def test_manual_phone_stop(self):
        self.begin_stream()
        self.call('stop',self.device)
        self.assertIsNone(self.b.room)

    def test_manual_loss_of_device(self):
        self.begin_stream()
        self.now+=10
        self.call('status',self.owner)
        self.now+=9
        with self.assertRaises(HTTPException):self.call('status',self.owner)
        self.assertIsNone(self.b.room)

    def test_manual_loss_of_owner(self):
        self.begin_stream()
        self.now+=10
        self.call('poll',self.device,ready=True)
        self.now+=9
        with self.assertRaises(HTTPException):self.call('poll',self.device,ready=True)
        self.assertIsNone(self.b.room)

    def test_manual_invalid_frame_reference(self):
        self.begin_stream()
        self.call('poll',self.device,ready=True,frame=FRAME)
        self.now+=6
        self.call('poll',self.device,ready=True,same=2)
        self.assertFalse(self.call('status',self.owner)['fresh'])

    def test_timed_screenshot(self):
        self.assertEqual(self.begin_stream(source='still')['seconds'],600)

    def test_timed_older_phone(self):
        self.assertFalse(self.begin_stream(manual=False)['manual'])

    def test_timed_older_desktop(self):
        self.assertFalse(self.begin_stream(owner=False)['manual'])

    def test_pairing_still_expires(self):
        self.ready(False,True)
        self.now+=181
        self.b.room.owner_at=self.b.room.device_at=self.now
        with self.assertRaises(HTTPException):self.call('status',self.owner)

    def test_bad_frame(self):
        for v in ['a',None,'a'*185001,'x+/=','ABCD']:
            with self.assertRaises(HTTPException):m.picture(v)


class HTTPTests(unittest.IsolatedAsyncioTestCase):
    async def test_origin_and_limits(self):
        app=FastAPI()
        m.install(app)
        with patch.object(m,'origin',lambda:HOST):
            async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app),base_url=HOST) as client:
                hdr={'Origin':HOST,'X-Mango':'1'}
                req=dict(op='new',approved=True)
                for bad in [{},{**hdr,'Origin':'null'},{**hdr,'Sec-Fetch-Site':'cross-site'}]:
                    self.assertEqual((await client.post(m.CHANNEL,json=req,headers=bad)).status_code,403)
                self.assertEqual((await client.post(m.CHANNEL,json={'f':'a'*201000},headers=hdr)).status_code,413)
                self.assertEqual((await client.post(m.CHANNEL,json=req,headers=hdr)).status_code,200)
                self.assertEqual((await client.get(m.BASE+'assistant.sock')).status_code,404)
                self.assertEqual((await client.get(m.BASE+'origin')).status_code,404)

    async def test_assistant(self):
        with tempfile.TemporaryDirectory() as path, patch.object(m,'origin',lambda:HOST), \
                patch.object(m,'WORK',Path(path)),patch.object(m,'SOCKET',Path(path)/'session.sock'):
            b=m.Bridge()
            await b.open()
            try:
                self.assertTrue(b.local)
                self.assertEqual(m.SOCKET.stat().st_mode & 0o777,0o600)
                async def ask(**req):
                    r,w=await asyncio.open_unix_connection(m.SOCKET)
                    w.write(json.dumps(req).encode()+b'\n')
                    reply=json.loads(await r.readline())
                    w.close()
                    await w.wait_closed()
                    return reply
                self.assertIn('error',await ask(op='view'))
                b.room=m.Session(b.clock())
                b.room.state='live'
                b.room.frame=FRAME
                b.room.fresh=b.clock()
                b.room.version=1
                self.assertIn('error',await ask(op='view'))
                b.room.assist=True
                self.assertEqual((await ask(op='view'))['frame'],FRAME)
                self.assertIn('error',await ask(op='input',version=1,action={'kind':'back'}))
                self.assertIn('error',await ask(op='read'))
                self.assertIn('error',await ask(op='suggest',action='wifi'))
                f=b.room.features
                f.actions=f.analysis=f.apps=True
                status=await ask(op='status')
                self.assertTrue(status['apps'] and status['fresh'])
                self.assertNotIn('frame',status)
                self.assertNotIn('report',status)
                f.report=dict(text='Example',version=1)
                self.assertEqual((await ask(op='read'))['report']['text'],'Example')
                self.assertIn('error',await ask(op='suggest',action='unknown'))
                self.assertEqual((await ask(op='suggest',action='youtube'))['status'],'pending')
                self.assertEqual(f.pending['actor'],'ai')
                b.exchange(dict(op='disableAssistant',token=b.room.owner),HOST)
                self.assertIsNone(f.pending)
                self.assertIn('error',await ask(op='read'))
                self.assertIn('error',await ask(op='suggest',action='wifi'))
                b.room.assist=True
                self.assertTrue((await ask(op='stop'))['ok'])
                self.assertIsNone(b.room)
            finally:await b.close()


if __name__=='__main__':unittest.main()
