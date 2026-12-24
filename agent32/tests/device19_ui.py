"""Browser tests against a temporary loopback instance with synthetic inputs."""
from daily94_ui import ROOT, server, base, sync_playwright, expect
import os
import tempfile
import hashlib
from unittest.mock import patch
import threading
from device19.launch import server as portable

work=ROOT/'work/device19'
work.mkdir(exist_ok=True,parents=True)
errors=[]
def check(p):
    p.set_default_timeout(8000)
    p.on('dialog',lambda d:d.accept())
    p.on('pageerror',lambda e: (print('ERROR',e,flush=True),errors.append(str(e))))
    p.on('console',lambda m:print('Console:',m.text[:200],flush=True) if m.type=='error' else None)
    return p

def demo(p):
    ui=p.locator('#device19')
    ui.locator('#try').click()
    expect(ui.locator('#connection')).to_have_text('Деморежим')
    expect(ui.locator('#n-dpi')).to_have_value('1600')
    ui.locator('#profile-game').click()
    expect(ui.locator('#n-dpi')).to_have_value('800')
    ui.locator('#f-button4').select_option('middle')
    ui.locator('#apply').click()
    expect(ui.locator('#f-button4')).to_have_value('middle')
    ui.locator('#save').click()
    with p.expect_download() as f:
        ui.locator('#export').click()
    f.value.save_as(work/'profiles.json')
    ui.locator('#undo').click()
    expect(ui.locator('#n-dpi')).to_have_value('1600')
    ui.locator('#file').set_input_files(work/'profiles.json')
    expect(ui.locator('#notice')).to_contain_text('из копии')
    ui.locator('#profile-game').click()
    expect(ui.locator('#n-dpi')).to_have_value('800')
    ui.locator('#artex').click()
    ui.locator('#question').fill('1200 DPI')
    ui.locator('#ask').click()
    ui.locator('#propose').click()
    ui.locator('#devices').click()
    expect(ui.locator('#n-dpi')).to_have_value('1200')
    ui.locator('[data-i="1"]').click()
    ui.locator('#f-game').select_option('true')
    ui.locator('#apply').click()
    expect(ui.locator('#f-game')).to_have_value('true')
    ui.locator('[data-i="0"]').click()
    print('profiles, undo, buttons, keyboard, Artex OK',flush=True)

def desktop(b):
    with portable(0) as app:
        threading.Thread(target=app.serve_forever,daemon=True).start()
        try:
            p=check(b.new_page(viewport={'width':1320,'height':880}))
            p.goto('http://'+app.authority+'/')
            expect(p.locator('#connection')).to_have_text('Локально')
            p.click('#artex')
            expect(p.locator('#gpu')).to_contain_text('Доступная ОЗУ')
            expect(p.locator('#resources')).to_contain_text('Диск')
            if os.environ.get('TEST_GGUF')=='1':
                p.fill('#question','Как выбрать DPI для работы? Ответь коротко.')
                p.click('#model')
                expect(p.locator('#answer')).to_contain_text('gguf',timeout=110000)
                print('GGUF:',p.inner_text('#answer')[:180],flush=True)
                p.screenshot(path=work/'Artex.png',full_page=True)
            p.click('#devices')
            demo(p)
            p.screenshot(path=work/'Devices.png',full_page=True)
            p.click('#chroma')
            p.click('#run')
            expect(p.locator('#off')).to_be_visible()
            p.screenshot(path=work/'Chroma.png',full_page=True)
            with p.expect_popup() as popup:
                p.locator('a[href="/live"]').click()
            studio=check(popup.value)
            studio.click('#rec')
            expect(p.locator('#effectName')).to_have_text('Идёт запись')
            p.screenshot(path=work/'Recording.png',full_page=True)
            studio.click('#pause')
            expect(p.locator('#effectName')).to_have_text('Постоянный')
            studio.click('#pause')
            expect(p.locator('#effectName')).to_have_text('Идёт запись')
            studio.click('#rec')
            expect(p.locator('#effectName')).to_have_text('Постоянный')
            studio.close()
            print('Mango Live start, pause, resume, stop via two tabs OK',flush=True)
            p.click('#off')
            p.check('#lowAlert')
            expect(p.locator('#effectName')).to_have_text('Низкий заряд')
            p.uncheck('#lowAlert')
            p.select_option('#effect','audio')
            p.click('#run')
            expect(p.locator('#notice')).to_contain_text('включена')
            p.click('#off')
            p.evaluate("""()=>{
             const c=document.createElement('canvas');c.width=c.height=24;
             c.getContext('2d').fillStyle='#00ff00';c.getContext('2d').fillRect(0,0,24,24);
             const stream=window.fakeDisplay=c.captureStream(4);
             navigator.mediaDevices.getDisplayMedia=async()=>stream;
             window.draw=setInterval(()=>c.getContext('2d').fillRect(0,0,24,24),130);
            }""")
            p.select_option('#effect','screen')
            p.click('#run')
            expect(p.locator('#hex')).to_have_text('#00D900')
            p.click('#devices')
            assert p.evaluate('fakeDisplay.getTracks()[0].readyState')=='ended'
            p.evaluate('clearInterval(draw)')
            p.set_viewport_size({'width':360,'height':800})
            p.screenshot(path=work/'Mobile.png',full_page=True)
            for tab in ['devices','chroma','artex']:
                p.click('#'+tab)
                assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),tab
            print('synthetic screen, microphone, capture release, low charge and mobile OK',flush=True)
            p.close()
        finally:
            app.shutdown()


def web(b):
    with tempfile.TemporaryDirectory() as d,server(d):
        p=check(b.new_page(viewport={'width':1420,'height':960}))
        p.goto(base+'#devices')
        expect(p.locator('#device19 #connection')).to_have_text('Веб-версия')
        p.screenshot(path=work/'Web.png',full_page=True)
        with p.expect_download() as download:
            p.locator('#device19 a[download]').click()
        def sha(path):
            with path.open('rb') as h:return hashlib.file_digest(h,'sha256').hexdigest()
        assert sha(download.value.path())==sha(ROOT/'public/Mango-Devices.zip')
        print('Downloaded portable ZIP in Web Agent, SHA OK',flush=True)
        demo(p)
        p.screenshot(path=work/'Agent.png',full_page=True)
        p.click('#nav [data-id="live"]')
        expect(p.locator('#program')).to_be_visible()
        p.click('#nav [data-id="devices"]')
        expect(p.locator('#device19 #try')).to_be_visible()
        p.close()
        print('Web Agent integration + navigation OK',flush=True)


def optin(b):
    with patch.dict(os.environ,{'MANGO_LOCAL_DEVICES':'1','MANGO_CLOUD_BACKUP':'0'}),tempfile.TemporaryDirectory() as d,server(d):
        p=check(b.new_page())
        p.goto(base+'#devices')
        expect(p.locator('#device19 #connection')).to_have_text('Локально')
        p.click('#device19 #artex')
        expect(p.locator('#device19 #gpu')).to_contain_text('Доступная ОЗУ')
        p.close()
        print('Local opt-in Web Agent API OK',flush=True)

if __name__=='__main__':
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage'])
        desktop(b)
        web(b)
        optin(b)
        b.close()
    assert not errors,errors
    print('PASS')
