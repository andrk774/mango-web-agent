"""Offline UI upgrade smoke test using installed Windows binaries and Microsoft Edge."""
from contextlib import contextmanager
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import wave
from zipfile import ZipFile

from playwright.sync_api import expect, sync_playwright


@contextmanager
def hub(root, work):
    python = root/'runtime-win64/python.exe' if sys.platform == 'win32' else sys.executable
    env = dict(os.environ, MANGO36_HOME=str(work/'profile'), MANGO_DEVICE_ONLY='1')
    server = subprocess.Popen([python, '-I', '-B', '-X', 'utf8', 'app/server.py', '--hub',
                               '--no-browser', '--device-only', '--project', str(work/'project')],
                              cwd=root, env=env, stdout=subprocess.PIPE)
    try:
        url = server.stdout.readline().decode().strip()
        assert '/hub37.html#' in url
        yield url
    finally:
        server.terminate()
        server.wait(timeout=15)


def session(browser, url, work, create):
    ctx = browser.new_context(viewport={'width': 1440, 'height': 960}, service_workers='block')
    errors = []
    def allow_local(route):
        if route.request.url.startswith((url.split('/hub37')[0]+'/', 'blob:', 'data:')):
            return route.continue_()
        errors.append('unexpected external request')
        route.abort()
    ctx.route('**/*', allow_local)
    ctx.on('page', lambda page: page.on('pageerror', lambda e: errors.append(str(e))))
    def response(r):
        if not r.ok and r.url.endswith('/api/hub'):
            print('Hub status',r.status,r.json().get('error'),flush=True)
    ctx.on('response',response)
    h = ctx.new_page()
    h.goto(url)
    with h.expect_popup() as popup:
        h.click('#home [data-video382]')
    p = popup.value
    p.set_default_timeout(16000)
    expect(p.locator('#vStudio')).to_be_visible()
    expect(p.locator('#vBusy')).to_be_hidden()
    print('Studio initial status',p.locator('#vSave').text_content(),p.locator('#vMessage').text_content(),flush=True)
    if create:
        # Real local file picker data with Unicode names and a PCM soundtrack.
        image = work/'Изображение.png'
        audio = work/'Запись.wav'
        h.screenshot(path=image, clip={'x':0, 'y':0, 'width':320, 'height':180})
        with wave.open(str(audio),'wb') as wav:
            wav.setparams((1,2,16000,0,'NONE','NONE'))
            wav.writeframes(bytes(16000*2*2))
        p.set_input_files('#vMedia', [image,audio])
        expect(p.locator('.vclip')).to_have_count(2)
        p.click('#vTitle')
        p.locator('#vInspect textarea').fill('Титры из 38.2')
        p.locator('#vInspect textarea').blur()
        p.fill('#vName','Монтаж до обновления')
        p.locator('#vName').blur()
    try:
        expect(p.locator('#vSave')).to_have_text('Сохранено', timeout=15000)
    except AssertionError:
        print('Save failure',p.locator('#vMessage').text_content(),errors,flush=True)
        raise
    expect(p.locator('#vName')).to_have_value('Монтаж до обновления')
    expect(p.locator('.vclip')).to_have_count(3)
    expect(p.locator('#vTracks')).to_contain_text('Титры из 38.2')
    p.click('#vProject')
    archive = work/('before.zip' if create else 'after.zip')
    with p.expect_download() as dl:
        p.locator('#vBody').get_by_text('Сохранить проект в файл', exact=True).click()
    dl.value.save_as(archive)
    with ZipFile(archive) as z:
        assert z.testzip() is None and len(z.namelist()) == 3
        assert len(json.loads(z.read('project.json'))['media']) == 2
    if not create:
        assert archive.read_bytes() == (work/'before.zip').read_bytes()
        p.click('#vTitle')
        expect(p.locator('.vclip')).to_have_count(4)
        p.click('#vUndo')
        expect(p.locator('.vclip')).to_have_count(3)
        p.click('#vExport')
        p.locator('#vBody select').select_option('540')
        export = p.locator('#vBody').get_by_text('WEBM', exact=True)
        expect(export).to_be_enabled()
        with p.expect_download(timeout=40000) as dl:
            export.click()
        rendered = work/'video.webm'
        dl.value.save_as(rendered)
        assert rendered.read_bytes().startswith(bytes.fromhex('1a45dfa3'))
        p.set_input_files('#vMedia', rendered)
        expect(p.locator('.vclip')).to_have_count(4)
        expect(p.locator('#vSave')).to_have_text('Сохранено', timeout=30000)
        print('PASS exact ZIP, editing, undo, WebM export and reimport',rendered.stat().st_size)
    assert not errors,errors
    ctx.close()


def check(old, new):
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
        work = Path(tmp).resolve()
        (work/'project').mkdir()
        options = {'channel':'msedge'} if sys.platform == 'win32' else {'executable_path':'/usr/bin/chromium'}
        browser = pw.chromium.launch(**options,args=['--disable-background-networking'])
        print('Browser',browser.version,options)
        with hub(old, work) as url:
            session(browser, url, work, True)
        # Move only the generated files so the new process must use embedded media.
        for name in ('Изображение.png','Запись.wav'):
            (work/name).rename(work/(name+'.moved'))
        with hub(new, work) as url:
            session(browser, url, work, False)
        browser.close()
        print('PASS new browser context and local server, original media unavailable')


if __name__ == '__main__':
    if len(sys.argv) != 3:
        raise SystemExit('Provide two test installation folders')
    check(*(Path(v).resolve() for v in sys.argv[1:]))
