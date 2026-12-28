"""Replay the packaged 37.4 editor under the Android CSP. Mock only platform IO and TTS."""
import io,os,sys,base64,wave,zipfile,json,urllib.parse,hashlib
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
apk=zipfile.ZipFile(sys.argv[1])
fake=io.BytesIO()
with wave.open(fake,'wb') as stream:
 stream.setnchannels(1)
 stream.setsampwidth(2)
 stream.setframerate(16000)
 stream.writeframes(bytes(16000*2))
csp="default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; media-src blob: data:; connect-src blob: data:; worker-src blob:; base-uri 'none'; form-action 'none'; frame-src 'none'"
host='https://motion.mango.invalid/'
text='Зима | Горы в снегу.\nЛето | Солнечное море.'
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),args=['--disable-dev-shm-usage','--no-sandbox'])
 p=browser.new_page(viewport={'width':390,'height':844},locale='ru',service_workers='block',has_touch=True,is_mobile=True)
 p.set_default_timeout(6000)
 errors=[];network=[]
 def serve(r):
  url=r.request.url
  if not url.startswith(host):
   network.append(url);return r.abort()
  key=urllib.parse.urlsplit(url).path.lstrip('/')
  if 'assets/'+key not in apk.namelist():return r.fulfill(status=403)
  r.fulfill(body=apk.read('assets/'+key),content_type={'js':'text/javascript','css':'text/css','html':'text/html'}[key.split('.')[-1]]+'; charset=utf-8',headers={'Content-Security-Policy':csp})
 p.route('**/*',serve)
 p.on('dialog',lambda d:d.accept())
 p.on('pageerror',lambda e: errors.append(str(e)))
 p.add_init_script('const fake='+json.dumps(base64.b64encode(fake.getvalue()).decode())+''';
 window.calls=[];window.saved=[]; window.StudioBridge={
 speak:t=>{calls.push(t);setTimeout(()=>motionVoiceReady374(true),0)},
 voiceRead:n=>fake, voiceSize:()=>atob(fake).length, voiceClear:()=>{},
 begin:(name,n)=>{window.current={name,n,b:''};return true},
 append:data=>{current.b+=atob(data);return true},
 finishSave:()=>{saved.push(current);setTimeout(()=>motionExportDone374(1),5);return true},
 abortSave:()=>{},close:()=>window.didClose=true
 };''')
 def poll(js):
  for i in range(120):
   if p.evaluate(js):return
   p.wait_for_timeout(50)
  raise AssertionError(js)
 try:
  p.goto(host+'motion374.html#text='+urllib.parse.quote(text))
  expect(p.locator('#script')).to_have_value(text)
  p.click('[data-tab=story]');p.click('#generate')
  for width in [320,390,470]:
   p.set_viewport_size({'width':width,'height':844})
   assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
  p.set_viewport_size({'width':390,'height':844})
  p.evaluate('window.scrollTo(0,0)')
  p.screenshot(path=str(Path(os.getenv('TMPDIR','/tmp'))/'mobile-motion.png'))
  p.click('#project');p.click('#draft')
  poll("!!localStorage.getItem('mango-motion374-v1')")
  p.click('#add');p.click('#project');p.click('#load')
  poll("document.querySelectorAll('#timeline button').length===2")
  p.click('[data-tab=sound]');p.click('#speak')
  poll("calls.length===2 && !document.querySelector('#wait').open")
  print('voice calls',p.evaluate('calls'),p.inner_text('#audioInfo'))
  p.click('#project');p.click('#save')
  poll("saved.length===1")
  assert p.evaluate("saved[0].b.length===saved[0].n && saved[0].name.endsWith('.json')")
  p.click('#export')
  p.locator('#options button').filter(has_text='PNG').first.click()
  poll("saved.length===2")
  assert p.evaluate("saved[1].b.length===saved[1].n && saved[1].name.endsWith('.png') && saved[1].b.slice(1,4)==='PNG'")
  p.click('#back')
  poll('window.didClose===true')
  assert not network and not errors,(network,errors)
  print('PASS script handoff, width 320/390/470, TTS simulation, draft, JSON + PNG export, back, no external requests')
 except Exception:
  print('errors',errors,network,p.locator('body').inner_text()[-500:],p.evaluate('calls'));raise
 finally:browser.close()
