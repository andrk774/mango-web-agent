"""Local acceptance tests. No external network, accounts or production database."""
import sys,unittest,tempfile,time,json,asyncio
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import app as a
from net import Problem
from browser import DEMO
from fastapi.testclient import TestClient

class Version3(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.dir=tempfile.TemporaryDirectory()
  a.DB=Path(cls.dir.name)/'test.sqlite'
  cls.c=TestClient(a.app).__enter__()
 @classmethod
 def tearDownClass(cls):
  cls.c.__exit__(None,None,None);cls.dir.cleanup()
 def req(self,path,data=None,method=None,code=200):
  r=self.c.request(method or ('POST' if data is not None else 'GET'),'/agent/api/'+path,json=data,headers={'X-Mango':'1'})
  self.assertEqual(r.status_code,code,r.text[:280]);return r
 def api(self,*args,**kw):return self.req(*args,**kw).json()
 def wait(self,j,expected='done'):
  for n in range(320):
   v=self.api('jobs/'+j['id'])
   if v['state'] not in ['queued','running']:
    self.assertEqual(v['state'],expected,v['message']);return v
   time.sleep(.1)
  self.fail('timeout')
 def job(self,**kw):return self.wait(self.api('jobs',kw))
 def test_dataset(self):
  spec=self.api('datasets/plan',dict(prompt='Материалы Mango')) 
  assert spec['columns'][0]['is_primary_key']
  spec.update(row='li',columns=[dict(name='Материал',type='string',selector='@text',is_primary_key=True)])
  run=self.api('datasets',dict(spec=spec,urls=[DEMO],target_rows=1));sid=run['config']['dataset_id'];p='datasets/'+sid
  self.api(p+'/populate',dict(target_rows=3),code=400)
  self.wait(run);assert self.api(p)['count']==1
  self.wait(self.api(p+'/populate',dict(target_rows=3)))
  assert self.api(p)['count']==3
  part=self.api(p+'/rows?offset=1&limit=1')
  assert part['total']==3 and 'Steel Warden' in part['rows'][0]['Материал']
  self.wait(self.api(p+'/populate',dict(target_rows=3)));assert self.api(p)['count']==3
  bad=self.api(p+'/populate',dict(reset=True,target_rows=2));self.api('jobs/'+bad['id']+'/cancel',{})
  assert self.api(p)['count']==3
  self.wait(self.api(p+'/populate',dict(reset=True,target_rows=2)));assert self.api(p)['count']==2
  self.api(p,method='DELETE');self.req(p,code=404)
 def test_types(self):
  self.req('datasets',dict(spec={'name':'bad','columns':[dict(name='k',type='boolean',is_primary_key=True)]},urls=[DEMO]),code=422)
  self.req('datasets',dict(spec={'name':'bad','columns':[dict(name='k',is_primary_key=True)]*11},urls=[DEMO]),code=422)
 def test_navigation(self):
  j=self.job(mode='agent',navigate=True,q='Где находятся форматы экспорта?',goal='GLB',urls=[DEMO],strict=True,max_steps=2)
  assert j['result']['verification']['matched'] and 'Показать форматы' in j['result']['log']
  self.req('jobs',dict(mode='agent',navigate=True,q='Посмотри',urls=[DEMO]),code=400)
 def test_validator(self):
  original=a.net.read
  seen=[]
  async def fake(url,*args):
   seen.append(args[-1])
   return dict(url=url,status=304,body=b'',headers={'etag':'"v1"'})
  a.net.read=fake
  try:
   j=self.job(mode='fetch',urls=['https://example.org/'],if_none_match='"v1"')
   assert j['result']['docs'][0]['not_modified'] and seen[0]['If-None-Match']=='"v1"'
  finally:a.net.read=original
 def test_limits(self):
  import atlas
  s={'type':'object','properties':{'price':{'type':'number','minimum':3},'rows':{'type':'array','items':{'type':'string'}}},'required':['price','rows']}
  atlas.validate_schema(s)
  assert atlas.shape(s,dict(price='4',rows=['a']))==dict(price=4,rows=['a'])
  with self.assertRaises(ValueError):atlas.shape(s,dict(price=2,rows=['ok']))
 def test_agent(self):
  j=self.job(mode='agent',q='Нажми «Показать форматы»',urls=[DEMO],goal='GLB',capture=True,strict=True,
     output_schema={'type':'object','properties':{'title':{'type':'string'},'heading':{'type':'string'}},'required':['title']})
  r=j['result'];assert r['verification']['matched'] and r['structured'][0]['title']=='Мастерская Mango'
  k='jobs/'+j['id']
  assert self.req(k+'/steps/1/image').content.startswith(b'\xff\xd8')
  assert 'GLB' in self.req(k+'/steps/1/html').text
  self.api(k,method='DELETE');self.req(k+'/steps/1/image',code=404)
 def test_strict(self):
  j=self.wait(self.api('jobs',dict(mode='agent',q='Нажми «Несуществующая кнопка»',strict=True,urls=[DEMO])),'error')
  assert j['message']
  self.req('jobs',dict(mode='agent',q='read',urls=[DEMO],output_schema={'type':'object','properties':{'k':{'type':'function'}}}),code=400)
  self.req('jobs',dict(mode='agent',steps=['вверх','вниз'],max_steps=1,urls=[DEMO]),code=400)
 def test_deep(self):
  j=self.job(mode='deep',q='редактор моделей',urls=[DEMO])
  r=j['result'];assert r['evidence'] and '[1]' in r['report'] and r['sources'][0]['url']==DEMO
  t=self.job(mode='deep',q='текстуры',prior=j['id'],urls=[DEMO],depth='max')
  assert t['result']['prior']==j['id'] and len(t['result']['sources'])==1
 def test_events(self):
  j=self.api('jobs',dict(mode='fetch',urls=[DEMO]))
  data=self.req('jobs/'+j['id']+'/events').text
  assert 'event: complete' in data and '"done"' in data
  assert self.api('usage')['runs']>=1
 def test_group(self):
  cmd={'mode':'fetch','urls':[DEMO]}
  n=len(self.api('state')['jobs'])
  self.req('batch',dict(tasks=[cmd,dict(mode='fetch',urls=[])]),code=400)
  assert len(self.api('state')['jobs'])==n
  group=self.api('batch',dict(tasks=[cmd,cmd]))
  self.assertEqual(len(group['ids']),2)
  self.api('runs/cancel',group)
  assert all(r['state'] in ('done','cancelled') for r in self.api('runs/get',group)['jobs'])
 def test_monitor_edit(self):
  j=self.job(mode='monitor',urls=[DEMO]);k='monitors/'+j['monitor']
  m=self.api(k+'/edit',dict(name='Проверка',cron='0 9 * * *',zone='Asia/Novosibirsk',purpose='Mango'))
  assert m['name']=='Проверка' and m['config']['zone']=='Asia/Novosibirsk'
  self.req(k+'/edit',dict(cron='bad'),code=400)
  self.wait(self.api(k+'/run',{}));assert self.api(k)['changes']==0
  self.api(k+'/delete',{})
 def test_fetch(self):
  cmd=dict(mode='fetch',urls=[DEMO],ttl=90,purpose='редактор моделей')
  first=self.job(**cmd)['result']['docs'][0]
  second=self.job(**cmd)['result']['docs'][0]
  assert 'Forma' in first['highlights'][0] and second['cached']
  self.req('jobs',dict(mode='fetch',urls=[DEMO,DEMO],if_none_match='tag'),code=400)
 def test_filters(self):
  self.req('jobs',dict(mode='search',q='Mango',after='2026-11-01',before='2025-01-01'),code=400)
  self.req('jobs',dict(mode='search',q='Mango',channel='papers',year=2026,year_max=2002),code=400)
  self.req('jobs',dict(mode='search',q='Mango',recency=10,before='2025-01-01'),code=400)
if __name__=='__main__':unittest.main()
