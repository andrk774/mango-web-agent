"""Web and portable UI. Runs without access to devices or external accounts."""
from daily94_ui import ROOT, server, base, sync_playwright, expect
import json, os, tempfile, re, subprocess, socket, time
from pathlib import Path

shots=ROOT/'work'/'pc16'
shots.mkdir(exist_ok=True,parents=True)
def check(p, name):
    for width in [360, 950, 1430]:
        p.set_viewport_size({"width":width,"height":930})
        p.wait_for_timeout(130)
        width2=p.evaluate("document.documentElement.scrollWidth")
        assert width2<=width,(name,width,width2)
        if width!=950:
            p.screenshot(path=shots/f"{name}-{width}.png",full_page=True)

def web(p):
    p.goto(base+'#drivers')
    p.wait_for_selector('[data-pc=demo]')
    with p.expect_download() as d:
        p.click('[download][href="Mango-PC.zip"]')
    assert d.value.path().read_bytes()==(ROOT/'public'/'Mango-PC.zip').read_bytes()
    p.click('[data-pc=demo]')
    expect(p.locator('#pcAnswer')).to_contain_text('отключение')
    p.locator('#pcFind').fill("Wi-Fi")
    expect(p.locator('#pcRows button')).to_have_count(1)
    p.click('#pcRows button')
    p.fill('#pcFind','')
    expect(p.locator('#pcAnswer')).to_contain_text('обновления Windows')
    expect(p.locator('[data-pc=rollback]')).to_have_count(0)
    check(p,'drivers')
    p.click('[data-pc=care]')
    expect(p.locator('#pcAnswer')).to_contain_text('Менее 10')
    check(p,'care')
    expect(p.locator('#pcModel')).to_be_enabled()
    print('models',p.locator('#pcModel option:enabled').all_text_contents(),flush=True)
    if os.environ.get("MANGO_TEST_MODEL"):
        p.select_option('#pcModel','qwen')
        p.fill('#pcQuestion','Ответь кратко, что проверить на диске?')
        p.once('dialog',lambda x:x.accept())
        p.click('#pcForm button')
        expect(p.locator('#pcForm button')).to_be_enabled(timeout=220000)
        answer=p.locator('#pcAnswer').inner_text().split('перед применением\n')[-1]
        print("model result",answer[:145],flush=True)
        assert len(answer)>40 and not re.search('Проверьте выбранную|Ошибка|Недоступ|Попробуйте|лимит|включите|отключена|запрещен',answer[:40],re.I)
        p.reload()
        expect(p.locator('#pcModel')).to_have_value('qwen')
    p.click('[data-pc=servers]')
    expect(p.locator('a[href*="winscp.net"]').first).to_be_visible()
    check(p,'servers')
    p.click('[data-pc=drivers]')
    p.set_input_files('#pcFile',{'name':'bad.json','mimeType':'application/json','buffer':b'{}'})
    expect(p.locator('#pcStatus')).to_contain_text('Нужен отчёт')
    sample={'schema':'mango-pc/1','os':'Windows','total':99999,'free':3333,'when':'2026-01-01T00:00:01Z','drives':[], 'devices':[{'name':'<em>Test</em>', 'class':'Net','version':'1','inf':'oem1.inf','key':'a'*64}]}
    p.set_input_files('#pcFile',{'name':'data.json','mimeType':'application/json','buffer':json.dumps(sample).encode()})
    expect(p.locator('.pcDevice h2')).to_have_text('<em>Test</em>')
    expect(p.locator('.pcDevice em,[data-pc=rollback],[data-pc=backup]')).to_have_count(0)
    p.click('[data-pc=clear]')
    expect(p.locator('#pcRows')).to_have_count(0)
    print('Web PC passed',flush=True)

def portable(p):
    folder=ROOT/'pcmanager'
    with tempfile.TemporaryDirectory() as tmp:
        test_file=Path(tmp)/'fixture'
        subprocess.run(['go','test','-c','-o',str(test_file)],check=True,cwd=folder)
        proc=subprocess.Popen([str(test_file),'-test.run','^TestBrowserFixture$'],cwd=folder,env={**os.environ,'MANGO_PC_UI_TEST':'1'})
        try:
            for _ in range(90):
                with socket.socket() as sock:
                    if sock.connect_ex(('127.0.0.1',3072))==0:break
                time.sleep(.1)
            p.goto('http://127.0.0.1:3072/local/')
            p.click('[data-pc=scan]')
            expect(p.locator('.pcDevice h2')).to_have_text('Sample Wi-Fi')
            p.on('dialog',lambda d:d.accept())
            with p.expect_download() as d:p.click('[data-pc=save]')
            data=d.value.path().read_text()
            assert 'PRIVATE_DEVICE_ID' not in data and 'key' not in json.loads(data)['devices'][0]
            p.click('[data-pc=backup]')
            expect(p.locator('#pcStatus')).to_contain_text('отдельном окне')
            expect(p.locator('[data-pc=rollback]')).to_be_visible()
            p.click('[data-pc=care]')
            p.click('[data-pc=performance]')
            expect(p.locator('#pcStatus')).to_contain_text('передан')
            p.click('[data-pc=servers]')
            expect(p.locator('#srSites option')).to_have_count(2)
            p.select_option('#srSites',index=1)
            p.click('#srFields button[type=submit]')
            expect(p.locator('#srInfo')).to_contain_text('показано')
            blob=bytes(range(256))*21
            p.set_input_files('#srInput',{'name':'sample.bin','mimeType':'application/octet-stream','buffer':blob})
            p.click('#srLocal button')
            expect(p.locator('#srLocal button')).to_be_disabled()
            with p.expect_download() as d:p.click('#srRemote button')
            assert d.value.path().read_bytes()==blob
            check(p,'sftp')
            p.click('#srTty')
            expect(p.locator('.xterm')).to_be_visible()
            p.wait_for_timeout(530)
            p.keyboard.type('test123')
            p.wait_for_timeout(670)
            expect(p.locator('.xterm-rows')).to_contain_text('test123')
            p.screenshot(path=shots/'ssh.png',full_page=True)
            p.click('#srQuit')
            expect(p.locator('#srProfiles')).to_be_visible()
            print('Portable browser SSH and SFTP passed',flush=True)
        finally:
            proc.terminate()
            proc.wait(10)

if __name__=='__main__':
    with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
        b=pw.chromium.launch(executable_path='/usr/bin/chromium')
        errors=[]
        def page():
            p=b.new_page(viewport={'width':1430,'height':930})
            p.set_default_timeout(11000)
            p.on('pageerror',lambda e:errors.append(str(e)))
            return p
        try:
            if not os.getenv('SKIP_PC_BRIDGE'):portable(page())
            if not os.getenv('SKIP_PC_WEB'):
                with server(tmp):web(page())
        finally:
            b.close()
            print("Page errors",errors)
        assert not errors

