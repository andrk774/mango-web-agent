"""Local tests with a generated sample and simulated vidIQ services. No account needed."""
import sys,io,zipfile,time,json,unittest,tempfile,subprocess,asyncio
from pathlib import Path
from types import SimpleNamespace
from contextlib import asynccontextmanager
from unittest.mock import AsyncMock,patch
from urllib.parse import urlsplit,parse_qs
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import app,creator,video_local as video,vidiq_bridge as v
from net import Problem
from fastapi.testclient import TestClient

class Studio(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.dir=tempfile.TemporaryDirectory()
  app.DB=Path(cls.dir.name)/'test.sqlite'
  cls.client=TestClient(app.app).__enter__()
  cls.h={'X-Mango':'1'}
  cls.demo=app.ROOT/'public/video-demo.mp4'
 @classmethod
 def tearDownClass(cls):
  cls.client.__exit__(None,None,None);cls.dir.cleanup()
 def test_csv(self):
  rows,skipped=creator.parse((app.ROOT/'public/video-example.csv').read_bytes())
  r=creator.audit(rows)
  self.assertEqual((len(rows),skipped,r['views'],r['outliers'],r['ctr']),(8,0,32170,2,5.53))
  self.assertEqual(r['channels'][0]['median'],2340)
 def test_archive(self):
  data=io.BytesIO()
  with zipfile.ZipFile(data,'w') as z:
   z.writestr('Totals.csv','Date,Views\n2026-01-01,5')
   z.writestr('Chart data.csv','Date,Title,Views\n2026-01-01,X,1\n2026-01-02,X,4')
   z.writestr('Table data.csv','Video title,Views,Impressions,Impressions click-through rate (%)\nX,5,100,5')
  r=self.client.post('/agent/api/creator/csv',headers=self.h,files={'file':('data.zip',data.getvalue())})
  self.assertEqual(r.status_code,200)
  self.assertEqual(r.json()['ctr'],5)
  self.assertEqual(r.json()['count'],1)
 def test_missing(self):
  r=creator.audit(*creator.parse(b'Title,Views\nA,0\nB,\nC,6'))
  self.assertIsNone(r['ctr']);self.assertIsNone(r['rows'][0]['engagement'])
  self.assertEqual(r['skipped'],1)
  with self.assertRaises(Problem):creator.parse(b'private,text\n1,test')
 def test_retention(self):
  r=creator.audit(*creator.parse(b'Title,Views,Average view duration,Duration\nA,300,0:01:30,180'))
  self.assertEqual(r['rows'][0]['retention'],50)
 def test_feed(self):
  rows=creator.parse_feed(b'<feed xmlns="http://www.w3.org/2005/Atom" xmlns:media="http://search.yahoo.com/mrss/"><entry><title>Title</title><author><name>Demo</name></author><media:group><media:community><media:statistics views="56"/></media:community></media:group></entry></feed>')
  self.assertEqual(creator.audit(rows)['views'],56)
 def test_invalid_media(self):
  r=self.client.post('/agent/api/video/inspect',headers=self.h,files={'file':('file.mp4',b'not a movie')})
  self.assertEqual(r.status_code,400)
  for start,end in [(0,130),(-1,0),(30,10),(20,601)]:
   with self.assertRaises(Problem):video.window(dict(duration=600),start,end)
 def test_limits(self):
  r=self.client.post('/agent/api/video/inspect',headers=self.h,data={'samples':'200'},files={'file':('demo.mp4',self.demo.read_bytes())})
  self.assertEqual(r.status_code,422)
  self.assertEqual(self.client.get('/agent/api/video/status').status_code,403)
 def test_time_window(self):
  d=video.process(self.demo,'inspect',1,3,4,False,False,'',False)
  self.assertEqual([f['time'] for f in d['frames']],[1,1.5,2,2.5])
  self.assertTrue(d['frames'][2]['delta']>30)
  self.assertEqual(len(d['levels']),8)
 def test_no_audio(self):
  path=Path(self.dir.name)/'silent.mp4'
  subprocess.run(['ffmpeg','-v','error','-i',str(self.demo),'-an','-c:v','copy',str(path)],check=True)
  d=video.process(path,'inspect',0,2,2,False,True,'',False)
  self.assertFalse(d['meta']['audio']);self.assertEqual(d['speech'],[])
  with self.assertRaises(Problem):video.process(path,'audio',0,2,2,False,True,'',False)
 def test_speech(self):
  path=Path(self.dir.name)/'speech.mp4'
  if b'flite' not in subprocess.check_output(['ffmpeg','-hide_banner','-filters']):self.skipTest('No flite source')
  subprocess.run(['ffmpeg','-v','error','-i',str(self.demo),'-f','lavfi','-i',"flite=text='This is a short video about making music and taking photos.':voice=slt",'-map','0:v','-map','1:a','-c:v','copy','-c:a','aac','-shortest',str(path)],check=True)
  d=video.process(path,'inspect',0,0,3,False,True,'',False)
  self.assertTrue(d['speech']);self.assertIn('music',d['speech'][0]['text'].lower())

class Provider(unittest.IsolatedAsyncioTestCase):
 async def asyncSetUp(self):
  self.m=v.Vidiq()
  self.m.client_id=''
  self.m.oauth=AsyncMock(side_effect=[{'client_id':'demo'},{'access_token':'fixture-mock-value','expires_in':600}])
  q=await self.m.begin();self.params=parse_qs(urlsplit(q['url']).query)
 async def finish(self):
  self.assertTrue(await self.m.finish(self.params['state'][0],'test',v.ROOT))
 async def test_oauth(self):
  self.assertEqual(self.params['code_challenge_method'],['S256'])
  self.assertFalse(await self.m.finish('wrong','test',v.ROOT))
  await self.finish()
  self.assertFalse(await self.m.finish(self.params['state'][0],'test',v.ROOT))
  self.m.reset();self.assertFalse(self.m.ready())
 async def test_issuer(self):
  self.assertFalse(await self.m.finish(self.params['state'][0],'test','https://example.org/'))
  self.assertFalse(self.m.ready())
 async def test_live_catalog_mock(self):
  await self.finish()
  @asynccontextmanager
  async def session():yield fake
  tool=SimpleNamespace(name='vidiq_test',title='',description='Cost: 5 credit(s)',inputSchema={'type':'object','properties':{'q':{'type':'string'}},'required':['q']},annotations=None)
  fake=SimpleNamespace(list_tools=AsyncMock(side_effect=[SimpleNamespace(tools=[tool],nextCursor='2'),SimpleNamespace(tools=[],nextCursor=None)]),
            call_tool=AsyncMock(return_value=SimpleNamespace(content=[],structuredContent={'answer':'demo'},isError=False)))
  self.m.session=session
  await self.m.refresh()
  self.assertEqual(fake.list_tools.await_count,2)
  with self.assertRaises(Problem):self.m.review('vidiq_test',{})
  d=self.m.review('vidiq_test',{'q':'demo'})
  self.assertTrue(d['requires_budget'])
  with self.assertRaises(Problem):await self.m.execute(v.Execute(ticket=d['ticket'],confirm=True))
  fake.call_tool.assert_not_called()
  d=self.m.review('vidiq_test',{'q':'demo'})
  p=v.Execute(ticket=d['ticket'],confirm=True,allow_cost=True)
  self.assertEqual((await self.m.execute(p))['data']['answer'],'demo')
  with self.assertRaises(Problem):await self.m.execute(p)
  fake.call_tool.assert_awaited_once_with('vidiq_test',{'q':'demo'})
 async def test_cancel(self):
  await self.finish()
  self.m.tools={'test':dict(schema={'type':'object'},description='')}
  d=self.m.review('test',{})
  self.assertTrue(d['requires_budget'])
  self.m.reset()
  with self.assertRaises(Problem):await self.m.execute(v.Execute(ticket=d['ticket'],confirm=True,allow_cost=True))

if __name__=='__main__':unittest.main()

