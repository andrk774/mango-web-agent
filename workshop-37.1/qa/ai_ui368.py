"""Offline integration via Chromium. Pass the local Python interpreter and a real Qwen GGUF."""
import os, sys, subprocess, shutil, tempfile, hashlib, secrets
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
root=Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as folder:
    home=Path(folder)
    shutil.copytree(root/'demo',home/'project')
    m=Path(sys.argv[2]).resolve()
    args=[sys.argv[1],'-I','-B',str(root/'app/server.py'),'--workspace','--no-browser','--device-only','--project',str(home/'project'),'--model',str(m)]
    with m.open('rb') as file:sha=hashlib.file_digest(file,'sha256').hexdigest()
    proc=subprocess.Popen(args,env=dict(os.environ,MANGO36_HOME=str(home/'accounts')),stdout=subprocess.PIPE)
    try:
        url=proc.stdout.readline().decode().strip()
        assert url.startswith('http://127.0.0.1:')
        origin=url.split('/lab367')[0]
        with sync_playwright() as pw:
            browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox','--disable-dev-shm-usage'])
            p=browser.new_page(viewport={'width':1280,'height':940},service_workers='block')
            errors=[];external=[]
            p.on('pageerror',lambda e:errors.append(str(e)))
            def route(r):
                if r.request.url.startswith((origin+'/','blob:','data:')):return r.continue_()
                external.append(r.request.url);return r.abort()
            p.route('**/*',route);p.set_default_timeout(12000);p.goto(url)
            expect(p.locator('#engine')).to_have_text('llama.cpp · CPU',timeout=14000)
            expect(p.locator('#decision')).to_contain_text(m.name)
            for width in (320,390,768,1280):
                p.set_viewport_size({'width':width,'height':965})
                assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
            if os.getenv('CAPTURE'):p.screenshot(path=os.getenv('CAPTURE'),full_page=True)
            print('Widths & engine OK',flush=True)
            p.click('#qwenExample summary')
            expect(p.locator('#qwenPlan')).to_contain_text('ОЗУ')
            print(p.locator('#qwenPlan').inner_text(),flush=True)
            p.click('#catalog summary')
            p.fill('#filter','nomatch')
            expect(p.locator('#entries')).to_contain_text('Совпадений нет')
            p.fill('#filter','')
            if p.locator('.modelCard input').get_attribute('readonly') is None:p.fill('.modelCard input',sha)
            p.click('.modelCard button:last-child')
            expect(p.locator('#hashStatus')).to_contain_text('совпадение',timeout=25000)
            expect(p.locator('.modelCard code')).to_contain_text(sha)
            print('Digest OK',flush=True)
            p.select_option('#budget','1024')
            expect(p.locator('#decision')).to_contain_text('Нет подходящей')
            p.select_option('#budget','0')
            expect(p.locator('#decision')).to_contain_text(m.name)
            p.select_option('#model','-2');p.check('#compare')
            p.click('[data-key=doc]')
            p.fill('#question','Извлеки срок поставки.')
            p.fill('#body','Срок поставки груза — 18 июня.')
            p.click('#submit')
            expect(p.locator('#answers article')).to_have_count(2)
            expect(p.locator('#answers pre')).to_have_count(2,timeout=100000)
            assert all('18' in text for text in p.locator('#answers pre').all_inner_texts())
            for width in (320,390,768,1280):
                p.set_viewport_size({'width':width,'height':965})
                assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
            with p.expect_download() as download:p.click('#exportCompare')
            assert '18 июня' in download.value.path().read_text()
            p.click('#closeCompare')
            p.uncheck('#compare');p.click('[data-key=chat]');p.fill('#body','')
            p.fill('#question','Сосчитай до ста.')
            p.click('#submit');p.locator('#jobs button:text("Отменить")').first.click()
            expect(p.locator('#jobs')).to_contain_text('Отменено')
            p.wait_for_timeout(800)
            assert not external and not errors,(external,errors)
            print('Comparison, export, cancellation, layout, no external calls OK',flush=True)
            browser.close()
    finally:
        proc.terminate();proc.wait(timeout=8)

