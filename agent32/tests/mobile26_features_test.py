import asyncio
import base64
import io
import unittest
from unittest.mock import patch
from fastapi import HTTPException
from PIL import Image, ImageDraw, ImageFont
from mobile26 import server as m
from mobile26.features import ACTIONS, APPS
from mobile26.recognition import recognize

HOST = 'https://example.test'
FRAME = base64.b64encode(b'\xff\xd8\xfftest\xff\xd9').decode()
FLAGS = dict(ready=True, source='screen', control=False, manual=True,
             analysis=True, assistant=True, actions=True, apps=True)


class FeaturesTests(unittest.TestCase):
    def setUp(self):
        self.now = 100
        self.bridge = m.Bridge(lambda: self.now)
        self.bridge.local = True
        self.room = m.Session(self.now)
        self.bridge.room = self.room
        self.owner = self.room.owner
        self.phone = self.call('join', self.room.invite, code='235711')['token']

    def call(self, op, token, **params):
        return self.bridge.exchange(dict(op=op, token=token, **params), HOST)

    def launch(self, phone=None, pc=None):
        self.call('poll', self.phone, **{**FLAGS, **(phone or {})})
        self.call('accept', self.owner, approved=True, code='235711', **{**FLAGS, **(pc or {})})
        return self.poll(frame=FRAME)

    def poll(self, **params):
        return self.call('poll', self.phone, **{**FLAGS, **params})

    def offer(self, action='wifi'):
        self.call('suggest', self.owner, action=action)
        return self.poll()['proposal']

    def test_phone_opt_in_required(self):
        info = self.launch(phone=dict(actions=1,analysis='true'))
        self.assertFalse(info['actions'] or info['analysis'])
        with self.assertRaises(HTTPException): self.offer()

    def test_owner_opt_in_required(self):
        info = self.launch(pc=dict(actions=False,analysis=False))
        self.assertFalse(info['actions'] or info['analysis'])
        with self.assertRaises(HTTPException): self.offer()

    def test_no_still_extensions(self):
        info = self.launch(phone=dict(source='still'))
        self.assertFalse(info['actions'] or info['analysis'] or info['manual'])

    def test_legacy_clients(self):
        info = self.launch(pc=dict(manual=False))
        self.assertFalse(info['actions'] or info['analysis'] or info['manual'])

    def test_only_owner_and_known_actions(self):
        self.launch()
        with self.assertRaises(HTTPException):self.call('suggest',self.phone,action='wifi')
        for action in ['input','https://example.test',None,{},'tap']:
            with self.assertRaises(HTTPException): self.offer(action)
        for code in ACTIONS:
            p = self.offer(code)
            self.assertEqual((p['actor'],p['action']), ('pc',code))
            self.assertNotIn('cmd',self.poll())
            self.assertNotIn('proposal',self.poll(decision=dict(id=p['id'],result='accepted')))

    def test_old_android_cannot_be_upgraded_by_pc(self):
        self.assertFalse(self.launch(phone={'apps':False})['apps'])
        with self.assertRaises(HTTPException):self.offer('youtube')
        self.assertEqual(self.offer('calculator')['action'],'calculator')

    def test_old_portal_and_nonboolean_capability(self):
        self.assertFalse(self.launch(pc={'apps':1})['apps'])
        with self.assertRaises(HTTPException):self.offer('youtube')

    def test_launch_off_phone_revokes_immediately(self):
        self.launch()
        self.offer('youtube')
        info=self.poll(apps=False)
        self.assertFalse(info['apps'])
        self.assertNotIn('proposal',info)
        with self.assertRaises(HTTPException):self.offer('youtube')
        self.assertNotIn('proposal',self.poll())

    def test_youtube_active_consent_and_no_external_targets(self):
        self.assertTrue(self.launch()['apps'])
        for name in ('com.google.android.youtube','https://www.youtube.com/', 'intent://pair','youtube?video=1'):
            with self.assertRaises(HTTPException):self.offer(name)
        self.room.features.suggest(self.room,self.now,'youtube','ai')
        p=self.poll()['proposal']
        self.assertEqual((p['actor'],p['action']),('ai','youtube'))
        self.assertIn('запуск',self.poll(decision=dict(id=p['id'],result='launched'))['notice'])
        self.assertFalse(self.call('disableActions',self.owner)['apps'])
        with self.assertRaises(HTTPException):self.offer('youtube')

    def test_launch_catalog_matches_android_visibility(self):
        from pathlib import Path
        import re,xml.etree.ElementTree as ET
        base=Path(__file__).resolve().parents[1]
        native=base/'native/android/app/src/main'
        root=native if native.is_dir() else base/'mobile26/viewer'
        src=root/'java/app/mango/bridge' if root==native else root
        manifest=ET.parse(root/'AndroidManifest.xml')
        name='{http://schemas.android.com/apk/res/android}name'
        ids=re.findall(r'\("([a-z]+)", "[^"]+", "([^"]+)"\)',(src/'LaunchApp.java').read_text())
        self.assertEqual(set(APPS),set(dict(ids)))
        packages=set(dict(ids).values())
        diagnostics=set()
        report=src/'PhoneReport.java'
        if report.is_file() and '"com.topjohnwu.magisk"' in report.read_text():
            diagnostics.add('com.topjohnwu.magisk')
        self.assertFalse(packages & diagnostics)
        self.assertEqual(packages|diagnostics,{x.get(name) for x in manifest.findall('queries/package')})
        self.assertNotIn('android.permission.QUERY_ALL_PACKAGES',{x.get(name) for x in manifest.findall('uses-permission')})

    def test_one_pending_and_replay(self):
        self.launch()
        p = self.offer()
        with self.assertRaises(HTTPException): self.offer()
        self.assertEqual(self.poll(decision=dict(id='old',result='accepted'))['proposal'],p)
        self.assertEqual(self.poll(decision=dict(id=p['id'],result=['accepted']))['proposal'],p)
        self.call('cancelProposal', self.phone, id=p['id'])
        second = self.offer('quieter')
        self.assertGreater(second['seq'],p['seq'])
        self.assertNotEqual(second['id'],p['id'])
        self.assertEqual(self.poll(decision=dict(id=p['id'],result='accepted'))['proposal'],second)
        self.assertNotIn('proposal',self.call('disableActions',self.owner))
        with self.assertRaises(HTTPException): self.offer()

    def test_timeouts(self):
        self.launch()
        self.now += 5
        with self.assertRaises(HTTPException): self.offer()
        self.poll(same=1)
        self.offer()
        for n in range(5):
            self.now += 9
            self.call('status',self.owner)
            report=self.poll(same=1)
        self.assertNotIn('proposal',report)
        self.assertIn('истекло',report['notice'])

    def test_assistant_is_independent(self):
        self.launch(pc={'assistant':False})
        with self.assertRaises(HTTPException):self.room.features.suggest(self.room,self.now,'wifi','ai')
        self.assertEqual(self.offer()['actor'],'pc')
        self.assertNotIn('proposal',self.poll(actions=False))
        with self.assertRaises(HTTPException): self.offer()

    def test_ocr_rate_and_revocation(self):
        self.launch()
        with patch.object(m,'recognize',return_value={'text':'Тест'}) as read:
            asyncio.run(self.bridge.analyze())
            self.assertNotIn('report', self.poll())
            self.assertEqual(self.call('status',self.owner)['report']['text'],'Тест')
            asyncio.run(self.bridge.analyze())
            self.poll(frame=base64.b64encode(b'\xff\xd8\xfftest2\xff\xd9').decode())
            asyncio.run(self.bridge.analyze())
            self.assertEqual(read.call_count,1)
            self.now+=4
            asyncio.run(self.bridge.analyze())
            self.assertEqual(read.call_count,2)
            self.now+=1
            self.assertNotIn('report',self.call('status',self.owner))
            self.call('disableAnalysis',self.phone)
            self.assertIsNone(self.room.features.report)
            self.assertFalse(self.poll(frame=FRAME)['analysis'])
            self.now+=4
            asyncio.run(self.bridge.analyze())
            self.assertEqual(read.call_count,2)

    def test_late_ocr_ignored(self):
        self.launch()
        def during_scan(frame):
            self.call('disableAnalysis',self.owner)
            return dict(text='late')
        with patch.object(m,'recognize',side_effect=during_scan):
            asyncio.run(self.bridge.analyze())
        self.assertIsNone(self.room.features.report)

    def test_jpeg_ocr(self):
        self.assertIn('error',recognize(FRAME))
        image=Image.new('RGB',(440,220),'white')
        font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',37)
        draw=ImageDraw.Draw(image)
        draw.text((20,25),'Настройки',font=font,fill='black')
        draw.text((20,115),'Bluetooth',font=font,fill='black')
        buf=io.BytesIO()
        image.save(buf,format='JPEG')
        result=recognize(base64.b64encode(buf.getvalue()).decode())
        self.assertEqual(result['kind'],'Настройки')
        self.assertIn('Bluetooth',result['text'])
