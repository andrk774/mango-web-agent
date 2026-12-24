"""UI tests only on localhost using temporary data and a clean Chromium context."""
import threading,tempfile,json
from pathlib import Path
from desk20_ui import ROOT, sync_playwright, portable, make, errors, expect
from desk20.sync21 import Sync
from desk20 import lab23

out=ROOT/'work/v24'
def exercise(browser,url):
    p=make(browser)
    p.set_default_timeout(6000)
    p.goto(url)
    one=p.locator('#desktop20').locator
    def el(name):return one('#'+name)
    def click(name):el(name).click()
    one('[data-go="hub24"]').first.click()
    click('hub-create')
    el('kind24').select_option('local')
    el('address24').fill('Тестовая лента')
    el('project24').fill('Mango Forma')
    el('fmt24').select_option('json')
    el('raw24').fill(json.dumps([dict(id=1,title='Публичный релиз · проверка интерфейса',body='Поддержка графики и формата GLB. Цена <script>test()</script>'),dict(id=2,title='Обновление текстур',body='Появилось смешивание слоёв.')],ensure_ascii=False))
    click('add24')
    expect(el('cards24')).to_contain_text('GLB')
    expect(one('#cards24 script')).to_have_count(0)
    el('pick24-0').check()
    expect(el('artex24')).to_be_visible()
    click('save24-0')
    expect(el('message')).to_contain_text('Сохранено')
    with p.expect_download() as doc:
        click('json24')
    assert len(json.loads(doc.value.path().read_text()))==2
    el('q24').fill('glb');click('go24')
    expect(one('.event24')).to_have_count(1)
    p.screenshot(path=out/'Sources.png',full_page=True)
    click('hub-options');click('copy24')
    expect(el('info24')).to_contain_text('Проверенная')
    click('hub-downloads')
    el('urlDL').fill('https://example.org/test.zip')
    click('addDL')
    expect(el('jobsDL')).to_contain_text('test.zip')
    click('pauseDL1')
    expect(el('jobsDL')).to_contain_text('Пауза')
    click('resumeDL1')
    expect(el('jobsDL')).to_contain_text('В очереди')
    p.screenshot(path=out/'Downloads.png',full_page=True)
    p.set_viewport_size({'width':360,'height':780})
    for k,name in [('list','s24-1'),('feed','cards24'),('options','apply24'),('create','address24'),('downloads','urlDL')]:
        click('hub-'+k);expect(el(name)).to_be_visible()
        for key in ['center24','body','hubPanel']:
            assert el(key).evaluate('e=>e.scrollWidth<=e.clientWidth+1'),(key,k)
        if k=='list':p.screenshot(path=out/'Mobile24.png',full_page=True)
    click('hub-list');click('drop24-1')
    expect(el('stream24')).to_contain_text('Добавьте источник')
    p.close()
    a=make(browser)
    a.route('http://127.0.0.1/demo.html',lambda r:r.fulfill(path=ROOT/'work/desk20/Mango-Desktop.html',content_type='text/html'))
    a.goto('http://127.0.0.1/demo.html')
    desk=a.locator('#desktop20')
    desk.locator('[data-go="hub24"]').first.click()
    desk.locator('#inbox24').set_input_files(dict(name='memo.txt',mimeType='text/plain',buffer='Пакет от телефона'.encode()))
    with a.expect_download() as dl:
        desk.locator('#pack24').click()
    packet=dl.value.path().read_bytes()
    a.close()
    p=make(browser);p.goto(url)
    one=p.locator('#desktop20').locator
    one('[data-go="hub24"]').first.click()
    click('hub-create');el('kind24').select_option('local')
    el('in24').set_input_files(dict(name='Inbox.mango24.json',mimeType='application/json',buffer=packet))
    expect(el('raw24')).to_have_value('Пакет от телефона')
    click('add24');expect(el('cards24')).to_contain_text('Пакет от телефона')
    p.close()
    print('PASS Sources, search, export, pause, backup, mobile, offline packet')

if __name__=='__main__':
    with sync_playwright() as pw,tempfile.TemporaryDirectory() as folder:
        d=Path(folder)
        with portable(0,sync=Sync(d,background=False),lab=lab23.Lab(d,background=False)) as app:
            threading.Thread(target=app.serve_forever,daemon=True).start()
            try:
                browser=pw.chromium.launch(executable_path='/usr/bin/chromium')
                exercise(browser,'http://'+app.authority+'/')
                browser.close()
            finally:app.shutdown()
    assert not errors,errors

