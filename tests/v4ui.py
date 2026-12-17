"""Run on the disposable preview on port 3051 only."""
from playwright.sync_api import sync_playwright
import os,json
root='http://127.0.0.1:3051/agent/'
def waitjs(expression,timeout=14000):
 for _ in range(timeout//100):
  if p.evaluate(expression):return
  p.wait_for_timeout(100)
 raise AssertionError(expression)
with sync_playwright() as pw:
 b=pw.chromium.launch(headless=True,executable_path=os.getenv('CHROME_PATH','/usr/bin/chromium'))
 p=b.new_page(viewport=dict(width=1380,height=925));p.set_default_timeout(16000)
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 def click(s):p.locator(s).first.click()
 def act(k):click('[data-four="'+k+'"]')
 def see(s):p.wait_for_selector(s)
 def shot(n):
  p.wait_for_timeout(220);p.screenshot(path='work/'+n+'.png',full_page=True)
  assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),n
  assert not errors,errors
 try:
  p.goto(root+'#integrations');see('#cards4 button')
  assert p.locator('.service4').count()==25
  shot('integrations')
  act('infra');see('#cmd4');assert 'personal gemini' in p.inner_text('#cmd4')
  p.fill('#owner4','bad name');assert not p.inner_text('#cmd4')
  shot('nodes');act('close')
  for i in ('ai','flow','mango','data','all'):
   click('[data-group='+i+']')
  for id in p.locator('.service4').evaluate_all('(buttons)=>buttons.map(x=>x.dataset.svc)'):
   if id in ['video','vidiq']:continue
   click('[data-svc='+id+']');see('#dialog4[open]')
   if id in ['langchain','adk','claude','n8n','dify','ide','code']:
    with p.expect_download() as f:act('recipe')
    raw=f.value.path().read_text()
    if id in ['adk','langchain']:compile(raw,id,'exec')
    else:assert json.loads(raw)
   act('close')
  print('25 cards including two video entry points, recipes ok')
  act('use')
  waitjs("document.querySelector('#modelResult4').innerText.includes('Выбрано')")
  act('test')
  waitjs("document.querySelector('#modelResult4').innerText.includes('ответ за')",timeout=120000)
  print('Qwen response ok')
  p.set_viewport_size(dict(width=390,height=844));shot('connect-phone')
  p.fill('#filter4','Google');assert p.locator('.service4').count()==3
  click('[data-svc=sheets]');shot('sheets-mobile');act('close')
  click('.quick4 [data-id=auto]');see('#auto4');act('sample');shot('auto-mobile')
  click('#auto4 button.primary');see('#summary4')
  assert '.xlsx' in p.inner_text('#summary4')
  nodes=p.request.get(root+'api/state',headers={'X-Mango':'1'}).json()['nodes']
  assert nodes and any(node['name'] in p.inner_text('#summary4') for node in nodes)
  shot('auto-result')
  act('share');see('[data-svc=drive]');click('[data-svc=drive]')
  with p.expect_download() as f:act('file')
  assert f.value.path().read_bytes().startswith(b'%PDF')
  print('auto + local report ok')
  p.goto('about:blank');p.goto(root+'#browser');see('#urls');p.fill('#urls','https://demo.mango.example/')
  click('#send');see('#feed4');waitjs("Number(document.querySelector('#feed4').dataset.frames)>2")
  assert 'В эфире' in p.inner_text('#feed4')
  click('#liveFeed');n=p.get_attribute('#feed4','data-frames');p.wait_for_timeout(700)
  assert p.get_attribute('#feed4','data-frames')==n
  click('#liveFeed');waitjs("Number(document.querySelector('#feed4').dataset.frames)>"+n)
  print('stream + pause ok')
  assert not errors,errors
  p.evaluate("()=>action({op:'finish'})")
 finally:
  print('JS errors',errors)
  p.screenshot(path='work/v4-last.png')
  b.close()

