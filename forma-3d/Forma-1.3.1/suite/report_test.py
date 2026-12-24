from playwright.sync_api import sync_playwright,expect
from pathlib import Path
import json,os
out=Path(os.environ.get('FORMA_OUT','out'))
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium',headless=True)
 ctx=b.new_context(viewport={'width':360,'height':760},offline=True)
 p=ctx.new_page();errs=[];req=[]
 p.on('pageerror',lambda e:errs.append(str(e)))
 p.on('request',lambda r:req.append(r.url))
 p.set_content((out/'Report-60.html').read_text())
 def count(n):
  expect(p.locator('article:visible')).to_have_count(n)
  assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')
 count(60);p.locator('[data-filter=changed]').click();count(7)
 p.locator('[data-filter=open]').click();count(5)
 p.locator('#search').fill('C19');count(1)
 p.locator('summary').first.click()
 p.locator('#reports').set_input_files(list(out.glob('*-test.json')))
 expect(p.locator('#verdict')).to_contain_text('firefox-test.json')
 assert p.locator('#verdict').inner_text().count('5 из 5')==4
 count(1)
 v=json.loads((out/'webkit-test.json').read_text());v['checks'][1]['pass']=False
 p.locator('#reports').set_input_files([dict(name='bad.json',mimeType='application/json',buffer=b'{}'),dict(name='test.json',mimeType='application/json',buffer=json.dumps(v).encode())])
 expect(p.locator('#verdict')).to_contain_text('файл не распознан')
 expect(p.locator('#verdict')).to_contain_text('Проверить — Soft Quadrotor')
 assert not req and not errs,(req,errs)
 print('PASS 60/7/5, search, mobile 360px, 4 valid reports, failed test, invalid input, no requests or errors')
 b.close()
