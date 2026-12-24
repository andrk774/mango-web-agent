"""Session boundaries for the opt-in help channel. Uses synthetic frame markers only."""
import asyncio
import base64
import unittest
from unittest.mock import patch

from fastapi import HTTPException
from mobile26 import server as m

HOST='https://example.test'
FLAGS=dict(ready=True, control=False, manual=True, source='screen',
           analysis=True, assistant=True, actions=True, apps=True)
IMAGE=base64.b64encode(b'\xff\xd8\xffsample\xff\xd9').decode()
OTHER=base64.b64encode(b'\xff\xd8\xffsecond\xff\xd9').decode()


class SupportTests(unittest.TestCase):
    def setUp(self):
        self.now=10
        self.b=m.Bridge(lambda:self.now)
        self.b.local=True
        invite=self.b.exchange(dict(op='new',approved=True,support=True),HOST)
        self.pc=invite['token']
        self.r=self.b.room
        self.phone=self.call(self.r.invite,'join',code='123456')['token']
        self.poll()
        self.call(self.pc,'accept',approved=True,code='123456',**FLAGS)
        self.poll(frame=IMAGE)

    def call(self,token,op,**args):
        return self.b.exchange(dict(op=op,token=token,**args),HOST)

    def help(self,token,task,**args):
        return self.call(token,'help',task=task,**args)

    def poll(self,**args):
        return self.call(self.phone,'poll',**FLAGS,**args)

    def enable(self):
        self.help(self.phone,'accept',approved=True)

    def test_explicit_opt_in(self):
        with self.assertRaises(HTTPException):self.help(self.pc,'accept',approved=True)
        with self.assertRaises(HTTPException):self.help(self.phone,'accept',approved=1)
        with self.assertRaises(HTTPException):self.help(self.pc,'say',text='Hello')
        with self.assertRaises(HTTPException):self.help(self.pc,'freeze')
        self.help(self.phone,'leave')
        with self.assertRaises(HTTPException):self.enable()
        self.assertNotIn('support',self.poll())

    def test_chat_bounds(self):
        self.enable()
        for bad in (None,1,{},'  ','a'*241,'bad\0'):
            with self.assertRaises(HTTPException):self.help(self.pc,'say',text=bad)
        for i in range(13):self.help(self.phone,'say',text=str(i),author='owner')
        state=self.call(self.pc,'status')['support']
        self.assertEqual(len(state['messages']),10)
        self.assertEqual(state['messages'][0],dict(seq=4,text='3',author='device'))
        self.help(self.phone,'leave')
        self.assertIsNone(self.r.support)
        self.assertEqual(self.r.frame,IMAGE)

    def test_marker_uses_original_frame(self):
        self.enable()
        with self.assertRaises(HTTPException):self.help(self.phone,'freeze')
        shot=self.help(self.pc,'freeze')
        self.poll(frame=OTHER)
        for x in (-.1,1.01,True,float('nan'),None):
            with self.assertRaises(HTTPException):
                self.help(self.pc,'send',id=shot['id'],x=x,y=.6,text='Here')
        with self.assertRaises(HTTPException):
            self.help(self.phone,'send',id=shot['id'],x=.5,y=.6,text='Here')
        self.help(self.pc,'send',id=shot['id'],x=.5,y=.6,text='Here')
        info=self.poll()
        self.assertNotIn('cmd',info)
        self.assertNotIn('proposal',info)
        self.assertNotIn('frame',info['support']['mark'])
        self.assertEqual(self.help(self.phone,'image',id=shot['id'])['frame'],IMAGE)
        self.assertEqual(self.call(self.pc,'status')['frame'],OTHER)
        with self.assertRaises(HTTPException):
            self.help(self.pc,'send',id=shot['id'],x=.5,y=.6,text='Again')
        self.help(self.phone,'clear')
        with self.assertRaises(HTTPException):self.help(self.phone,'image',id=shot['id'])

    def test_expiry(self):
        self.enable()
        s=self.help(self.pc,'freeze')
        self.now+=60
        self.r.owner_at=self.r.device_at=self.now
        with self.assertRaises(HTTPException):
            self.help(self.pc,'send',id=s['id'],x=.5,y=.5,text='Here')
        self.poll(frame=OTHER)
        s=self.help(self.pc,'freeze')
        self.help(self.pc,'send',id=s['id'],x=.5,y=.6,text='Here')
        self.now+=90
        self.r.owner_at=self.r.device_at=self.now
        with self.assertRaises(HTTPException):self.help(self.phone,'image',id=s['id'])
        self.assertIsNone(self.r.support.mark)

    def test_pause_drops_frames_reports_actions_and_old_polls(self):
        self.enable()
        with self.assertRaises(HTTPException):self.help(self.pc,'pause')
        self.r.features.report=dict(text='discard')
        self.call(self.pc,'suggest',action='youtube')
        self.help(self.pc,'freeze')
        self.help(self.phone,'pause')
        with self.assertRaises(HTTPException):self.help(self.pc,'resume')
        self.assertIsNone(self.r.features.pending)
        self.assertIsNone(self.r.features.report)
        self.assertIsNone(self.r.support.draft)
        self.poll(frame=OTHER)
        self.assertNotIn('frame',self.call(self.pc,'status'))
        with self.assertRaises(HTTPException):self.help(self.pc,'freeze')
        with self.assertRaises(HTTPException):self.call(self.pc,'suggest',action='youtube')
        self.help(self.phone,'resume')
        self.poll(frame=OTHER,epoch=0)
        self.assertFalse(self.r.frame)
        self.poll(frame=IMAGE,epoch=2)
        self.assertEqual(self.r.frame,IMAGE)

    def test_pause_during_ocr(self):
        self.enable()
        def late(frame):
            self.help(self.phone,'pause')
            self.help(self.phone,'resume')
            self.poll(frame=OTHER,epoch=2)
            return dict(text='stale')
        with patch.object(m,'recognize',side_effect=late):
            asyncio.run(self.b.analyze())
        self.assertIsNone(self.r.features.report)

    def test_stop_deletes_support_session(self):
        self.enable()
        self.help(self.pc,'freeze')
        self.call(self.phone,'stop')
        self.assertIsNone(self.b.room)
        with self.assertRaises(HTTPException):self.help(self.pc,'say',text='stale')

