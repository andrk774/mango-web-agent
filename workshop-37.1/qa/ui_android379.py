"""Run with Mango-Mail-1.9.apk and optional Mango-Mail-1.8.apk on the same simulated device."""
import io
import os
import sys
import tempfile
import wave
from pathlib import Path
from zipfile import ZipFile

from playwright.sync_api import expect, sync_playwright

BASE = 'https://post.mango.invalid/'
BRIDGE = r"""
window.samples=window.opened=0;
window.failures=[];
window.MangoPost={
 request(i,raw){
  const {op,profile,request}=JSON.parse(raw);
  let data={};
  if(op==='load')data={version:8,data:{last:'',nodes:[],acks:[],rows:[]}};
  else if(op==='vault378'&&request.action==='header')data={header:null};
  else if(op==='desk378'&&request.action==='list')data={folders:[],files:[]};
  else if(op==='monitor379'&&profile==='local'&&request.action==='snapshot'){
   samples++;
   const cpu=samples===1?null:11+samples%9;
   data={platform:'android',scope:'app',cpu,gpu:null,processCount:1,ramUsed:5*2**30,ramTotal:8*2**30,
    diskUsed:81*2**30,diskTotal:128*2**30,readBps:null,writeBps:null,
    rxBps:0,txBps:0,processes:[{name:'app.mango.post',pid:5271,ram:102*2**20,cpu}]};
  }else if(op==='monitor379'&&profile==='local'&&request.action==='settings'
           &&request.target==='app'&&request.approved===true){opened++;data={opened:true}}
  else {failures.push(raw);data={error:'Неожиданный вызов'}}
  setTimeout(()=>receive(i,data),1)
 },
 saveFile(name,b64){
  window.csv={name,text:new TextDecoder().decode(Uint8Array.from(atob(b64),c=>c.charCodeAt(0)))};
  setTimeout(()=>finishExport373(1),5)
 }
};
"""


def silent_wav():
    # Silent fixtures let the test exercise actual file decoding and seeking without external media.
    stream = io.BytesIO()
    with wave.open(stream, 'wb') as sound:
        sound.setparams((1, 1, 8000, 0, 'NONE', ''))
        sound.writeframes(b'\x80' * 8000 * 24)
    return stream.getvalue()


def exercise(browser, apk, width, height, shots, previous=None):
    source = apk
    page = browser.new_page(viewport=dict(width=width, height=height), has_touch=True, is_mobile=True,
                            locale='ru-RU', service_workers='block')
    page.set_default_timeout(7500)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    allow = [True]
    page.on('dialog', lambda d: d.accept() if allow[0] else d.dismiss())

    def route(r):
        if r.request.url.startswith(('blob:', 'data:')):
            return r.continue_()
        if not r.request.url.startswith(BASE):
            errors.append(r.request.url)
            return r.abort()
        name = r.request.url[len(BASE):]
        mime = dict(js='text/javascript', html='text/html', css='text/css')[name.rsplit('.', 1)[1]]
        r.fulfill(body=source.read('assets/' + name), content_type=mime + '; charset=utf-8')

    page.route('**/*', route)
    page.add_init_script(BRIDGE)
    desk = page.locator('#desk378')

    def pro(key):
        return desk.locator(f'[data-pro="{key}"]')

    def shot(name):
        page.wait_for_timeout(260)
        fit = page.evaluate("""()=>[document.documentElement, document.querySelector('#desk378'),
            ...document.querySelectorAll('.p379-sheet,.p379-pill,.p379-pane,.p379-meters,.p379-traffic')]
            .filter(e=>e.clientWidth && e.scrollWidth>e.clientWidth+1)
            .map(e=>[e.className,e.scrollWidth,e.clientWidth])""")
        assert not fit, (name, width, fit)
        if width == 390:
            page.screenshot(path=shots / f'android379-{name}.png')

    def start():
        page.goto(BASE + 'index.html')
        page.wait_for_function('()=> !!window.MangoDesk378 && !!state')
        page.locator('#areas [data-area=desk378]').click()
        expect(desk.locator('[data-d=files]').first).to_be_visible()

    old_board = None
    def board():
        return page.evaluate("localStorage.getItem('mango378:desk:local:board')")

    try:
        if previous:
            with ZipFile(previous) as source:
                start()
                desk.locator('[data-d=layout]').click()
                desk.locator('[data-d=addGroup]').click()
                desk.get_by_label('Название группы').fill('Поставки')
                desk.get_by_label('Расширения через пробел').fill('pdf docx')
                desk.locator('[data-d=saveGroup]').click()
                expect(desk).to_contain_text('Поставки')
                desk.locator('[data-d=snapshot]').click()
                expect(desk.locator('[data-d=restore]')).to_have_count(1)
                desk.locator('[data-d=style]').click()
                desk.locator('[data-color=dusk]').click()
                expect(desk).to_have_attribute('data-theme', 'dusk')
                old_board = board()
                assert old_board and 'Поставки' in old_board
                page.goto('about:blank')
            source = apk
        start()
        expect(pro('monitor')).to_be_visible()
        if previous:
            expect(desk).to_have_attribute('data-theme', 'dusk')
            desk.locator('[data-d=layout]').click()
            expect(desk).to_contain_text('Поставки')
            expect(desk.locator('[data-d=restore]')).to_have_count(1)
            assert board() == old_board
        shot('desk')
        pro('monitor').click()
        expect(desk.locator('.p379-list')).to_contain_text('app.mango.post')
        page.wait_for_function('()=>samples>=2')
        expect(desk.locator('.p379-meter strong').first).to_contain_text('%')
        expect(desk.locator('.p379-meter strong').nth(2)).to_have_text('—')
        desk.locator('.p379-monitor').evaluate('e=>e.scrollIntoView({block:"start"})')
        shot('monitor')
        pro('pause').click()
        expect(pro('pause')).to_have_text('Продолжить')
        count = page.evaluate('samples')
        page.wait_for_timeout(2100)
        assert page.evaluate('samples') == count
        search = desk.get_by_label('Найти процесс')
        search.fill('unknown')
        expect(desk.locator('.p379-list')).to_contain_text('Совпадений нет')
        search.fill('5271')
        expect(desk.locator('.p379-list')).to_contain_text('app.mango.post')
        pro('pause').click()
        page.wait_for_function('n=>samples>n', arg=count)
        pro('startup').click()
        allow[0] = False
        pro('settings').click()
        assert page.evaluate('opened') == 0
        allow[0] = True
        pro('settings').click()
        page.wait_for_function('()=>opened===1')
        shot('settings')
        pro('history').click()
        pro('record').click()
        expect(desk.locator('.p379-hour')).to_have_count(2)
        pro('report').click()
        page.wait_for_function('()=>!!window.csv')
        report = page.evaluate('csv')
        assert report['name'].endswith('.csv') and 'ЦП' in report['text'] and 'app.mango' not in report['text']
        pro('clearHistory').click()
        expect(desk.locator('.p379-hour')).to_have_count(0)
        desk.locator('[data-d=files]').first.click()
        desk.locator('.p379-dock').evaluate('e=>e.scrollIntoView({block:"center"})')
        pro('music').click()
        data = silent_wav()
        pro('input').set_input_files([dict(name=n+'.wav', mimeType='audio/wav', buffer=data)
                                       for n in ('Проверка 01', 'Проверка 02')])
        expect(pro('play')).to_have_attribute('aria-label', 'Пауза')
        pro('play').click()
        expect(pro('play')).to_have_attribute('aria-label', 'Воспроизвести')
        pro('next').click()
        expect(desk.locator('.p379-name')).to_contain_text('Проверка 02')
        if pro('play').get_attribute('aria-label') == 'Пауза':
            pro('play').click()
        expect(pro('play')).to_have_attribute('aria-label', 'Воспроизвести')
        desk.locator('.p379-seek').evaluate('e=>{e.value="7";e.dispatchEvent(new Event("input"))}')
        expect(desk.locator('.p379-length')).to_contain_text('0:07')
        if width == 390:
            expect(page.locator('#exportNotice')).to_have_text('', timeout=8500)
            desk.locator('.p379-dock').evaluate('e=>e.scrollIntoView({block:"center"})')
        shot('player')
        pro('clips').click()
        desk.get_by_label('Текст для буфера').fill('Проверить поставку сегодня')
        pro('keep').click()
        expect(pro('copy')).to_have_count(1)
        shot('clips')
        pro('close').click()
        desk.locator('[data-d=vault]').click()
        expect(desk.locator('.p379-dock')).to_be_hidden()
        desk.locator('[data-d=files]').first.click()
        pro('clips').click()
        expect(pro('copy')).to_have_count(0)
        pro('close').click()
        page.locator('#areas [data-area=mail]').click()
        expect(desk).to_be_hidden()
        if previous:
            assert board() == old_board
            print('PASS same-origin APK 1.8 to 1.9 group, snapshot and theme remain byte-for-byte unchanged')
        assert not errors and not page.evaluate('failures'), (errors, page.evaluate('failures'))
        print('PASS APK WebView simulation', width, height,
              'processes, pause, settings, history, CSV, audio, clips, vault, overflow, offline')
    except Exception:
        print('Failures:', errors, page.evaluate('failures'))
        page.screenshot(path=shots / f'android379-error{width}.png')
        raise
    finally:
        page.close()


if __name__ == '__main__':
    with tempfile.TemporaryDirectory() as work, ZipFile(sys.argv[1]) as apk, sync_playwright() as pw:
        shots = Path(os.environ.get('MANGO_SHOTS', work))
        shots.mkdir(parents=True, exist_ok=True)
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),
                                     args=['--disable-background-networking', '--mute-audio'])
        for size in ((390, 844), (320, 650)):
            previous = sys.argv[2] if len(sys.argv) > 2 and size[0] == 320 else None
            exercise(browser, apk, *size, shots, previous)
        browser.close()
