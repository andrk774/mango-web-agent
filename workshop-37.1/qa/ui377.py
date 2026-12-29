"""Use a running isolated Windows Mango test profile. Scan only benign fixtures."""
from pathlib import Path
from io import BytesIO
import os
from zipfile import ZipFile, ZIP_DEFLATED
from playwright.sync_api import sync_playwright, expect

def run(url,shots):
    shots.mkdir(exist_ok=True,parents=True)
    host=url.split('/hub37.html')[0]+'/'
    assert host.startswith('http://127.0.0.1:')
    errors=[]
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),
                             args=['--disable-background-networking'])
        p=b.new_page(viewport={'width':1260,'height':960},locale='ru',service_workers='block')
        def restrict(route):
            if route.request.url.startswith((host,'data:','blob:')):return route.continue_()
            errors.append("Unexpected network")
            return route.abort()
        p.route('**/*',restrict)
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.on('response',lambda r:errors.append(str(r.status)) if r.status>=400 else None)
        p.set_default_timeout(40000)
        p.goto(url)
        p.wait_for_function('()=>!!window.MangoAV377&&!!state37')
        p.click('#home [data-protect]')
        shell=p.locator('#guard376')
        def idle():
            p.wait_for_selector('#guard376:not([hidden]):not([aria-busy]) [data-g=scan]',timeout=215000)
        def click(action):
            shell.locator('[data-g='+action+']').click()
            idle()
        idle()
        expect(shell.locator('.g-engine')).to_contain_text('1.5.5')
        print('Engine status',shell.locator('.g-engine').inner_text(),flush=True)
        click('avDetails')
        click('avTest')
        expect(shell.locator('.g-msg')).to_contain_text('прошла успешно')
        p.screenshot(path=shots/'Selftest.png')
        print('PASS Windows self-test',flush=True)
        click('scan')
        marker=b'-'.join((b'MANGO',b'CLAMAV',b'SELFTEST',b'377',b'F64EDD8F'))
        data=BytesIO()
        with ZipFile(data,'w',ZIP_DEFLATED) as z:z.writestr('note.txt',marker)
        shell.locator('[data-g=files]').set_input_files([
            dict(name='Проверка.zip',mimeType='application/zip',buffer=data.getvalue()),
            dict(name='Заметка.txt',mimeType='text/plain',buffer=b'Harmless plain text')])
        idle()
        expect(shell.locator('.g-report')).to_have_count(2)
        expect(shell.locator('.g-report').first).to_contain_text('Mango.Test.Offline-377')
        expect(shell.locator('.g-report').first).to_contain_text('Правила Mango проверили заголовки')
        expect(shell.locator('.g-report .g-high')).to_have_count(1)
        expect(shell.locator('.g-report .g-info')).to_have_count(1)
        shell.locator('.g-report').last.scroll_into_view_if_needed()
        p.screenshot(path=shots/'Scan.png')
        assert not errors,errors
        print('PASS Windows ZIP, clean file, no page errors or outside requests',flush=True)
        b.close()

if __name__=='__main__':
    run(Path(os.environ['MANGO_TEST_URL_FILE']).read_text().strip(),Path(os.environ['MANGO_SHOTS']))
