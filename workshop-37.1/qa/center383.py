"""Smoke tests for the offline desktop hub. No live network or user profile."""
import hashlib
import json
import os
from pathlib import Path
import tempfile
from playwright.sync_api import sync_playwright, expect
from ui373 import server, shot

def check(browser, url, tmp):
    page=browser.new_page(viewport={'width':1376,'height':928})
    errors=[]
    page.set_default_timeout(8000)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on('console',lambda m: print('CONSOLE',m.text[:210]) if m.type=='error' else None)
    def local(route):
        if route.request.url.startswith((url.split('/hub37')[0]+'/', 'blob:', 'data:')):
            route.continue_()
        else:
            errors.append('external request')
            route.abort()
    page.route("**/*", local)
    page.goto(url)
    expect(page.locator("#fresh")).to_contain_text("Локальный режим", timeout=20000)
    enter=page.locator('#tabs [data-page=center383]')
    enter.click()
    center=page.locator('#center383')
    msg=center.locator('.mc-message')
    button=lambda title: center.get_by_role('button',name=title,exact=True)
    expect(center.locator('.mc-tile')).to_have_count(13)
    for w in [375,1376]:
        page.set_viewport_size({'width':w,'height':928})
        assert center.evaluate('n=>n.scrollWidth<=n.clientWidth+1'),w
        shot(page,'center-'+str(w))
    center.locator('.mc-tile').filter(has_text='Фабрика агентов').click()
    expect(page.locator('#factory')).to_be_visible()
    expect(page.locator('#fNew')).to_be_enabled()
    expect(page.locator('#fSteps article').first).to_be_visible()
    enter.click()
    button('Команды').click()
    q=center.get_by_label('Команда',exact=True)
    q.fill('удали проект')
    expect(button('Перейти')).to_be_disabled()
    q.fill('Манго, открой почту!')
    button('Открыть · Почта').click()
    expect(page.locator('#inbox')).to_be_visible()
    enter.click()
    q.fill('Сравни два текста')
    button('Передать текст в задание ИИ').click()
    expect(page.locator('#team')).to_be_visible()
    expect(page.locator('#query')).to_have_value('Сравни два текста')
    enter.click()
    source=os.getenv('MANGO_SPEECH_WAV')
    if source:
        center.locator('input[accept="audio/*"]').set_input_files(source)
        expect(q).not_to_have_value('',timeout=45000)
        print('PASS voice',q.input_value()[:90])
    button('Обновления').click()
    binary=tmp/'Пример.apk'
    binary.write_bytes(b'a' * 1300000)
    with page.expect_download() as download:
        center.locator('input[multiple]').set_input_files(binary)
    index=tmp/'mango-updates.json'
    download.value.save_as(index)
    contents=json.loads(index.read_bytes())
    assert contents['files']==[{'name':binary.name,'size':binary.stat().st_size,
                                 'sha256':hashlib.sha256(binary.read_bytes()).hexdigest()}]
    feed=center.locator('input[accept=".json"]')
    feed.set_input_files(index)
    expect(msg).to_contain_text('каталоге')
    verify=center.locator('.mc-package input')
    verify.set_input_files(binary)
    expect(msg).to_contain_text('Совпадают')
    binary.write_bytes(b'b'*1300000)
    verify.set_input_files(binary)
    expect(msg).to_contain_text('не совпадает')
    contents['files'][0]['name']='../bad.apk'
    index.write_text(json.dumps(contents))
    feed.set_input_files(index)
    expect(msg).to_contain_text('Не удалось')
    expect(center.locator('.mc-package strong')).to_have_text('Пример.apk')
    if folder:=os.getenv('MANGO_NAS_383'):
        folder=Path(folder)
        feed.set_input_files(folder/'mango-updates.json')
        expect(msg).to_contain_text('каталоге · 2')
        packages=[folder/entry['name'] for entry in json.loads((folder/'mango-updates.json').read_bytes())['files']]
        for i, path in enumerate(packages):
            verify.nth(i).set_input_files(path)
            expect(msg).to_have_text('Совпадают размер и SHA-256 · '+path.name,timeout=70000)
            print('PASS packaged file',path.name)
        with page.expect_download(timeout=120000) as download:
            center.locator('input[multiple]').set_input_files(packages)
        download.value.save_as(tmp/'full.json')
        assert json.loads((tmp/'full.json').read_bytes())==json.loads((folder/'mango-updates.json').read_bytes())
        print('PASS generated NAS catalog matches')
    button('Mesh').click()
    for w in [375,1376]:
        page.set_viewport_size({'width':w,'height':928})
        shot(page,'mesh-'+str(w))
        assert center.evaluate('n=>n.scrollWidth<=n.clientWidth+1')
    assert not errors,errors
    print('PASS commands, navigation, safe draft, NAS generation, tamper and invalid catalog, mobile widths')
    page.close()

if __name__=='__main__':
    with tempfile.TemporaryDirectory() as t, sync_playwright() as pw:
        tmp=Path(t)
        (tmp/'project').mkdir()
        browser=pw.chromium.launch(executable_path=os.getenv('CHROME_PATH','/usr/bin/chromium'))
        with server(tmp/'project',tmp/'profile') as url:
            check(browser,url,tmp)
        browser.close()
