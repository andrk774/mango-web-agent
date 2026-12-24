"""Isolated feature and external transport tests. No account credentials."""
import sys,os,asyncio,time,unittest,tempfile,json
from pathlib import Path
from unittest.mock import patch,Mock,AsyncMock
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from fastapi.testclient import TestClient
import app as a, delivery,engines,integrations,telegram_bot,owner_profile
from browser import DEMO

class V4(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.dir=tempfile.TemporaryDirectory()
  a.DB=Path(cls.dir.name)/'test.sqlite'
  cls.client=TestClient(a.app).__enter__()
 @classmethod
 def tearDownClass(cls):
  cls.client.__exit__(None,None,None);cls.dir.cleanup()
 def api(self,path,body=None,code=200):
  r=self.client.request('GET' if body is None else 'POST','/agent/api/'+path,json=body,headers={'X-Mango':'1'})
  self.assertEqual(r.status_code,code,r.text[:140]);return r.json()
 def test_01_catalog(self):
  with patch('engines.models',AsyncMock(side_effect=a.Problem('offline'))):
   data=self.api('integrations')
   self.assertIsNone(data['ollama'])
   self.assertEqual(len(data['services']),5)
   self.assertEqual(self.client.get('/agent/api/integrations').status_code,403)
   self.api('integrations/model',dict(engine='local',model='../missing'),400)
   self.api('integrations/model',dict(engine='paid',model='foo'),422)

 def test_02_ollama(self):
  async def fake(path,data=None):
   return {'tags':{'models':[dict(name='deepseek-r1:1.5b',size=900000000),dict(name='other:cloud',size=10),
                   dict(name='online',size=12,remote_host='elsewhere')]},
           'show':{'model_info':{'a':2}},'chat':{'message':{'content':'Манго'}}}[path]
  with patch('engines.call',fake):
   self.assertEqual(self.api('integrations')['ollama'],['deepseek-r1:1.5b'])
   self.api('integrations/model',dict(engine='ollama',model='other:cloud'),400)
   self.api('integrations/model',dict(engine='ollama',model='deepseek-r1:1.5b'))
   a.ai.ollama='';self.client.portal.call(integrations.init)
   self.assertEqual(self.api('integrations/test',{})['sample'],'Манго')
   if 'qwen.gguf' in a.ext.models():self.api('integrations/model',dict(engine='local',model='qwen.gguf'))
   else:a.ai.ollama='';a.ai.available=False

 def runauto(self,success=True,**kwargs):
  j=self.api('autopilot',{'urls':[DEMO],**kwargs})
  for i in range(200):
   r=self.api('jobs/'+j['id'])
   if r['state'] not in ('queued','running'):break
   time.sleep(.1)
  self.assertEqual(r['state'],'done' if success else 'error',r['message'])
  return r

 def test_03_autopilot(self):
  self.api('autopilot',dict(q='отправь письма'),400)
  self.api('autopilot',dict(q='прочитай',node='unknown'),400)
  r=self.runauto(q='Собери таблицу',archive='xlsx',goal='Forma')
  self.assertEqual(r['mode'],'table');self.assertTrue(r['result']['verification']['matched'])
  self.assertTrue(r['result']['archived']['name'].endswith('.xlsx'))
  before=len(self.api('studio')['files'])
  self.runauto(False,q='Сравни источники',goal='definitely absent')
  self.assertEqual(len(self.api('studio')['files']),before)
  r=self.runauto(q='Нажми «Показать форматы»',goal='GLB')
  self.assertEqual(r['mode'],'agent')
  self.assertTrue(r['result']['archived']['name'].endswith('.pdf'))
  r=self.runauto(q='Сравни источники',archive='docx')
  self.assertEqual(r['mode'],'deep')

 def test_04_confirmation(self):
  env={name:'test-fixture' for names in delivery.CONFIG.values() for name in names}
  j=self.runauto(q='Таблица',archive='xlsx')
  with patch.dict(os.environ,env),patch('delivery.transmit',new_callable=AsyncMock) as send:
   self.assertNotIn('test-fixture',str(self.api('integrations')))
   for s in delivery.CONFIG:
    send.reset_mock()
    p=dict(service=s,to='reader@example.org',job=j['id'])
    if s=='gmail':self.api('integrations/preview',{**p,'to':'two,emails@example.org'},400)
    d=self.api('integrations/preview',p)
    t=dict(ticket=d['ticket'],approved=True)
    self.api('integrations/send',{**t,'approved':False},422)
    self.api('integrations/send',{**t,'to':'other'},422)
    send.assert_not_called()
    self.api('integrations/send',t)
    self.api('integrations/send',t,400)
    self.assertEqual(send.await_count,1)
    self.assertEqual(send.await_args.args[0:2],(s,'POST'))
    if s=='sheets':self.assertIn('valueInputOption=RAW',send.await_args.args[2])
    if s=='gmail':self.assertIn('raw',send.await_args.kwargs['json'])
   d=self.api('integrations/preview',p)
   delivery.pending[d['ticket']]=(0,d)
   self.api('integrations/send',dict(ticket=d['ticket'],approved=True),400)
   for s in ('telegram','sheets','drive','notion'):self.api('integrations/check/'+s,{})
   self.api('integrations/check/gmail',{},400)

 def test_05_github(self):
  with patch.object(a.net,'read',AsyncMock(side_effect=[{'body':b'{"default_branch":"main","full_name":"a/b"}'},
                           {'body':b'[{"number":1,"title":"hello","pull_request":{}}]'}])) as rd:
   self.api('integrations/github',{'name':'a/../b'},422)
   d=self.api('integrations/github',{'name':'a/b'})
   self.assertTrue(d['issues'][0]['pr']);self.assertEqual(rd.await_count,2)

 def test_06_owner(self):
  self.api('profiles',dict(name='mobile',zone='bad'),422)
  self.assertEqual(self.api('profiles',dict(name='mobile',zone='Asia/Tokyo'))['zone'],'Asia/Tokyo')
  with patch.dict(os.environ,{'DISPLAY':':0','HOME':self.dir.name}),patch('shutil.which',return_value='chromium'),patch('subprocess.call') as proc:
   with self.assertRaises(SystemExit):owner_profile.launch('../other','google')
   owner_profile.launch('work','gemini')
   cmd=proc.call_args.args[0]
   self.assertTrue(cmd[-1].startswith('https://gemini.google.com/'))
   self.assertFalse(any('debugging' in x for x in cmd))

 def test_07_telegram(self):
  client=Mock()
  client.request.return_value={'jobs':[]}
  msg={'chat':{'type':'private','id':1},'from':{'id':1},'text':'/status','date':time.time()}
  self.assertIn('Mango',telegram_bot.reply(msg,'1',client))
  self.assertIsNone(telegram_bot.reply(msg,'2',client))
  self.assertIsNone(telegram_bot.reply({**msg,'date':0},'1',client))
  client.run.return_value={'result':{'sources':[]}}
  self.assertIn('Нет',telegram_bot.reply({**msg,'text':'/find тест'},'1',client))
  client.run.assert_called_once()

if __name__=='__main__':unittest.main()

