"""Requires the isolated staging instance with Forma on localhost:3051. Never use a personal DB."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os
root='http://127.0.0.1:3051/agent/'
def waitjs(expression,timeout=14000):
 for _ in range(timeout//100):
  if p.evaluate(expression):return
  p.wait_for_timeout(100)
 raise AssertionError(expression)
with sync_playwright() as pw:
 b=pw.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--enable-unsafe-swiftshader'])
 p=b.new_page(viewport=dict(width=1280,height=900),accept_downloads=True)
 p.set_default_timeout(18000)
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.on('console',lambda msg:print(msg.text[:160]) if msg.type=='error' else None)
 def click(css):p.locator(css).first.click()
 def x(name):click('[data-x="'+name+'"]')
 def nav(name,sel):
  if p.viewport_size['width']<876:click('#menu')
  click('#nav [data-id="'+name+'"]');p.wait_for_selector(sel);p.wait_for_timeout(200)
 def shot(label):
  p.wait_for_timeout(250)
  p.screenshot(path='work/'+label+'.png',full_page=True)
  assert p.evaluate("document.documentElement.scrollWidth<=innerWidth"),label
  assert not errors,errors
 def upload(sel,path):
  with p.expect_response('**/api/files') as resp:p.locator(sel).first.set_input_files(path)
  assert resp.value.ok,resp.value.text()[:200]
  p.wait_for_timeout(400)
  return resp.value.json()['id']
 p.goto(root);p.wait_for_selector('#compose')
 for w in (390,1280):
  p.set_viewport_size({'width':w,'height':900})
  for name,sel in [('flow','#stepList'),('library','#docsSearch'),('settings','#prefs'),('studio','#queue')]:
   nav(name,sel);shot(name+str(w))
 print('responsive views OK')
 with p.expect_download() as src:x('studioZip')
 assert src.value.path().read_bytes()[:2]==b'PK'
 studioimg=upload('[data-upload="F01"]','public/icon-192.png')
 p.wait_for_selector('[data-x=file]');click('[data-x=file][data-key="'+studioimg+'"]')
 p.wait_for_selector('#photoView img:first-child');x('tile');assert p.locator('#photoView.tile img:visible').count()==9
 with p.expect_popup() as new:click('[href^="/forma/#mango=photo"]')
 other=new.value
 other.wait_for_selector('#photoShow',timeout=30000);assert other.locator('#photoShow').evaluate('el=>el.naturalWidth')>0
 print('Forma photo',other.evaluate("document.querySelector('#photoShow').naturalWidth"))
 other.close()
 text=upload('[data-upload=""]',{'name':'demo.txt','mimeType':'text/plain','buffer':b'Mango design unique specimen'})
 p.fill('[name="query"]','unique specimen');click('#docsSearch button');p.wait_for_selector('#matches .panel')
 x('file');p.wait_for_selector('#documentText');assert 'Mango design' in p.inner_text('#documentText')
 print('prompt, upload and search OK')
 nav('flow','#stepList');p.fill('#propose input','Собери таблицу по https://example.org/')
 with p.expect_response('**/propose') as draft:click('#propose button')
 assert draft.value.ok
 p.wait_for_selector('#stepList .fields')
 x('demoFlow');click('[value="save"]');p.wait_for_selector('[data-x=runFlow]');x('runFlow')
 p.wait_for_selector('table');shot('flowresult')
 for i in ['pdf','xlsx','docx']:
  with p.expect_download() as file:click('[data-x=report][data-key="'+i+'"]')
  assert len(file.value.path().read_bytes())>200
 print('flows and exports OK')
 nav('browser','#urls');p.fill('#urls','https://demo.mango.example/');click('#send')
 p.wait_for_selector('#screen')
 waitjs("Number(document.querySelector('#feed4')?.dataset.frames)>2")
 assert 'В эфире' in p.inner_text('#feed4')
 click('.br-extra summary');p.fill('#instruction','Нажми «Показать форматы»');click('[data-a=suggest]');
 p.wait_for_selector('[data-a=apply]')
 with p.expect_response(lambda r:r.url.endswith('/act') and r.request.post_data_json['op']=='click') as hit:click('[data-a=apply]')
 assert hit.value.ok,hit.value.text()[:150]
 assert len(hit.value.json()["result"]["recording"])==1;p.wait_for_timeout(250);click('.br-extra summary');p.once('dialog',lambda d:d.accept('UI record'))
 with p.expect_response('**/record') as rec:x('record')
 assert rec.value.ok
 x('capture');p.wait_for_timeout(500)
 click('.assistant summary');p.fill('#askText','GLB');x('verify');p.locator('#aiOutput').filter(has_text='GLB').wait_for()
 p.once('dialog',lambda d:d.accept());click('[data-id="finish"]');p.wait_for_selector('#screen',state='detached')
 nav('library','#files');click('main > details summary');x('compare');p.wait_for_selector('#pair img:nth-child(1)');p.wait_for_timeout(300);assert p.locator('#pair img').count()==2
 print('frames, recording, quote, compare OK')
 nav('settings','#prefs');p.select_option('[name=theme]','dark');click('#prefs .primary')
 p.wait_for_selector('body.dark');shot('dark')
 with p.expect_download() as file:x('backup')
 assert file.value.path().read_bytes()[:2]==b'PK'
 p.select_option('[name=theme]','light');click('#prefs .primary');p.wait_for_selector('body:not(.dark)')
 assert not errors,errors
 assert p.evaluate('navigator.serviceWorker.ready.then(r=>!!r.active)')
 p.select_option('[name=lang]','en');click('#prefs .primary');p.wait_for_selector('html[lang=en] #prefs')
 assert 'Settings' in p.inner_text('#nav')
 nav('search','#compose');shot('english');nav('settings','#prefs')
 p.select_option('[name=lang]','ru');click('#prefs .primary');p.wait_for_selector('html[lang=ru] #prefs')
 print('settings, languages, backup and SW OK')
 b.close()
