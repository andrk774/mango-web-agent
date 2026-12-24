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
 click('aiTab')
 inputs('ocrPack',dict(name='broken.zip',mimeType='application/zip',buffer=b'invalid'));check('ocrInfo','Не совпадает')
 inputs('ocrPack',Path('Mango-OCR-RU-EN.zip'))
 check('ocrInfo','OCR готов',60000)
 from PIL import Image,ImageDraw,ImageFont
 img=Image.new('RGB',(790,150),'white')
 ImageDraw.Draw(img).text((46,34),'MANGO 274   ПРИВЕТ',font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',50),fill='black')
 img.save(d/'scan.png');inputs('docs',d/'scan.png');check('answers','274',40000)
 print('OCR',txt('answers')[-70:]);click('forget')
 from reportlab.pdfgen import canvas
 pdf=d/'scan.pdf';w=canvas.Canvas(str(pdf),pagesize=(790,150));w.drawImage(str(d/'scan.png'),0,0,790,150);w.save()
 inputs('docs',pdf);check('answers','274',45000);print('OCR PDF',txt('answers')[-50:]);click('forget')
 inputs('docs',[{'name':'one.md','mimeType':'text/plain','buffer':b'Link to [[two]]'},{'name':'two.md','mimeType':'text/plain','buffer':b'Two [[one]]'}]);check('answers','SHA-256')
 click('modelTab')
 click('storageBtn');click('snapshot');check('storeState','Снимок')
 p.keyboard.press('Escape');click('clear');click('storageBtn');click('recover');check('count','25')
 print('RECOVERY OK')
 print('NETWORK',urls,'ERRORS',errors);assert not urls and not errors
