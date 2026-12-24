from pathlib import Path
import os,sys,json
from playwright.sync_api import sync_playwright
import tempfile
folder=tempfile.TemporaryDirectory()
d=Path(folder.name)
audit=Path('check')
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage'])
 c=b.new_context(viewport={'width':1366,'height':850},offline=True,accept_downloads=True)
 p=c.new_page()
 errors=[];urls=[]
 p.on('request',lambda r:urls.append(r.url[:60]) if r.url.startswith('http') else None)
 p.on("pageerror",lambda e:(errors.append(e.message),print('ERROR',e.message[:320],e.stack[:375])))
 p.on("console",lambda e:print(e.type,e.text[:200]) if e.type=='error' else None)
 p.on('dialog',lambda m:(print('dialog',m.message),m.dismiss()))
 p.set_default_timeout(12000)
 html=Path(os.getenv('FORMA_OUT','.'),'Forma.html').read_text()
 if 'origin' in sys.argv:
  p.route("https://forma.invalid/",lambda route:route.fulfill(status=200,content_type="text/html",body=html))
  p.goto('https://forma.invalid/',timeout=60000);urls.clear()
 else:p.set_content(html,timeout=60000)
 q=lambda s:p.locator('#robotLab').locator('#'+s)
 click=lambda s:q(s).click()
 txt=lambda s:q(s).text_content()
 wait=p.wait_for_timeout
 wait(900)
 assert txt('benchCount')=='33 дет.'
 p.screenshot(path=str(Path(os.getenv('FORMA_OUT','..')))+'/Bench.png')
 click('modelTab')
 initial=txt('measures'); print('start',txt('count'),txt('measures'),urls)
 wait(240);p.screenshot(path=str(Path(os.getenv('FORMA_OUT','..')))+'/Lab.png')
 def check(s,needle,timeout=10000):
  try:p.wait_for_function("(arg)=>document.querySelector('#robotLab').shadowRoot.getElementById(arg[0]).textContent.includes(arg[1])",arg=[s,str(needle)],timeout=timeout)
  except Exception:print('FAIL',s,needle,txt(s)[:64],txt('toast')[:180]);raise
 def take(act):
  with p.expect_download(timeout=20000) as info:act()
  download=info.value
  name=d/download.suggested_filename
  download.save_as(name)
  print('download',name.name,name.stat().st_size)
  return name
 def export(kind):
  click('exports');q('formats').get_by_text(kind).click()
 def inputs(s,path):
  q(s).set_input_files(path)
 click('benchTab');wait(500);print('bench',txt('benchCount'),txt('span'),txt('arc'));p.screenshot(path=str(Path(os.getenv('FORMA_OUT','..')))+'/Bench.png')
 click('pin');q('factor1').fill('60');q('factor0').fill('3');q('factor4').fill('10');check('span','230 мм');check('arc','10.8°')
 check('difference','Размах');print('diff',txt('difference'))
 take(lambda:click('record'))
 cfg=take(lambda:click('save'));click('restore');inputs('json',cfg);check('span','230 мм')
 click('rewind');click('toEdit');print('m05 assembly',txt('count'))
 assert int(txt('count'))>25
 click('step');check('state','ПАУЗА');click('reset');click('undo');check('count','25')
 if 'shot' in sys.argv:
  p.set_viewport_size({'width':390,'height':844});wait(500);p.screenshot(path=str(Path(os.getenv('FORMA_OUT','..')))+'/Mobile.png')
  print('NETWORK',urls,'ERRORS',errors);sys.exit()
 if 'quick' not in sys.argv:
  click('step');check('state','ПАУЗА');click('play');wait(520);click('play');print(txt('time'));click('reset')
  click('spread');wait(350);check('state','РАЗБОРКА');click('reset')
  q('mass').fill('318');q('mass').press('Tab');check('total','5.118');click('undo');click('redo')
  click('copy');check('count','26');click('remove');check('count','25')
  saved=take(lambda:click('save'));click('clear');inputs('json',saved);check('count','25')
  originals=json.loads(saved.read_text())['parts']
  bad=json.loads(saved.read_text());bad['parts'][0].update(parent=4,joint='lock')
  inputs('json',{'name':'bad.json','mimeType':'application/json','buffer':json.dumps(bad).encode()})
  check('toast','связи');assert txt('count')=='25'
  for fmt in ['GLB','STL','OBJ','CSV','PNG']:
   name=take(lambda:export(fmt))
   if fmt in ['OBJ','STL','GLB']:
    click('clear');inputs('models',name);wait(600);print('reopened',fmt,txt('count'),txt('measures'),txt('toast')[:45])
    assert int(txt('count'))>0 and txt('measures')==initial
    if fmt=='GLB':
     reopened=json.loads(take(lambda:click('save')).read_text())['parts']
     assert sorted((x['uid'],x['name']) for x in reopened)==sorted((x['uid'],x['name']) for x in originals)
     print('GLB IDs and names roundtrip OK')
    inputs('json',saved);check('count','25');wait(300)
  click('exports');click('send');p.locator('#robotics').click();click('clear');click('add');click('from');check('count','25')
  click('clear')
  for n in ['Основание','Шарнир','Шестерня','Подшипник','Болт','Захват','Сфера','Уголок','Плата','Колесо','Двигатель','Блок','Ось','Профиль','Пластина']:
   click('add');q('catalog').get_by_text(n,exact=True).click()
  assert txt('count')=='15'
  print('library ok')
 click('clear')
 steps=sorted(audit.glob('*.step'))
 if len(steps)==4:
  inputs('models',steps);check('count','36',60000);print('STEP',txt('count'))
 click('circuitTab');check('sheetInfo','Пример')
 for s in sorted((audit/'pcb').rglob('*.kicad_*')):
  if s.suffix=='.kicad_pro': continue
  inputs('kicad',s);check('sheetInfo',s.name+' · ',15000);print(txt('sheetInfo'))
 if not steps:click('demo')
 click('aiTab');check('answers','ПРОВЕРКА')
 from reportlab.pdfgen import canvas
 pdf=d/'guide.pdf'; w=canvas.Canvas(str(pdf));w.drawString(32,650,'Hinge manual. Maximum rated mass is 380 g.');w.save()
 inputs('docs',pdf);check('answers','380',20000)
 q('query').fill('масса');click('ask');check('answers','380');click('forget')
 inputs('docs',{'name':'readme.md','mimeType':'text/markdown','buffer':'Момент 10. Проверка механики.'.encode()})
 check('answers','механики')
 click('modelTab');click('demo')
 p.set_viewport_size({'width':390,'height':844});wait(400);p.screenshot(path=str(Path(os.getenv('FORMA_OUT','..')))+'/Mobile.png')
 click('settingsTab');assert q('right').is_visible();click('partsTab');assert q('left').is_visible()
 for w in [320,390,768,912,1100,1240]:
  p.set_viewport_size({'width':w,'height':780});wait(100)
  print('width',w,q('editor').evaluate('el=>el.scrollWidth'),q('tools').evaluate('el=>el.scrollWidth-el.clientWidth'))
 print('NETWORK',urls,'ERRORS',errors);assert not urls and not errors
 b.close()
