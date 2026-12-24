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
 esc=lambda:p.keyboard.press('Escape')
 click('circuitTab')
 def sch(n,s):return dict(name=n,mimeType='text/plain',buffer=s.encode())
 inputs('kicad',[
 sch('root.kicad_sch','(kicad_sch(uuid root)(sheet(at 1 2)(size 10 5)(uuid a)(property "Sheetname" "Left")(property "Sheetfile" "part.kicad_sch"))(sheet(at 40 2)(size 10 5)(uuid b)(property "Sheetname" "Right")(property "Sheetfile" "part.kicad_sch")))'),
 sch('part.kicad_sch','(kicad_sch(symbol(lib_id "R")(at 24 3)(property "Reference" "R1"(at 20 2))(instances(project "test"(path "/root/a"(reference "R1"))(path "/root/b"(reference "R2")))))(wire(pts(xy 1 1)(xy 8 1)))(label "Data"(at 1 1)))'),
 sch('board.kicad_pcb','(kicad_pcb(net 1 "/Left/Data")(net 2 "/Right/Data")(segment(start 5 5)(end 50 5)(net 1))(segment(start 3 3)(end 20 3)(net 2)))')])
 check('sheetInfo','root.kicad_sch')
 assert q('sheets').locator('option').count()==4
 q('lookup').fill('R2');click('find');check('sheetInfo','Right')
 q('nets').select_option('/Right/Data');check('netTitle','2 ↔ board.kicad_pcb · 1')
 print('REPEATED SHEETS',txt('sheetInfo'),txt('netTitle'))
 files=sorted(x for x in (audit/'pcb/main_pcb').glob('*') if x.suffix in ['.kicad_pcb','.kicad_sch'])
 inputs('kicad',files);check('sheetInfo','Quiver_PT3_Main',30000)
 print('TREE',txt('sheets'),txt('sheetInfo'))
 assert q('sheets').locator('option').count()==6
 q('nets').select_option('GND');check('netTitle','↔')
 print('NET',txt('netTitle'));click('partner');check('sheetInfo','kicad_pcb')
 q('sheets').select_option('0')
 q('lookup').fill('C19');click('find');print('C19',txt('toast'),txt('sheetInfo'))
 click('benchTab');click('experiments')
 for i in range(3):
  q('caseName').fill('Стенд '+str(i));click('remember')
 assert 'Стенд 2' in txt('cases')
 print(txt('cases')[:100])
 inputs('replacePart',audit/'prop plate.step');check('experimentMsg','Масштаб',30000);print(txt('experimentMsg'))
 click('fromTrace');click('optimise');check('fitResult','100')
 state=take(lambda:click('fitSave'));click('optimise');inputs('fitFile',state);check('fitResult','Итерация 100')
 csv=take(lambda:click('series'));assert len(csv.read_text().splitlines())>200
 esc();click('toEdit');click('advanced')
 file=take(lambda:click('manifest'));m=json.loads(file.read_text());assert len(set(i['id'] for i in m['parts']))==len(m['parts'])
 inp=take(lambda:click('exampleCSV'));inputs('costFile',inp);check('totals','103.50')
 click('toBench');check('benchCount','дет.')
 print('LINK',txt('benchCount'),txt('span'));assert q('factor1').input_value()=='32'
 q('factor1').fill('60');click('toEdit');click('advanced');click('toBench')
 assert q('factor1').input_value()=='60'
 click('toEdit');q('tree').locator('button').filter(has_text='Консоль').last.click()
 q('dims0').fill('120');q('dims0').press('Tab')
 q('rot2').fill('-45');q('rot2').press('Tab')
 click('advanced');click('toBench');assert q('factor1').input_value()=='45';check('span','294 мм')
 print('LINK checked both ways',txt('span'))
 click('modelTab');click('advanced');click('collision')
 click('advanced');take(lambda:click('scaleShot'))
 click('sequence');click('applyOrder');click('nextStep');check('orderText','1 /');click('endSteps')
 click('advanced');q('volume').fill('900000000000');click('filterVol');check('workshopMsg','— 0')
 q('volume').fill('0');click('filterVol');check('workshopMsg','— '+str(len(m['parts'])))
 esc();click('step');click('advanced');out=take(lambda:click('hinges'));assert len(out.read_text().splitlines())>1
 print('NETWORK',urls,'ERRORS',errors);assert not urls and not errors
 b.close()
