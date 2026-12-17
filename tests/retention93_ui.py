"""Isolated history and immediate upload regression checks."""
from pathlib import Path
import os, socket, subprocess, sys, tempfile, time
from playwright.sync_api import sync_playwright, expect
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import app

with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
    app.DB=Path(tmp)/'mango.sqlite'
    app.init_db()
    for i in range(125):
        app.save('job',dict(id=str(i),title='Отчёт ёж' if not i else f'Документ {i}',mode='fetch',
                 config={},state='done',created=app.now()), {'answer':'Контрольная запись'})
    app.db.close()
    port=3058
    with socket.socket() as s:
        assert s.connect_ex(('127.0.0.1',port))!=0
    url=f'http://127.0.0.1:{port}/agent/'
    proc=subprocess.Popen([sys.executable,'run.py'],env={**os.environ,'MANGO_DB':str(app.DB),
                           'MANGO_PORT':str(port),'MANGO_WORKERS':'[]'})
    try:
        for _ in range(120):
            assert proc.poll() is None
            with socket.socket() as s:
                if not s.connect_ex(('127.0.0.1',port)):break
            time.sleep(.2)
        browser=pw.chromium.launch(executable_path='/usr/bin/chromium',headless=True)
        p=browser.new_page(viewport={'width':360,'height':800})
        p.set_default_timeout(6000)
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.goto(url+'#history')
        expect(p.locator('#past .job')).to_have_count(50)
        p.click('#history-next')
        expect(p.locator('#history-count')).to_contain_text('51–100')
        p.click('#history-next')
        expect(p.locator('#past .job')).to_have_count(25)
        p.fill('#filter','ЁЖ')
        expect(p.locator('#past .job')).to_have_count(1)
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
        p.click('#past .jobmain')
        expect(p.locator('#main')).to_contain_text('Контрольная запись')
        p.goto('about:blank')
        p.goto(url+'#plugins/drive')
        p.wait_for_selector('#p6upload')
        p.set_input_files('#p6upload',dict(name='quick.png',mimeType='image/png',buffer=Path('public/icon-192.png').read_bytes()))
        expect(p.locator('#p6files')).to_contain_text('quick.png')
        assert not errors,errors
        browser.close()
    finally:
        proc.terminate()
        proc.wait(20)
