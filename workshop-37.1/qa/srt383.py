"""Exercise desktop and mobile SRT workflows offline in Chromium with simulated Android I/O.

Set ATLAS_SRT46 to Atlas-One's Srt46.java to round-trip through Фраза's real codec.
"""
import os
from pathlib import Path
import subprocess
import tempfile

from playwright.sync_api import sync_playwright, expect

from ui373 import ROOT, server
from mobile382 import BRIDGE


def translated(data, root):
    """Use fixed translated strings, no external translation service or model."""
    if not os.getenv('ATLAS_SRT46'):
        return (data.replace('Привет'.encode(), b'Hello'),
                data.replace(b'Mango', b'Mango\nHello\nMango'))
    harness = root / 'Translate.java'
    harness.write_text('''package ru.fraza.translate;
import java.util.*;
class Translate {
    public static void main(String[] argv) throws Exception {
        var s = Srt46.read(System.in);
        var marks = new BitSet();
        marks.set(0);
        var q = s.select(marks);
        if (!q.input.equals(List.of("Привет", "Mango"))) throw new AssertionError();
        s.apply(q, List.of("Hello", "Mango"));
        System.out.write(s.export(Boolean.parseBoolean(argv[0])));
    }
}
''', encoding='UTF-8')
    subprocess.run(['javac', '-encoding', 'UTF-8', '-d', root, os.environ['ATLAS_SRT46'], harness], check=True)
    return tuple(subprocess.check_output(
        ['java', '-cp', root, 'ru.fraza.translate.Translate', dual], input=data
    ) for dual in ('false', 'true'))


def check(browser, url, root, mobile):
    errors = []
    ctx = browser.new_context(viewport={'width': 375 if mobile else 1366, 'height': 856},
                              is_mobile=mobile, has_touch=mobile, service_workers='block', locale='ru')
    if mobile:
        bridge = ROOT / 'Source/mango-mail/assets/mobile-motion.js'
        ctx.add_init_script(BRIDGE + '\n' + bridge.read_text(encoding='utf-8'))

    def local_only(route):
        if route.request.url.startswith((url.split('/hub37')[0]+'/', 'data:', 'blob:')):
            return route.continue_()
        errors.append(route.request.url)
        return route.abort()

    ctx.route('**/*', local_only)
    home = ctx.new_page()
    home.goto(url)
    with home.expect_popup() as popup:
        home.click('#home [data-video382]')
    page = popup.value
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.set_default_timeout(6500)
    expect(page.locator('#vStudio')).to_be_visible()
    expect(page.locator('#vBusy')).to_be_hidden()
    assert page.evaluate('Boolean(window.MangoMobile374)') == mobile

    def menu(label):
        return page.locator('#vBody').get_by_text(label, exact=True)

    def open_srt(data):
        page.click('#vSub')
        with page.expect_file_chooser() as event:
            menu('Открыть SRT').click()
        event.value.set_files(dict(name='Перевод.srt', mimeType='application/x-subrip', buffer=data))
        expect(page.locator('#vBusy')).to_be_hidden()

    def export():
        page.click('#vSub')
        if mobile:
            menu('Сохранить SRT').click()
            expect(page.locator('#vBusy')).to_be_hidden()
            assert page.evaluate('output.name.endsWith(".srt")')
            return bytes(page.evaluate('async()=>[...new Uint8Array(await saved.arrayBuffer())]'))
        with page.expect_download() as download:
            menu('Сохранить SRT').click()
        assert download.value.suggested_filename.endswith('.srt')
        return download.value.path().read_bytes()

    page.click('#vTitle')
    page.click('#vSub')
    expect(menu('Сохранить SRT')).to_be_disabled()
    page.click('#vClose')
    sample = ('\ufeff1\r\n00:00:00.123 --> 00:00:01,050\r\nПривет\r\nMango\r\n\r\n'
              '2\r\n00:00:01,050 --> 00:00:02,901\r\nДо встречи!\r\n').encode()
    open_srt(sample)
    page.click('#vClose')
    clips = page.locator('.vclip')
    expect(clips).to_have_count(1)
    open_srt(sample)
    menu('Добавить субтитры').click()
    expect(clips).to_have_count(3)
    size_field = page.get_by_label('Размер, %', exact=True)
    size_field.fill('9')
    size_field.blur()
    before = export()
    assert before.decode() == sample.decode('utf-8-sig').replace('.123', ',123').replace('\r\n', '\n')+'\n'
    for invalid in (sample[:-1]+b'\xff', sample.replace(b'02,901', b'01,061'),
                    sample.replace(b'00:00:02,901', b'00:03:00,001'),
                    sample.replace(b'01,050 -->', b'01,049 -->'), sample.replace(b'Mango', b'x'*321),
                    sample.replace(b'\r\n\r\n2', b'\r\n2'), sample+b'\r\n3\ninvalid',
                    b' '*262145):
        open_srt(invalid)
        expect(page.locator('#vMessage.bad')).to_be_visible()
        expect(page.locator('#vSheet')).to_be_hidden()
    assert export() == before
    after, dual = translated(before, root)
    open_srt(after)
    menu('Применить перевод').click()
    expect(clips).to_have_count(3)
    expect(size_field).to_have_value('9')
    expect(page.locator('#vTracks')).to_contain_text('Hello')
    expect(page.locator('#vTracks')).to_contain_text('Новый заголовок')
    page.click('#vUndo')
    assert export() == before
    page.click('#vRedo')
    assert export() == after
    expect(page.locator('#vSave')).to_have_text('Сохранено')
    page.reload()
    expect(page.locator('#vSave')).to_have_text('Сохранено')
    assert export() == after
    # A translated subset must leave the rest of the timeline intact.
    open_srt(dual.split(b'\n\n')[0])
    menu('Применить перевод').click()
    assert export() == dual
    page.click('#vUndo')
    if mobile:
        page.evaluate('window.result=0')
        export()
        expect(page.locator('#vMessage')).to_have_text('Сохранение отменено.')
        page.evaluate('window.result=1')
        assert export() == after
    open_srt(b'1\n00:00:01,000 --> 00:00:02,000\n<em>One</em>')
    assert page.locator('#vSheet em').count() == 0
    menu('Заменить все реплики').click()
    expect(clips).to_have_count(2)
    expect(page.locator('#vTracks')).to_contain_text('<em>One</em>')
    page.click('#vUndo')
    assert export() == after
    # Do not let captions overflow the available time, including the last millisecond.
    boundary = b'1\n00:02:59,950 --> 00:03:00,000\nEnd\n\n'
    open_srt(boundary)
    menu('Заменить все реплики').click()
    assert export() == boundary
    page.click('#vUndo')
    assert export() == after
    assert not errors, errors
    ctx.close()
    print('PASS SRT import, validation, export, translation, timing, styles, undo and restart',
          'mobile bridge' if mobile else 'desktop', 'Atlas Srt46' if os.getenv('ATLAS_SRT46') else 'fixture')


if __name__ == '__main__':
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
        root = Path(tmp).resolve()
        project = root / 'Проект'
        project.mkdir()
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'),
                                     args=['--disable-background-networking'])
        with server(project, root/'profiles') as url:
            for mobile in (False, True):
                check(browser, url, root, mobile)
        browser.close()
