"""Run a local hub with a temporary demo and synthetic data. No external requests."""
import io
import os
from pathlib import Path
import tempfile
import wave

from playwright.sync_api import expect, sync_playwright
from ui373 import server


def silence():
    buf=io.BytesIO()
    with wave.open(buf,'wb') as f:
        f.setparams((1,2,8000,0,'NONE','none'))
        f.writeframes(bytes(16000*50))
    return buf.getvalue()


def run():
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
        root=Path(tmp)
        demo=root/'Демо'
        demo.mkdir()
        errors=[]
        shots=Path(os.getenv('MANGO_SHOTS',tmp))
        browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),
                                   args=['--disable-background-networking'])
        p=browser.new_page(viewport={'width':1440,'height':1050},locale='ru-RU',service_workers='block')
        p.set_default_timeout(12000)
        p.on('pageerror',lambda e:(errors.append(str(e)),print('Page error',e)))
        p.on('dialog',lambda d:d.accept())
        def d(key):
            return p.locator('[data-d="'+key+'"]').first
        def b(key):
            return p.locator('[data-pro="'+key+'"]').first
        def fits():
            assert p.locator('#desk378').evaluate('n=>n.scrollWidth<=n.clientWidth+1')
        def enter(url):
            p.goto('about:blank')
            p.goto(url)
            p.wait_for_selector('#cards .card',state='attached')
            p.click('#tabs [data-page=desk378]')
            p.wait_for_selector('#desk378:not([aria-busy]) [data-d=files]')
        def shot(name):
            p.evaluate('window.scrollTo(0,0)')
            p.wait_for_timeout(250)
            fits()
            p.screenshot(path=shots/('pc-'+name+'.png'),animations='disabled')
        with server(demo,root/'profiles') as url:
            origin=url.split('/hub37')[0]+'/'
            def offline(r):
                if r.request.url.startswith((origin,'blob:','data:')):return r.continue_()
                errors.append('unexpected remote request');r.abort()
            p.route('**/*',offline)
            enter(url)
            assert p.evaluate("""async()=>{
              const s=await hub('monitor379',{request:{action:'snapshot'}});
              return s.ramTotal>0&&s.diskTotal>0&&s.processes.length>0
            }""")
            d('monitor').click()
            expect(p.locator('.p379-process').nth(1)).to_be_visible()
            expect(p.locator('.p379-meter strong').first).to_contain_text('%',timeout=12000)
            b('pause').click()
            expect(b('pause')).to_have_text('Продолжить')
            p.get_by_label('Найти процесс').fill('NO_SUCH_PROCESS_379')
            expect(p.locator('.p379-list')).to_contain_text('Совпадений нет')
            p.get_by_label('Найти процесс').fill('')
            p.get_by_label('Сортировка процессов').select_option('name')
            b('history').click()
            b('record').click()
            expect(b('record')).to_have_text('Остановить запись')
            b('pause').click()
            expect(p.locator('.p379-hour').nth(1)).to_be_visible()
            b('pause').click()
            with p.expect_download() as stream:b('report').click()
            assert 'Начало UTC' in stream.value.path().read_text(encoding='utf-8-sig')
            d('files').click()
            enter(url)
            d('monitor').click()
            b('history').click()
            expect(p.locator('.p379-hour').nth(1)).to_be_visible()
            b('clearHistory').click()
            expect(b('record')).to_have_text('Включить запись')
            expect(p.locator('.p379-hour')).to_have_count(0)
            print('PASS real process list, CPU, pause, filters, opt-in history, CSV, reload and erase')
            # Render fixtures in screenshots to avoid publishing local machine process names.
            p.evaluate("""()=>{
              const real=hub;
              window.sampleNo=0;
              hub=(op,d,...a)=>{
                if(op!=='monitor379')return real(op,d,...a);
                if(d.request.action==='startup')return Promise.resolve({items:[{name:'Демо',source:'Run',enabled:null}]});
                window.sampleNo++;
                return Promise.resolve({platform:'windows',scope:'system',cpu:window.pressure379?96:19+window.sampleNo%7,
                  ramTotal:16*2**30,ramUsed:6*2**30,gpu:17,diskTotal:500*2**30,diskUsed:277*2**30,
                  readBps:1254143,writeBps:261171,rxBps:252057,txBps:74815,processCount:3,
                  processes:[{name:'Mango',ram:245612512,cpu:4,pid:2172},{name:'Проводник',ram:67785216,cpu:2,pid:1284},
                  {name:'Редактор',ram:26528900,cpu:1,pid:3501}]});
              }
            }""")
            d('files').click()
            d('monitor').click()
            expect(p.locator('.p379-list')).to_contain_text('Проводник',timeout=10000)
            p.wait_for_timeout(4300)
            shot('monitor')
            p.evaluate('()=>{window.pressure379=true}')
            expect(p.locator('.p379-alarm')).to_contain_text('Высокая нагрузка · ЦП',timeout=10000)
            p.evaluate('()=>{window.pressure379=false}')
            expect(p.locator('.p379-alarm')).to_be_hidden(timeout=7000)
            print('PASS sustained CPU alert, recovery')
            b('startup').click()
            expect(p.locator('.p379-start')).to_contain_text('Демо')
            d('files').click()
            b('clips').click()
            p.get_by_label('Текст для буфера').fill('Учебный фрагмент')
            b('keep').click()
            expect(b('copy')).to_have_text('Учебный фрагмент')
            p.keyboard.press('Escape')
            expect(p.locator('.p379-sheet')).to_be_hidden()
            d('vault').click()
            expect(p.locator('.p379-dock')).to_be_hidden()
            d('files').click()
            b('clips').click()
            expect(b('copy')).to_have_count(0)
            b('time').click()
            b('start').click()
            expect(b('time')).to_contain_text(':')
            b('start').click()
            b('close').click()
            b('fold').click()
            expect(b('peek')).to_be_visible()
            b('peek').click()
            b('fold').click()
            b('music').click()
            b('input').set_input_files([dict(name=name+'.wav',mimeType='audio/wav',buffer=silence())
                                        for name in ['Тест звука','Тишина']])
            expect(b('music')).to_contain_text('Тест звука')
            expect(b('play')).to_have_attribute('title','Пауза')
            b('next').click()
            expect(b('music')).to_contain_text('Тишина')
            b('prev').click()
            b('play').click()
            p.locator('.p379-seek').fill('13')
            p.locator('.p379-volume').fill('0.35')
            assert p.evaluate('mangoPlayer379.audio.volume===0.35 && Math.abs(mangoPlayer379.audio.currentTime-13)<1')
            shot('capsule')
            for width in [320,390,760,1200]:
                p.set_viewport_size({'width':width,'height':840})
                fits()
                assert p.locator('.p379-sheet').evaluate('e=>e.getBoundingClientRect().right<=innerWidth+1 && e.getBoundingClientRect().left>=-1')
            b('close').click()
            d('assistant').click()
            d('helpMonitor').click()
            expect(b('processes')).to_be_visible()
            p.click('#tabs [data-page=home]')
            assert p.evaluate("()=>!window.mangoPlayer379")
            print('PASS private clipboard, focus timer, vault lock, capsule, silent local WAV, seek, volume, disposal')
            assert not errors,errors
        browser.close()


if __name__=='__main__':
    run()
