"""Smoke tests for local analysis. Only generated fixtures and the bundled demo."""
import io,sys, tempfile, unittest, subprocess
from pathlib import Path
from unittest.mock import AsyncMock, patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from fastapi.testclient import TestClient
import app,material12
from docx import Document

class Materials(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.old=app.DB
        app.DB=Path(self.tmp.name)/'test.sqlite'
        self.client=TestClient(app.app,headers={'X-Mango':'1'})
        self.client.__enter__()

    def tearDown(self):
        self.client.__exit__(None,None,None)
        app.DB=self.old
        self.tmp.cleanup()

    def send(self,name,data,summary=False):
        return self.client.post('/agent/api/knowledge/material',files={'file':(name,data)},data={'summarize':str(summary)})

    def test_document_summary(self):
        buf=io.BytesIO()
        doc=Document()
        doc.add_paragraph('Предложение обсудили во вторник. '*300)
        doc.save(buf)
        ai=AsyncMock(return_value="Сводка теста")
        with patch.object(app.ai,'private_summary',ai):
            r=self.send('test.docx',buf.getvalue(),True)
            self.assertEqual(r.status_code,200,r.text[:200])
            self.assertTrue(r.json()['partial'])
            self.assertIn("вторник",r.json()["text"])
            self.assertEqual(r.json()['summary'],'Сводка теста')
            self.assertLess(len(ai.call_args.args[1]),1700)
        self.assertFalse(list(app.DB.parent.glob('.material-*')))
        self.assertEqual(self.send('test.txt',b'hello').json()['text'],'hello')
        self.assertEqual(self.send('bad.exe',b'hi').status_code,400)
        self.assertEqual(self.send('bad.ogg',b'hi').status_code,400)
        self.assertFalse(list(app.DB.parent.glob('.material-*')))

    def test_real_video_decode(self):
        r=self.send('demo.mp4',(app.ROOT/'public/video-demo.mp4').read_bytes())
        self.assertEqual(r.status_code,200,r.text[:200])
        self.assertIn('с ·',r.json()['text'])

    def test_voice(self):
        ogg=subprocess.check_output(['ffmpeg','-loglevel','error','-f','lavfi','-i','sine=frequency=200:duration=1','-c:a','libopus','-f','ogg','pipe:1'])
        with patch('video_local.transcript',return_value=[dict(start=.1,end=.9,text='Проверено')]) as fake:
            r=self.send('voice.oga',ogg)
            self.assertEqual(r.json()['text'],'0.1 с · Проверено')
            self.assertEqual(len(fake.call_args.args[0]),16000)

if __name__=='__main__':unittest.main()
