"""Offline UI test. Synthetic documents and no system changes."""
from daily94_ui import ROOT,server,base,sync_playwright,expect
import hashlib,json,os,sys,tempfile,threading,zipfile
from pathlib import Path
from unittest.mock import patch
from reportlab.pdfgen import canvas
from PIL import Image
from desk20.launch import server as portable
from desk20.browser import TOOLS, SYSTEM
import subprocess
out=ROOT/'work/desk20'
out.mkdir(parents=True,exist_ok=True)
errors=[]


def fixtures(folder):
    d=folder/'Demo';d.mkdir()
    (d/'Графика').mkdir()
    (d/'идеи.txt').write_text('Локальная контрольная строка PacificOcean')
    (d/'таблица.csv').write_text('month;total\nDec;10')
    c=canvas.Canvas(str(d/'check.pdf'));c.drawString(50,700,'PacificOcean PDF example');c.save()
    with zipfile.ZipFile(d/'doc.docx','w',zipfile.ZIP_DEFLATED) as z:
        z.writestr('word/document.xml','<document><p>PacificOcean WORD sample</p></document>')
    Image.new('RGB',(363,198),(12,130,170)).save(d/'Графика'/'Blue.png')
    subprocess.run(['ffmpeg','-loglevel','error','-f','lavfi','-i','sine=frequency=270:duration=1','-y',str(d/'tone.wav')],check=True)
    return d


def make(b):
    p=b.new_page(viewport={'width':1376,'height':900},accept_downloads=True)
    p.set_default_timeout(7000)
    p.on('pageerror',lambda err:(print('ERROR',err,flush=True),errors.append(str(err))))
    p.on('dialog',lambda d:d.accept())
    p.on('console',lambda msg:print('console',msg.text[:200],flush=True) if msg.type=='error' else None)
    return p


def exercise(p,d,full):
    desk=p.locator('#desktop20')
    def one(selector):return desk.locator(selector)
    def app(key):one('nav [data-go="'+key+'"]').click() if key in ['files','notes','search','windows','tasks'] else (one('#brand').click(),one('#results [data-go="'+key+'"]').click())
    app('files')
    one('#folder').set_input_files(d)
    expect(one('#rows')).to_contain_text('идеи.txt')
    one('#newtab').click()
    one('#rows [data-dir]').first.click()
    expect(one('#rows')).to_contain_text('Blue.png')
    one('#tab0').click()
    one('#filter').fill('идеи')
    one('#rows input[type=checkbox]').first.check()
    with p.expect_download() as download:
        one('#archive').click()
    with zipfile.ZipFile(download.value.path()) as z:
        assert z.namelist()==['идеи.txt']
        assert 'PacificOcean' in z.read('идеи.txt').decode()
    one('#rows [data-file]').first.click()
    expect(one('#reader')).to_contain_text('контрольная')
    one('#toNote').click()
    expect(one('#text')).to_have_value('Локальная контрольная строка PacificOcean')
    one('#text').fill('Заметка Mango · 20')
    with p.expect_download() as download:one('#saveNote').click()
    assert download.value.path().read_text()=='Заметка Mango · 20'
    app('search')
    one('#query').fill('PacificOcean');one('#inside').check();one('#find').click()
    expect(one('#count')).to_have_text('Найдено · 3',timeout=18000)
    for s in ['идеи.txt','check.pdf','doc.docx']:expect(one('#hits')).to_contain_text(s)
    print('PASS text + Office + PDF + tabs + ZIP + TXT',full,flush=True)
    if not full:return
    p.screenshot(path=out/'Search.png',full_page=True)
    app('disk')
    expect(one('.map button').first).to_be_visible()
    with p.expect_download() as csv:one('#csv').click()
    assert 'идеи.txt' in csv.value.path().read_text()
    p.screenshot(path=out/'Disk.png',full_page=True)
    app('calc')
    one('#calcInput').fill('√(81)+2^3*3-20%')
    one('#calcInput').press('Enter')
    expect(one('#result')).to_have_text('32.8')
    app('photos')
    expect(one('#reader img')).to_be_visible()
    assert one('#reader img').evaluate('el=>el.naturalWidth')==363
    app('music')
    one('#reader audio').evaluate('async el=>{await el.play();el.pause()}')
    app('settings');one('#theme-ruby').click()
    expect(one('#canvas')).to_have_attribute('data-theme','ruby')
    with p.expect_download() as backup:one('#backup').click()
    app('notes')
    one('#text').fill('REPLACED');app('settings')
    one('#backupFile').set_input_files(backup.value.path())
    expect(one('#message')).to_contain_text('восстановлены')
    app('notes');one('#note1').click();expect(one('#text')).to_have_value('Заметка Mango · 20')
    app('settings');one('#theme-lake').click()
    app('tasks');expect(one('#graph')).to_be_visible()
    one('#clearFiles').click()
    app('windows')
    for i in range(5):one('#group'+str(i)).click()
    expect(one('#body')).to_contain_text('Конфиденциальность')
    one('#brand').click();one('#quick').fill('2+3*4');one('#quick').press('Enter')
    expect(one('#result')).to_have_text('14')
    p.keyboard.press('Escape');expect(one('#home')).to_be_visible()
    p.set_viewport_size({'width':360,'height':790})
    p.screenshot(path=out/'Mobile.png',full_page=True)
    for tab in ['windows','tasks','settings','files','calc','notes','photos','music','disk','search','calendar']:
        if tab=='calendar':one('#brand').click();one('nav [data-go="start"]').click();one('#body [data-go="calendar"]').click()
        else:app(tab)
        for el in [one('#canvas'),one('#main'),one('#body')]:
            assert el.evaluate('el=>el.scrollWidth<=el.clientWidth+1'),(tab,el.evaluate('el=>[el.id,el.scrollWidth,el.clientWidth]'))
    print('PASS CSV + calculator + preview + WAV + backup + mobile',flush=True)


def run(b):
    with tempfile.TemporaryDirectory() as folder,portable(0) as app:
        d=fixtures(Path(folder))
        threading.Thread(target=app.serve_forever,daemon=True).start()
        try:
            url='http://'+app.authority+'/'
            p=make(b);network=[]
            p.on('request',lambda req:network.append((req.url,req.post_data)))
            p.goto(url)
            expect(p.locator('#desktop20 #status')).to_have_text('Локально')
            p.wait_for_timeout(2300)
            p.screenshot(path=out/'Desktop.png',full_page=True)
            exercise(p,d,True)
            p.reload();p.click('#desktop20 #results [data-go="notes"]')
            expect(p.locator('#desktop20 #note1')).to_be_visible()
            p.goto(url+'devices');expect(p.locator('#device19 #try')).to_be_visible()
            p.goto(url+'live');expect(p.locator('#live18 #program')).to_be_visible()
            assert all(u.startswith((url,'blob:','data:')) for u,_ in network),network
            assert all('PacificOcean' not in str(post) for _,post in network)
            print('PASS loopback only + persistent notes + Devices + Live',flush=True)
            p.close()
            p=make(b);launches=[]
            def fake(route):
                body=route.request.post_data_json
                if body['op']=='state':
                    return route.fulfill(json=dict(local=True,windows=True,tools=list(TOOLS)+list(SYSTEM),cpu=30,ram=8192,free=23000,total=50000))
                launches.append(body)
                route.fulfill(json={'started':True})
            p.route(url+'desktop-action',fake)
            p.goto(url);expect(p.locator('#desktop20 #status')).to_contain_text('Windows')
            p.click('#desktop20 #results [data-go="windows"]')
            for i in range(5):
                p.click('#desktop20 #group'+str(i))
                if i==0:p.screenshot(path=out/'Windows-simulation.png',full_page=True)
                for button in p.locator('#desktop20 [data-start]').all():button.click()
            p.wait_for_timeout(250)
            assert {r['key'] for r in launches}==set(TOOLS)|set(SYSTEM)
            assert all(set(r)=={'key','confirm','op'} and r['confirm'] and r['op']=='launch' for r in launches)
            p.close()
            print('PASS simulated Windows command routing',len(launches),flush=True)
        finally:app.shutdown()
        if '--lite' in sys.argv:return
        p=make(b)
        p.route('http://127.0.0.1:37820/blank',lambda r:r.fulfill(content_type='text/html',body='<!doctype html>'))
        p.goto('http://127.0.0.1:37820/blank')
        network=[]
        p.on('request',lambda r: network.append(r.url) if r.url.startswith(('http:','https:')) else None)
        # Managed Chromium blocks file://. Feed unchanged HTML bytes in an empty
        # offline document with local storage, no server resources or injected APIs.
        p.context.set_offline(True)
        p.set_content((out/'Mango-Desktop.html').read_text(encoding='utf8'))
        expect(p.locator('#desktop20 #status')).to_have_text('Без сети')
        exercise(p,d,False)
        assert not network
        p.close()
        print('PASS standalone HTML without network',flush=True)
        with patch.dict(os.environ,{'MANGO_LOCAL_DESKTOP':'0'}), server(folder):
            p=make(b);p.goto(base+'#desktop')
            expect(p.locator('#desktop20 #status')).to_have_text('Веб-режим')
            p.screenshot(path=out/'Agent.png',full_page=True)
            with p.expect_download() as z:p.locator('#desktop20 a[download]').first.click()
            assert hashlib.sha256(z.value.path().read_bytes()).digest()==hashlib.sha256((ROOT/'public/Mango-Desktop.zip').read_bytes()).digest()
            exercise(p,d,False)
            p.click('#nav [data-id="devices"]');expect(p.locator('#device19 #try')).to_be_visible()
            p.click('#nav [data-id="desktop"]');expect(p.locator('#desktop20 #home')).to_be_visible()
            p.close();print('PASS Agent integration + navigation + portable download',flush=True)
        with patch.dict(os.environ,{'MANGO_LOCAL_DESKTOP':'1','MANGO_CLOUD_BACKUP':'0'}),server(folder):
            p=make(b);p.goto(base+'#desktop')
            expect(p.locator('#desktop20 #status')).to_have_text('Локально')
            p.close();print('PASS local Agent opt-in',flush=True)


if __name__=='__main__':
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path='/usr/bin/chromium')
        run(b)
        b.close()
    assert not errors, errors
    print('PASS')
