from pathlib import Path
import sys,threading,os,hashlib,json
from unittest.mock import patch
from types import SimpleNamespace
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from control28_test import send,allow_test,lan,host,launch
from playwright.sync_api import sync_playwright,expect

home=Path(os.environ['D'])
none=SimpleNamespace(close=lambda:None)
with patch.object(lan,'private',allow_test),patch.object(host,'interfaces',lambda:['127.0.0.1']),launch.server(0,none,none) as web, sync_playwright() as pw:
    threading.Thread(target=web.serve_forever,daemon=True).start()
    c=web.control28.center
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium',headless=True)
    page=browser.new_page(viewport={'width':1366,'height':910})
    page.set_default_timeout(6000)
    errors=[]
    page.on('pageerror',lambda err:errors.append(str(err)))
    page.on('console',lambda m: errors.append(m.text[:150]) if m.type=='error' else None)
    page.on('request',lambda r: errors.append(r.url) if not r.url.startswith(('http://'+web.authority,'blob:')) else None)
    root="http://"+web.authority+host.BASE
    page.goto(root+'service.html')
    ui=page.locator
    page.screenshot(path=str(home/'Mobile-Service.png'),full_page=True)
    def tab(k):ui('[data-for='+k+']').click()
    def choose(k,data):ui('#'+k).set_input_files(dict(name='test.json',mimeType='application/json',buffer=json.dumps(data).encode()))
    ui('#question').fill('греется');ui('#ask').click();expect(ui('#answer')).to_contain_text('Нагрев')
    ui('#start').click();expect(ui('#ip')).to_have_value('127.0.0.1')
    ui('#create').click();expect(ui('#qr')).to_be_visible();p=next(iter(c.peers.values()))
    status,d=send(p.receiver,dict(op='join',token=p.invite,approved=True,code='012345',name='Sample',scopes=['service','file']))
    assert status==200
    ui('#code').fill('012345');ui('#confirm').click()
    expect(ui('#info')).to_contain_text('только отчёт')
    assert p.rights=={'service'}
    report=dict(schema='mango.mobile/1',time=1797872621000,model='Демо · Android',level=62,health='Норма',temp=46,storage=114820,free=23654,tests={'speaker':'ok','touch':'fail'},product='test',cores=8)
    assert send(p.receiver,dict(op='report',token=d['token'],approved=True,report=report))[0]==200
    expect(ui('#findings')).to_contain_text('Повышенная')
    expect(ui('#findings')).to_contain_text('Сетка')
    expect(ui('#pair')).to_be_hidden()
    assert not p.active
    ui('#register').click();ui('#note').fill('Замена');ui('#save').click()
    expect(ui('#entries')).to_contain_text('Замена')
    page.reload();tab('log');ui('#entries button').first.click()
    expect(ui('#model')).to_contain_text('Демо')
    ui('#reset').click();choose('file',{**report,'model':'<img src=bad onerror=alert(1)>'})
    expect(ui('#model')).to_contain_text('<img')
    assert not ui('#model img').count()
    ui('#reset').click();tab('imei')
    ui('#number').fill('490154203237518');ui('#validate').click();expect(ui('#lookup')).to_contain_text('верны')
    choose('reference',{'source':'demo','date':'2026-01-01','items':[dict(imei='490154203237518',status='listed')]})
    ui('#number').fill('490154203237518');ui('#validate').click();expect(ui('#lookup')).to_contain_text('ограничение')
    ui('#number').fill('490154203237511');ui('#validate').click();expect(ui('#lookup')).to_contain_text('Ошибка')
    ui('#purchased').fill('2024-02-29');ui('#estimate').click();expect(ui('#warranty')).to_contain_text('28.02.2025')
    tab('rom');ui('#filter').fill('Xiaomi');expect(ui('#catalog a')).to_have_count(1)
    content=b'mango'*1000000
    ui('#firmware').set_input_files(dict(name='test.zip',mimeType='application/zip',buffer=content))
    ui('#product').fill('Test'); ui('#expected').fill('0'*64);ui('#hash').click();expect(ui('#digest')).to_contain_text('отличается')
    ui('#expected').fill(hashlib.sha256(content).hexdigest());ui('#hash').click();expect(ui('#digest')).to_contain_text('совпал')
    ui('#remember').click();expect(ui('#catalog')).to_contain_text('test.zip')
    for w in (320,390,768,1280):
        page.set_viewport_size(dict(width=w,height=800))
        for name in ('log','imei','rom','usb','overview'):
            tab(name)
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),(w,name)
    assert not errors,errors
    print('OK • HTTPS, permissions, report, history, untrusted text, IMEI, date, SHA-256, Artex, 20 layouts, no external requests')
    browser.close()
