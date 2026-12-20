"""Server contract test. No inference or external calls. Use a local response fixture."""
import http.client
import json
import tempfile
import time
import unittest
from pathlib import Path
from threading import Thread
from unittest.mock import patch
import server as app

class TestService(unittest.TestCase):
    def setUp(self):
        self.srv=app.ThreadingHTTPServer(('127.0.0.1',0),app.Handler)
        Thread(target=self.srv.serve_forever,daemon=True).start()
        app.job.clear()
    def tearDown(self):
        self.srv.shutdown()
        self.srv.server_close()
    def request(self,url,data=None):
        conn=http.client.HTTPConnection('127.0.0.1',self.srv.server_port,timeout=8)
        try:
            if data is None:conn.request('GET',url)
            else:conn.request('POST',url,json.dumps(data),{'Content-Type':'application/json','X-Forma':'1'})
            response=conn.getresponse()
            return response.status,json.loads(response.read())
        finally:conn.close()
    def test_local_video(self):
        conn=http.client.HTTPConnection('127.0.0.1',self.srv.server_port,timeout=8)
        try:
            conn.request('GET','/api/ping')
            res=conn.getresponse()
            self.assertEqual(res.status,200)
            self.assertIn('media-src blob:;',res.getheader('Content-Security-Policy'))
        finally:conn.close()

    def test_flow(self):
        with tempfile.TemporaryDirectory() as d, patch.object(app,'HERE',Path(d)), patch.object(app,'ready',return_value=True):
            Path(d,'infer.py').write_text("import sys,time,pathlib\\ntime.sleep(.3)\\npathlib.Path(sys.argv[sys.argv.index('--out')+1]).write_text('{\\\"format\\\":\\\"fixture\\\"}')".replace("\\n","\n"))
            data={'steps':16,'seed':1,'text':'test'}
            code,res=self.request('/api/jobs',data)
            self.assertEqual(code,202)
            self.assertEqual(self.request('/api/jobs',data)[0],409)
            for _ in range(80):
                code,job=self.request('/api/jobs/'+res['id'])
                if job['state']!='running':break
                time.sleep(.1)
            self.assertEqual(job['state'],'done')
            self.assertEqual(job['mesh']['format'],'fixture')
            self.assertEqual(self.request('/api/jobs/unknown')[0],404)
            self.assertEqual(self.request('/api/jobs',{**data,'steps':-2})[0],400)
            self.assertEqual(self.request('/api/jobs',{**data,'text':' '})[0],400)
            self.assertEqual(self.request('/api/jobs',{'steps':16,'seed':1,'image':'bad'})[0],400)
if __name__=='__main__':unittest.main()

