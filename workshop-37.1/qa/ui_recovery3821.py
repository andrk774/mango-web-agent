"""Real device-only Mango server and Chromium, first using the Hub, then IndexedDB."""
import os
from pathlib import Path
import tempfile
from playwright.sync_api import sync_playwright, expect
from ui373 import server


def exercise(browser, url, mobile):
    ctx = browser.new_context(viewport={'width': 380 if mobile else 1366, 'height': 900},
                              service_workers='block')
    errors = []
    if mobile:
        ctx.add_init_script("window.MangoMobile374={};")
    def check(route):
        if route.request.url.startswith((url.split('/hub37')[0]+'/', 'blob:', 'data:')):
            return route.continue_()
        errors.append(route.request.url)
        route.abort()
    ctx.route('**/*', check)
    ctx.on('page', lambda page: page.on('pageerror',lambda e:errors.append(str(e))))
    home=ctx.new_page()
    home.goto(url)
    with home.expect_popup() as popup:
        home.click('#home [data-video382]')
    page=popup.value
    page.set_default_timeout(6000)
    page.on('dialog',lambda d:d.accept())
    def idle():
        expect(page.locator('#vBusy')).to_be_hidden(timeout=45000)
    def saved():
        idle()
        expect(page.locator('#vSave')).to_have_text('Сохранено', timeout=12000)
    def menu(label):
        page.click('#vProject')
        page.locator('#vBody').get_by_text(label,exact=True).click()
        idle()
    def named(name):
        saved()
        expect(page.locator('#vName')).to_have_value(name)
    def type_text(label):
        page.locator('#vInspect textarea').fill(label)
        saved()
    expect(page.locator('#vStudio')).to_be_visible()
    idle()
    page.click('#vTitle')
    type_text('Исходный текст')
    page.fill('#vName','Семейный архив')
    saved()
    image=Path(os.environ.get('MANGO_EXAMPLES',Path(__file__).resolve().parents[1]/'dist-382'))/'Local-Network.png'
    page.set_input_files('#vMedia',image)
    expect(page.locator('.vclip')).to_have_count(2)
    saved()
    menu('Новый монтаж')
    expect(page.locator('.vclip')).to_have_count(0)
    page.click('#vTitle')
    type_text('Второй монтаж')
    assert page.evaluate("Boolean(window.MangoMobile374)") == mobile
    page.reload()
    assert page.evaluate("Boolean(window.MangoMobile374)") == mobile
    saved()
    menu('Вернуть предыдущий монтаж')
    named('Семейный архив')
    expect(page.locator('#vTracks')).to_contain_text(image.name)
    expect(page.locator('#vTracks')).to_contain_text('Исходный текст')
    assert page.evaluate("Boolean(window.MangoMobile374)") == mobile
    page.reload()
    assert page.evaluate("Boolean(window.MangoMobile374)") == mobile
    named('Семейный архив')
    menu('Вернуть предыдущий монтаж')
    expect(page.locator('#vTracks')).to_contain_text('Второй монтаж')
    archive=image.with_suffix('.mango.zip')
    page.set_input_files('#vFile',archive)
    expect(page.locator('.vclip')).to_have_count(13)
    saved()
    page.set_input_files('#vFile',dict(name='bad.mango.zip',mimeType='application/zip',buffer=archive.read_bytes()[:-5]))
    idle()
    expect(page.locator('.vclip')).to_have_count(13)
    assert page.evaluate("Boolean(window.MangoMobile374)") == mobile
    page.reload()
    assert page.evaluate("Boolean(window.MangoMobile374)") == mobile
    saved()
    menu('Вернуть предыдущий монтаж')
    expect(page.locator('#vTracks')).to_contain_text('Второй монтаж')
    print('PASS replaced draft, media, undo after restart, ZIP, damaged input', 'IndexedDB' if mobile else 'Windows Hub')
    if not mobile and os.getenv('MANGO_SPEECH_WAV'):
        page.click('#vSub')
        page.get_by_text('Добавить реплику вручную', exact=True).click()
        type_text('Сохранить вне клипа')
        page.set_input_files('#vMedia',os.environ['MANGO_SPEECH_WAV'])
        idle()
        field=page.get_by_label('Начало, с', exact=True)
        field.fill('4')
        field.blur()
        saved()
        page.click('#vSub')
        page.get_by_text('Распознать выбранный клип', exact=True).click()
        saved()
        expect(page.locator('#vTracks')).to_contain_text('Сохранить вне клипа')
        assert 'один' in page.inner_text('#vTracks').lower()
        print('PASS real Vosk and local caption replacement')
    assert not errors,errors
    ctx.close()


if __name__ == '__main__':
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
        root=Path(tmp)
        project=root/'Проект'
        project.mkdir()
        browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),
                                    args=['--disable-background-networking'])
        for mobile in (False,True):
            with server(project,root/str(mobile)) as url:
                exercise(browser,url,mobile)
        browser.close()
