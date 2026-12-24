"""Exercise real Desktop and standalone UI with transient data, never a personal profile."""
import os,threading,tempfile,json
from pathlib import Path
from desk20_ui import ROOT, sync_playwright, portable, make, errors, expect
from desk20.sync21 import Sync
from lab23_test import make as fixture
from desk20 import lab23
from unittest.mock import patch

out=ROOT/'work/v23'
out.mkdir(exist_ok=True,parents=True)
def test(browser,url,linked):
    p=make(browser)
    p.set_default_timeout(14000)
    seen=[]
    p.on('request',lambda r:seen.append(r.url) if r.url.startswith('http') else None)
    if not linked:
        p.route(url,lambda r:r.fulfill(path=ROOT/'work/desk20/Mango-Desktop.html',content_type='text/html'))
    p.goto(url)
    one=p.locator('#desktop20').locator
    def el(name):return one('#'+name)
    def click(name):el(name).click()
    def tab(name):click('to23-'+name)
    one('[data-go="lab23"]').first.click()
    expect(el('phrase23')).to_be_visible()
    tab('telegram')
    el('tgFile23').set_input_files(dict(name='result.json',mimeType='application/json',buffer=json.dumps(fixture()).encode()))
    expect(el('pickChat23')).to_be_visible()
    el('chat23').select_option(index=0)
    click('load23')
    if linked:
        expect(el('tgState23')).to_contain_text('Добавлено · 2')
        click('load23')
        expect(el('tgState23')).to_contain_text('Добавлено · 0')
        click('searchTG23')
        expect(el('count23')).to_contain_text('Найдено · 2')
        el('phrase23').fill('Редактор');click('find23')
        expect(el('count23')).to_contain_text('Найдено · 1')
        click('artex23-0')
        expect(el('docText23')).to_have_value(__import__('re').compile('Вторая запись'))
        click('docSave23')
        expect(el('docStatus23')).to_contain_text('сохранена')
        if lab23.qmd_program():
            el('phrase23').fill('Вторая')
            el('engine23').select_option('qmd')
            expect(el('hits23')).to_contain_text('Вторая',timeout=25000)
        p.screenshot(path=out/'Memory.png')
        tab('voice')
        if lab23.voice23.installed() and (out/'speech.wav').is_file():
            el('audio23').set_input_files(out/'speech.wav')
            expect(el('voiceStatus23')).to_contain_text('Проверьте',timeout=30000)
            assert 'архив' in el('words23').input_value(),el('words23').input_value()
            click('do23')
            expect(el('vaultStats')).to_be_visible()
            one('[data-go="lab23"]').first.click()
            print('PASS Vosk PCM -> command opens vault',flush=True)
        tab('watch')
        el('site23').fill('https://example.org/news')
        click('addWatch23')
        expect(el('list23')).to_contain_text('example.org')
        click('toggle23-0')
        expect(el('list23')).to_contain_text('Пауза')
        click('drop23-0')
        expect(el('list23')).to_contain_text('Пока нет')
    else:
        el('quickTG23').fill('Вторая')
        expect(el('localHits23')).to_contain_text('Редактор')
    tab('copies')
    el('localFiles23').set_input_files([dict(name=name,mimeType='text/plain',buffer=src) for name,src in [('doc.txt',b'abc'),('other.txt',b'abc'),('diff.txt',b'.D.')]])
    expect(el('dupeStatus23')).to_contain_text('Лишних копий · 1')
    with p.expect_download() as f:click('report23')
    assert 'other.txt' in f.value.path().read_text()
    p.screenshot(path=out/'Duplicates.png')
    tab('article')
    html='<title>Город</title><article><h1>Амстердам</h1><p>'+'История шоколада в городе и развитие кондитерского дела. '*20+'</p><script>alert("never")</script><img src="https://example.net/never.png"></article>'
    el('html23').set_input_files(dict(name='local.html',mimeType='text/html',buffer=html.encode()))
    expect(el('docText23')).to_be_visible()
    assert 'шоколада' in el('docText23').input_value()
    assert 'never' not in el('docText23').input_value()
    click('docSave23');expect(el('docStatus23')).to_contain_text('памяти' if linked else 'блокнот')
    if not linked:
        tab('memory');el('phrase23').fill('шоколда');click('find23')
        expect(el('hits23')).to_contain_text('шоколада')
    p.set_viewport_size({'width':360,'height':780})
    for name in ['telegram','voice','watch','copies','article','memory']:
        tab(name)
        expect(el('lab23').locator('h2')).to_be_visible()
        for key in ['body','lab23','bar23']:
            assert el(key).evaluate('e=>e.scrollWidth<=e.clientWidth+1'),(key,name)
    if linked:p.screenshot(path=out/'Mobile23.png',full_page=True)
    assert all(r.startswith(url) for r in seen),seen
    p.close()
    print('PASS UI','linked' if linked else 'HTML',flush=True)

if __name__=='__main__':
    with sync_playwright() as pw,tempfile.TemporaryDirectory() as folder:
        d=Path(folder)
        with portable(0,sync=Sync(d,background=False),lab=lab23.Lab(d,background=False)) as app:
            threading.Thread(target=app.serve_forever,daemon=True).start()
            try:
                browser=pw.chromium.launch(executable_path='/usr/bin/chromium')
                test(browser,'http://'+app.authority+'/',True)
                test(browser,'http://127.0.0.1/demo23.html',False)
                browser.close()
            finally:app.shutdown()
    assert not errors,errors
