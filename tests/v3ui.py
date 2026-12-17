"""Only use on a disposable test service at port 3051."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os,json
root='http://127.0.0.1:3051/agent/'
with sync_playwright() as pw:
 b=pw.chromium.launch(headless=True,executable_path=os.getenv('CHROME_PATH','/usr/bin/chromium'))
 p=b.new_page(viewport=dict(width=1380,height=925));p.set_default_timeout(16000)
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.on('console',lambda m:print(m.text[:180]) if m.type=='error' else None)
 def click(s):p.locator(s).first.click()
 def op(k):click('[data-op="'+k+'"]')
 def see(s):p.wait_for_selector(s)
 def nav(k,s):
  if p.viewport_size['width']<876:click('#menu')
  click('#nav [data-id="'+k+'"]');see(s)
 def shot(n):
  p.wait_for_timeout(240);p.screenshot(path='work/'+n+'.png',full_page=True)
  assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),n
  assert not errors,errors
 try:
  p.goto(root);see('#compose');shot('desktop')
  p.set_viewport_size(dict(width=390,height=844));shot('phone')
  nav('agent','#task3');op('example');shot('agent-phone')
  click('#send');see('[data-op=snap]');op('snap');see('#trace3 img');shot('steps-mobile')
  p.locator('[data-op=html]').last.click();see('#trace3 .pre')
  assert 'GLB' in p.inner_text('#trace3')
  click('details:has([data-op=json3]) summary')
  with p.expect_download() as f:op('json3')
  assert json.loads(f.value.path().read_bytes())[0]['title']=='Мастерская Mango'
  print('agent, schema, screenshot, HTML passed')
  nav('dataset','[data-op=newset]')
  if not p.locator('#newset3').is_visible():op('newset')
  op('datasetdemo');shot('set-mobile');click('#newset3 button.primary')
  see('.tablewrap');assert p.locator('tbody tr').count()==3
  nav('dataset','[data-op=rows]');op('rows');see('tbody tr')
  p.fill('.search3 input','Steel');click('.search3 button:not([data-op])')
  see('tbody tr:only-child');assert p.locator('tbody tr').count()==1
  with p.expect_download() as f:op('csv')
  assert 'Mango IDE' in f.value.path().read_text()
  shot('dataset-mobile')
  print('dataset, rows, filter and CSV passed')
  p.set_viewport_size(dict(width=1380,height=925));shot('dataset')
  nav('deep','#task3');op('example');click('#send');see('[data-op=continue]');shot('research3')
  op('continue');see('#task3');assert p.input_value('[name=prior]')
  nav('monitor','#compose');p.fill('#urls','https://demo.mango.example/');click('#send');see('.compare')
  nav('monitor','[data-op=editmonitor]');op('editmonitor');see('#editMonitor3')
  p.fill('#editMonitor3 [name=name]','Обзор материалов');click('#editMonitor3 button')
  see('#watch h3');p.wait_for_timeout(350);assert 'Обзор материалов' in p.inner_text('#watch')
  p.once('dialog',lambda d:d.accept());click('[data-a=delMonitor]')
  print('research, follow-up and monitor editing passed')
  nav('history','#filter');op('batch');p.fill('#batch3 textarea','https://demo.mango.example/\nhttps://demo.mango.example/')
  click('#batch3 button');see('[data-op=stopgroup]');assert not errors,errors
  print('batch submission passed')
 except Exception:
  print('errors',errors,p.inner_text('#toast')[:260] if p.locator('#toast').count() else '')
  p.screenshot(path='work/ui3error.png');raise
 b.close()
