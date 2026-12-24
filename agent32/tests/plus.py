import io,json,time,sys,tempfile,pathlib,zipfile,unittest,wave
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]))
import app
from browser import DEMO
from fastapi.testclient import TestClient
from PIL import Image,ImageDraw,ImageFont
from openpyxl import load_workbook
from docx import Document
from pypdf import PdfReader
class Suite(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.temp=tempfile.TemporaryDirectory()
  app.DB=pathlib.Path(cls.temp.name)/'test.sqlite'
  cls.client=TestClient(app.app).__enter__()
 @classmethod
 def tearDownClass(cls):
  cls.client.__exit__(None,None,None)
  cls.temp.cleanup()
 def req(self,path,data=None,method=None,files=None,code=200):
  r=self.client.request(method or ('POST' if data!=None or files else 'GET'),'/agent/api/'+path,headers={'X-Mango':'1'},json=data,files=files)
  assert r.status_code==code,(r.status_code,r.content[:250])
  return r
 def api(self,path,*a,**kw):return self.req(path,*a,**kw).json()
 def runjob(self,**c):
  ident=self.api('jobs',c)['id']
  for _ in range(250):
   d=self.api('jobs/'+ident)
   if d['state'] in ['done','live']:return d
   assert d['state'] in ['running','queued'],d
   time.sleep(.2)
  raise AssertionError('job timeout')
 def test_files(self):
  info=self.api('studio')
  assert len(info['prompts'])>=13 and info['resources']['free']>0
  self.api('files',files={'file':('unsupported.exe',b'abc')},code=400)
  x=self.api('files',files={'file':('sample.txt','Пример 123'.encode())})
  assert self.req('files/'+x['id']).content.decode()=='Пример 123'
  assert self.api('library',dict(query='Пример'))['matches']
  self.api('files/'+x['id'],method='DELETE')
  self.req('files/'+x['id'],code=404)
 def test_settings(self):
  out=self.api('settings',{'theme':'dark','lang':'en','memory':'Тест','allowed':['example.org']})
  assert self.api('studio')['settings']['theme']=='dark'
  self.api('jobs',dict(mode='fetch',urls=['https://www.python.org/']),code=400)
  self.api('settings',{'theme':'auto','lang':'ru','allowed':[]})
  p=self.api('prompts',{'name':'Тест','prompt':'Создай плитку'})
  assert self.api('prompts/'+p['id'],{'state':'waiting'})['state']=='waiting'
 def test_scan(self):
  im=Image.new('RGB',(740,150),'white');ImageDraw.Draw(im).text((23,18),'MANGO WEB 2026',fill='black',font=ImageFont.truetype('DejaVuSans.ttf',54))
  buf=io.BytesIO();im.save(buf,'PNG')
  f=self.api('files',files={'file':('asset.png',buf.getvalue()),'code':(None,'F01')})
  assert f['code']=='F01'
  assert 'MANGO' in self.api('files/'+f['id']+'/ocr',{})['text'].upper()
  assert self.req('files/'+f['id']).content==buf.getvalue()
  assert self.api('studio')['prompts'][0]['state']=='ready'
 def test_speech(self):
  buf=io.BytesIO()
  with wave.open(buf,'w') as f:
   f.setparams((1,2,16000,16000,'NONE',''));f.writeframes(b'\0\0'*16000)
  data=self.api('speech',files={'file':('sample.wav',buf.getvalue(),'audio/wav')})
  assert isinstance(data['text'],str)
 def test_exports(self):
  d=self.runjob(mode='table',urls=[DEMO],row='li',columns={'Название':'li'},priority=2)
  base='jobs/'+d['id']+'/export/'
  def f(fmt):return io.BytesIO(self.req(base+fmt).content)
  assert load_workbook(f('xlsx')).active.max_row==4
  assert len(Document(f('docx')).paragraphs)>0
  assert len(PdfReader(f('pdf')).pages)>0
  assert self.api('jobs/'+d['id']+'/pin',{})['pinned']
  assert 'Mango' in self.api('jobs/'+d['id']+'/draft',{})['text']
  assert 'archive.json' in zipfile.ZipFile(io.BytesIO(self.req('backup').content)).namelist()
 def test_flow(self):
  flow=[dict(mode='fetch',urls=[DEMO]),dict(mode='table',columns={'Заголовок':'h1'})]
  f=self.api('flows',{'name':'Сценарий','steps':flow})
  assert len(f['steps'])==2
  d=self.runjob(mode='flow',flow=flow)
  assert d['result']['rows'][0]['Заголовок']=='Мастерская Mango'
  assert d['percent']==100 and len(d['result']['stages'])==2
  self.api('flows/'+f['id'],method='DELETE')
 def test_live(self):
  d=self.runjob(mode='browser',urls=[DEMO]);k='jobs/'+d['id']
  s=self.api(k+'/frame')
  assert len(s['image'])>1400 and len(s['controls'])>0
  id=next(x['id'] for x in s['controls'] if 'Показать' in x['label'])
  self.api(k+'/act',dict(op='click',id=id))
  assert 'GLB' in self.api(k+'/verify',{'value':'GLB'})['matches'][0]
  recorded=self.api(k+'/record',{'name':'Демо'})
  assert len(recorded['steps'])==1 and recorded['steps'][0]['actions'][0]['kind']=='click'
  self.api(k+'/act',dict(op='finish'))
  replay=self.runjob(mode='flow',flow=recorded['steps'])
  assert 'GLB' in replay['result']['docs'][0]['text']
 def test_monitor(self):
  j=self.runjob(mode='monitor',urls=[DEMO],zone='Asia/Novosibirsk',cron='0 8 * * *')
  assert j['result']['visual']['after']
  m=self.api('state')['monitors'][0]
  from datetime import datetime
  from zoneinfo import ZoneInfo
  assert datetime.fromtimestamp(m['next'],ZoneInfo('Asia/Novosibirsk')).hour==8
 def test_grounding(self):
  d=self.runjob(mode='fetch',urls=[DEMO],name='phantomtoken',goal='phantomtoken')
  assert not d['result']['verification']['matched']
  d=self.runjob(mode='fetch',urls=[DEMO],goal='Мастерская Mango')
  assert d['result']['verification']['matched']
 def test_studio_export(self):
  img=(pathlib.Path(__file__).resolve().parents[1]/'public/icon-192.png').read_bytes()
  self.api('files',files={'file':('asset.png',img),'code':(None,'F02')})
  with zipfile.ZipFile(io.BytesIO(self.req('studio/archive').content)) as z:
   entries=json.loads(z.read('prompts.json'))
   assert any(p['id']=='F01' and p['qa'] for p in entries)
   assert any(p.endswith('asset.png') for p in z.namelist())
   assert all(p.startswith('images/') or p=='prompts.json' for p in z.namelist())
 def test_plan(self):
  proposal=self.api('propose',dict(query='Собери таблицу по https://example.org/'))
  assert proposal['steps'][0]['urls']==['https://example.org/'] and proposal['steps'][-1]['mode']=='table'
  self.api('flows',proposal)
  self.api('propose',dict(query=''),code=400)
 def test_import(self):
  d=self.runjob(mode='table',urls=[DEMO])
  for ext in ('docx','xlsx','pdf'):
   b=self.req('jobs/'+d['id']+'/export/'+ext).content
   f=self.api('files',files={'file':('export.'+ext,b)})
   assert 'Mango' in self.api('files/'+f['id']+'/text')['text']
 def test_priority(self):
  import asyncio
  from extensions import Capacity
  async def check():
   c=Capacity(1);await c.take(1)
   low=asyncio.create_task(c.take(0));high=asyncio.create_task(c.take(2))
   await asyncio.sleep(0);c.release();await asyncio.sleep(0)
   assert high.done() and not low.done()
   c.release();await low;c.release();assert c.free==1
  asyncio.run(check())
 def test_pwa(self):
  assert self.client.get('/agent/manifest.webmanifest').json()['display']=='standalone'
  assert self.client.get('/agent/sw.js').status_code==200
if __name__=='__main__':unittest.main()

