import base64
import json
from pathlib import Path
import sys
import time
import unittest
from unittest.mock import patch
sys.path[:0]=[str(Path(__file__).resolve().parents[1]),str(Path(__file__).resolve().parent)]
from control28_test import allow_test,send
from control28 import host,lan,artex31
from mobile26.errors import HTTPException

class Artex(unittest.TestCase):
    def setUp(self):
        allow=patch.object(lan,'private',allow_test)
        allow.start();self.addCleanup(allow.stop)
        self.control=host.Control()
        self.addCleanup(self.control.close)
        self.center=self.control.center
        invite=self.center.request(dict(op='new',approved=True,ip='127.0.0.1'))
        self.key=invite['token'];self.peer=self.center.peers[self.key]
        self.srv=self.peer.receiver
        status,r=send(self.srv,dict(op='join',token=self.peer.invite,name='Test',code='223344',approved=True,scopes=['assist','voice']))
        assert status==200
        self.phone=r['token']
    def pc(self,op,**kw):return self.center.request(dict(op=op,token=self.key,**kw))
    def dev(self,op,code=200,**kw):
        status,r=send(self.srv,dict(op=op,token=self.phone,**kw))
        self.assertEqual(status,code,r)
        return r
    def enable(self):
        self.pc('allow',code='223344',scopes=['assist'],approved=True)
        return self.dev('status')['assist']['serial']
    def test_one_use(self):
        serial=self.enable()
        self.dev('voice',403,text='громче',approved=True)
        self.dev('assist-preview',403,serial=serial,approved=True,text='Подмена',mode='drive')
        item=self.pc('assist-preview',serial=serial,text='Далее',mode='drive',approved=True)
        args=dict(id=item['id'],serial=serial)
        self.assertEqual(self.dev('status')['assist']['text'],'Далее')
        with self.assertRaises(HTTPException):self.pc('assist-take',**args)
        self.dev('assist-yes',409,id='stale',serial=serial,approved=True)
        self.dev('assist-yes',approved=True,**args)
        self.dev('assist-yes',403,approved=True,**args)
        self.dev('assist-take',403,**args)
        self.assertTrue(self.pc('assist-take',**args)['item']['accepted'])
        with self.assertRaises(HTTPException):self.pc('assist-take',**args)
        self.dev('assist-yes',409,approved=True,**args)
    def test_revocation_stop_disconnect(self):
        serial=self.enable()
        for kind in ['stop','timeout','revoke','lost']:
            item=self.dev('assist-send',approved=True,serial=serial,text='Показать форматы',mode='guide')
            if kind=='timeout':self.peer.assist.deadline=0
            elif kind=='stop':self.dev('assist-stop')
            elif kind=='lost':self.peer.last_phone-=9
            else:
                self.pc('allow',approved=True,scopes=[])
                self.dev('assist-stop',403)
                self.pc('allow',approved=True,scopes=['assist'])
            with self.assertRaises(HTTPException):self.pc('assist-take',id=item['id'],serial=serial)
            serial=self.dev('status')['assist']['serial']
            self.assertNotIn('kind',self.pc('status')['assist'])
    def test_isolation(self):
        self.dev('assist-send',403)
        serial=self.enable()
        self.dev('assist-send',400,serial=serial,approved=True,mode='shell',text='test')
        self.dev('assist-send',400,serial=serial,approved=True,mode='plan',text='a'*221)
        item=self.dev('assist-send',serial=serial,approved=True,mode='plan',text='Тест')
        self.dev('assist-yes',403,serial=serial,approved=True,id=item['id'])
        self.dev('assist-send',409,serial=serial,approved=True,mode='plan',text='Тест 2')
        self.assertEqual(self.pc('assist-take',serial=serial,id=item['id'])['item']['text'],'Тест')
        self.assertNotIn('frame',self.dev('status',view=True))
        self.dev('assist-listen',400,approved=True,audio='invalid')
    def test_worker_policy(self):
        for op,params in [('answer',dict(id='a'*32,approved=True,model='../bad.gguf',context='abcd',question='say')),
                          ('win-list',{}),('win-act',dict(approved=True,window='bad')),('cancel',dict(id='../../foo'))]:
            status,_=self.control.respond(json.dumps(dict(target='artex',op=op,**params)).encode())
            self.assertIn(status,(400,403,409))
        self.assertEqual(self.control.respond(b'{"target":"artex","op":"capabilities"}')[0],200)
    def test_windows_selection_and_replay(self):
        win=self.control.artex.windows
        def call(op,**params):
            return win.handle(dict(op='win-'+op,approved=True,**params))
        def local(op,*args):
            return dict(items=[dict(label=x) for x in (['Example'] if op=='list' else ['Назад','Удалить'])])
        with patch.object(win,'run',local):
            key=call('list')['items'][0]['id']
            first,bad=call('controls',window=key)['items']
            self.assertFalse(bad['can'])
            with self.assertRaises(HTTPException):call('act',window=key,button=bad['id'])
            call('act',window=key,button=first['id'])
            with self.assertRaises(HTTPException):call('act',window=key,button=first['id'])
if __name__=='__main__':unittest.main()
