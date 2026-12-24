"""Validate large-file round trip with a temporary offline copy and no account."""
import hashlib
from mango22_ui import ROOT, make, errors, sync_playwright, expect, tempfile, Path


def checksum(path):
    with path.open('rb') as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


with sync_playwright() as pw, tempfile.TemporaryDirectory() as tmp:
    source=Path(tmp)/'Отпуск.bin'
    with source.open('wb') as f:
        for i in range(101):
            f.write(bytes([i])*1024*1024)
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium')
    page=make(browser)
    page.set_default_timeout(30000)
    copy=Path(tmp)/'desktop.html'
    copy.write_bytes((ROOT/'work/desk20/Mango-Desktop.html').read_bytes())
    page.route('http://127.0.0.1/desktop.html', lambda r:r.fulfill(path=copy,content_type='text/html'))
    page.goto('http://127.0.0.1/desktop.html')
    page.locator('.vaultLink').click()
    def select():
        page.locator('#vPicker').set_input_files(source)
        expect(page.locator('#vaultStats')).to_contain_text('Файлов · 4',timeout=30000)
    select()
    page.locator('#vAll').click()
    page.locator('#vDelete').click()
    expect(page.locator('#vaultStats')).to_contain_text('Файлов · 0')
    page.locator('#vSecurity').click()
    page.locator('#undo22-0').click()
    expect(page.locator('#partGroups22')).to_contain_text('1 из 4')
    expect(page.locator('#partGroups22 button')).to_have_count(0)
    page.locator('#wTabs [data-go="vault"]').click()
    select()
    expect(page.locator('#message')).to_contain_text('Добавлено · 3')
    page.locator('#vSecurity').click()
    expect(page.locator('#partGroups22')).to_contain_text('4 из 4')
    with page.expect_download() as dl:
        page.locator('#partGroups22 button').click()
    assert dl.value.suggested_filename==source.name
    assert checksum(source)==checksum(dl.value.path())
    assert not errors, errors
    print('PASS 101 MiB / 4 parts / resume from 1 / same SHA-256')
    browser.close()
