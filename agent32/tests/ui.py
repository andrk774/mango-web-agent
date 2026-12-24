import sys,os,pathlib,json
from playwright.sync_api import sync_playwright
root=os.environ.get('WEB_URL','http://127.0.0.1:3051/agent/')
out=pathlib.Path('work');out.mkdir(exist_ok=True)
with sync_playwright() as pw:
 b=pw.chromium.launch(headless=True,executable_path='/usr/bin/chromium')
 p=b.new_page(viewport={'width':1430,'height':938},accept_downloads=True)
 p.set_default_timeout(17000)
 errors=[]
 p.on('pageerror',lambda exc:errors.append(str(exc)))
 p.on('console',lambda m:print(m.type,m.text[:120]) if m.type=='error' else None)
 def snap(n):
    p.wait_for_timeout(350)
    p.screenshot(path=out/(n+'.png'),full_page=True)
    assert p.evaluate("document.documentElement.scrollWidth<=innerWidth"),n
    assert not errors,errors
 def click(selector):p.locator(selector).first.click()
 def nav(k):
    if p.viewport_size['width']<876:click('#menu')
    click('#nav [data-id="'+k+'"]');p.locator('#location').wait_for()
 p.goto(root);p.locator('#compose').wait_for();snap('desktop')
 p.set_viewport_size({'width':390,'height':844});snap('phone')
 for k in ['fetch','browser','monitor','table','research','profiles','history','search']:
    nav(k);p.wait_for_timeout(230);snap('phone-'+k)
 print('home and 8 mobile views passed')
 if 'preview' not in sys.argv:
    click('[data-a="sample"][data-id="0"]')
    p.locator('#screen').wait_for();snap('live-mobile')
    p.set_viewport_size({'width':1360,'height':940});snap('live')
    click('.br-extra summary')
    p.fill('#instruction','Введи «Mango»')
    click('[data-a="suggest"]');click('[data-a="apply"]')
    p.wait_for_timeout(800)
    p.once('dialog',lambda d:d.accept())
    click('[data-br="close"][data-id="finish"]')
    p.locator('#screen').wait_for(state='detached')
    nav('table');p.fill('#urls','https://demo.mango.example/')
    p.fill('[name="row"]','li');p.fill('[name="columns"]','Модель = li')
    click('#send');p.locator('.tablewrap').wait_for()
    assert p.locator('tbody tr').count()==3
    for k in ['csv','json','md']:
        with p.expect_download() as dl:click('[data-a="'+k+'"]')
        data=dl.value.path().read_bytes();assert len(data)>20
        if k=='json':assert len(json.loads(data)['rows'])==3
        if k=='csv':assert b'Steel Warden' in data
    snap('table')
    nav('profiles');p.fill('[name=name]','Тест');click('#profile button.primary');p.locator('[data-a="delProfile"]').wait_for()
    p.once('dialog',lambda d:d.accept());click('[data-a="delProfile"]')
    nav('search');p.fill('#q','Blender');p.select_option('[name=channel]','wiki');click('#send')
    p.locator('.result h3').first.wait_for();snap('search')
    nav('history');p.locator('#filter').fill('Blender');snap('history')
    assert not errors,errors
    print('UI passed live Chromium, commands, close, table, JSON/CSV/MD, profiles, search, history')
 b.close()

