"""Offline release checks, no model downloads and no paid operations."""
import base64
import hashlib
import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
import server
import local_weights as lw

class TestOffline(unittest.TestCase):
    def setUp(self):
        server.job.clear()
        self.png=base64.b64encode((server.HERE.parent/'examples'/'corgi-input.png').read_bytes()).decode()
    def tearDown(self):server.job.clear()

    def test_independent_models(self):
        with tempfile.TemporaryDirectory() as d,patch.object(server,'MODELS',Path(d)):
            self.assertFalse(server.ready('photo'))
            (Path(d)/'triposr-q8.pt').write_bytes(b'fixture')
            self.assertTrue(server.ready('photo'))
            self.assertFalse(server.ready('text'))
    def test_missing(self):
        with patch.object(server,'ready',return_value=False):
            self.assertEqual(server.run_job({'image':self.png})[0],503)
    def test_modes(self):
        with patch.object(server,'ready',return_value=True),patch.object(server.threading,'Thread') as worker:
            for mode,payload in [('text',{'text':'vase','grid':96,'seed':1,'steps':16}),
                                 ('photo',{'image':self.png,'grid':160,'cutout':True})]:
                server.job.clear()
                self.assertEqual(server.run_job(payload.copy())[0],202)
                self.assertEqual(worker.call_args.kwargs['args'][0]['grid'],payload['grid'])
    def test_bad_fields(self):
        with patch.object(server,'ready',return_value=True):
            for data in ({'text':'x','steps':16,'seed':2,'grid':256},
                         {'image':self.png,'grid':128},{'image':self.png,'cutout':'no'},
                         {'image':self.png,'text':'test'},{'image':self.png,'url':'https://example.invalid'}):
                with self.assertRaises(ValueError):server.run_job(data)
    def test_bad_weights(self):
        with tempfile.TemporaryDirectory() as d,patch.object(lw,'MODELS',Path(d)):
            file=Path(d)/'clip-q6.pt'
            file.write_bytes(b'test')
            with self.assertRaises(ValueError):lw.checked_path(file.name)
    def test_no_connection(self):
        # The audit hook fires before a new TCP connection can be made.
        r=subprocess.run([sys.executable,'-c',
            "import local_weights,socket;local_weights.offline();socket.socket().connect(('127.0.0.1',1))"],
            cwd=server.HERE,capture_output=True,text=True)
        self.assertIn('Network disabled for Forma inference',r.stderr)
    def test_runtime_has_no_remote_route(self):
        source=(server.HERE/'server.py').read_text(encoding='utf8')
        self.assertNotIn('api/tripo',source)
        self.assertNotIn('api/install',source)
        html=(server.HERE.parent/'Forma.html').read_text(encoding='utf8')
        self.assertNotIn('apiKey',html)
        self.assertNotIn('openapi.tripo3d.ai',html)
        self.assertNotIn('tripo/create',html)
    def test_launcher(self):
        self.assertIn("('127.0.0.1',0)",(server.HERE/'launch.py').read_text(encoding='utf8'))

if __name__=='__main__':unittest.main()
