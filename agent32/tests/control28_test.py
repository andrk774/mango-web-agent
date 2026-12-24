import base64
import hashlib
import http.client
import json
import os
from pathlib import Path
import socket
import ssl
import tempfile
import threading
import time
import unittest
from unittest.mock import patch
import httpx
from fastapi import FastAPI
from mobile26.server import Session
from control28 import host,lan
from desk20 import launch

def send(receiver,data,path='/v1/bridge',headers=None):
    pem=ssl.get_server_certificate(receiver.server_address,timeout=4)
    assert hashlib.sha256(ssl.PEM_cert_to_DER_cert(pem)).hexdigest()==receiver.pin
    tls=ssl.create_default_context(cadata=pem)
    c=http.client.HTTPSConnection(*receiver.server_address,timeout=5,context=tls)
    try:
        c.request('POST',path,json.dumps(data),{'Content-Type':'application/json',**(headers or {})})
        r=c.getresponse()
        return r.status,json.loads(r.read())
    finally:c.close()

def allow_test(ip):
    return ip=='127.0.0.1'

class Access(unittest.IsolatedAsyncioTestCase):
    async def test_web(self):
        base='http://127.0.0.1:3808'
        app=FastAPI();host.install(app)
        h={'Origin':base,'X-Mango':'1'}
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app,client=('127.0.0.1',47863)),base_url=base) as c:
            self.assertEqual((await c.get(host.BASE)).status_code,200)
            self.assertEqual((await c.get(host.BASE,headers={'X-Forwarded-Host':'external.example'})).status_code,403)
            self.assertEqual((await c.post(host.API,headers=h,json={'cmd':'state'})).status_code,200)
            self.assertEqual((await c.post(host.API,headers={**h,'Origin':'http://external.example'},json={'cmd':'start'})).status_code,403)
            self.assertEqual((await c.post(host.API,headers=h,json={'target':'bridge','op':'new','ip':'1.1.1.1','approved':True})).status_code,400)
            self.assertEqual((await c.post(host.API,headers=h,json={'target':'bridge','op':'new','ip':'127.0.0.1','approved':True})).status_code,400)
            self.assertEqual((await c.post(host.API,headers=h,json={'cmd':'state','big':'x'*8200})).status_code,413)
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app,client=('192.168.0.9',17171)),base_url=base) as c:
            self.assertEqual((await c.get(host.BASE)).status_code,403)

class Consent(unittest.TestCase):
    def test_policy(self):
        for h in ('127.0.0.1','8.8.8.8','169.254.1.1','172.32.0.2','192.168.1.1:80','test.invalid','192.168.1.01','::1'):
            self.assertFalse(lan.private(h))
        for h in ('10.8.1.1','172.16.10.1','192.168.0.7'):self.assertTrue(lan.private(h))
    @patch.object(lan,'private',allow_test)
    def test_lan(self):
        b=lan.LocalBridge()
        self.addCleanup(b.close)
        created=b.desktop(dict(op='new',ip='127.0.0.1',approved=True))
        r=b.engine.room
        receiver=b.receiver
        self.assertNotIn(r.invite,created['qr'])
        join=dict(token=r.invite,code='492110',op='join')
        self.assertEqual(send(receiver,join,headers={'Origin':'https://evil.example'})[0],403)
        self.assertEqual(send(receiver,join,path='/agent/')[0],403)
        self.assertEqual(send(receiver,dict(op='status',token=r.owner))[0],403)
        code,device=send(receiver,join)
        self.assertEqual(code,200)
        self.assertEqual(send(receiver,join)[0],403)
        key=device['token']
        def peer(op='poll',**kw):return send(receiver,dict(token=key,op=op,**kw))
        def owner(op='status',**kw):return b.desktop(dict(token=r.owner,op=op,**kw))
        flags=dict(manual=True,source='screen',ready=True,control=False,actions=True,apps=True,assistant=True,analysis=True)
        frame=base64.b64encode(b'\xff\xd8\xffdemo\xff\xd9').decode()
        self.assertEqual(peer(frame=frame,**flags)[1]['state'],'ready')
        self.assertFalse(r.frame)
        self.assertFalse(r.assist)
        self.assertFalse(r.features.analysis)
        with self.assertRaises(host.HTTPException):owner('accept',approved=True,code='123456')
        owner('accept',approved=True,code=join['code'],**flags)
        self.assertEqual(peer(frame=frame,**flags)[1]['state'],'live')
        self.assertEqual(owner()['frame'],frame)
        self.assertIsNone(r.until)
        with self.assertRaises(host.HTTPException):owner('suggest',action='anything')
        owner('suggest',action='youtube')
        proposal=peer(**flags)[1]['proposal']
        self.assertEqual(proposal['actor'],'pc')
        peer(decision=dict(id=proposal['id'],result='declined'),**flags)
        self.assertNotIn('proposal',owner())
        peer('help',task='accept',approved=True)
        owner('help',task='say',text='Проверка')
        self.assertEqual(peer(**flags)[1]['support']['messages'][0]['text'],'Проверка')
        peer('help',task='pause')
        peer(frame=frame,epoch=0,**flags)
        self.assertNotIn('frame',owner())
        cb=receiver.server_address
        owner('stop')
        time.sleep(.7)
        with self.assertRaises(OSError):socket.create_connection(cb,timeout=1).close()

if __name__=='__main__':unittest.main()
