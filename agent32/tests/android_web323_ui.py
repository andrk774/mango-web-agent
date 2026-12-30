"""Mobile Chromium QA using packaged resources and simulated Java bridges, offline."""
import argparse
import base64
import json
import mimetypes
import os
from pathlib import Path
from urllib.parse import urlsplit
from zipfile import ZipFile

from playwright.sync_api import expect, sync_playwright


URL = 'https://business.mango.invalid/'
MIME = {
    '.js': 'text/javascript', '.mjs': 'text/javascript',
    '.gz': 'application/octet-stream', '.wasm': 'application/wasm',
    '.bin': 'application/octet-stream',
}
BRIDGES = """
window.MangoBiz = {
    read: () => localStorage.biz || '',
    write: s => { localStorage.biz = s; return true },
    save: (name, raw) => { window.saved = [name, raw]; return true }
};
window.MangoSuite = {
    read: () => localStorage.suite || '',
    write: s => { localStorage.suite = s; return true }
};
"""


def run(old, new, chromium, shots):
    if shots:
        shots.mkdir(exist_ok=True, parents=True)
    with ZipFile(old) as first, ZipFile(new) as next_apk, sync_playwright() as pw:
        active = first
        browser = pw.chromium.launch(executable_path=chromium, args=['--disable-background-networking'])
        ctx = browser.new_context(locale='ru-RU', viewport={'width':390, 'height':844},
                                  is_mobile=True, has_touch=True, service_workers='block')
        ctx.set_offline(True)
        failures = []

        def serve(route):
            target = route.request.url
            if target.startswith(URL):
                name = urlsplit(target).path.lstrip('/')
                mime = MIME.get(Path(name).suffix, mimetypes.guess_type(name)[0] or 'application/octet-stream')
                try:
                    payload = active.read('assets/biz322/'+name)
                except KeyError:
                    pass
                else:
                    route.fulfill(status=200, content_type=mime, body=payload,
                                  headers={'X-Content-Type-Options':'nosniff'})
                    return
            failures.append(target)
            route.abort()

        ctx.route('**/*', serve)
        p = ctx.new_page()
        p.set_default_timeout(15000)
        p.add_init_script(BRIDGES)
        p.on('pageerror', lambda e: failures.append(str(e)))
        p.on('dialog', lambda d: d.accept())

        def go(key):
            p.click('#nav [data-do=tools]')
            p.click('#hub323 [data-id='+key+']')

        def shot(name):
            assert p.evaluate('document.documentElement.scrollWidth <= innerWidth'), name
            if shots:
                p.screenshot(path=shots/('mobile323-'+name+'.png'))

        def saved():
            p.wait_for_function('!!window.saved')
            filename, encoded = p.evaluate('window.saved')
            p.evaluate('window.saved=null')
            return filename, base64.b64decode(encoded, validate=True)

        try:
            p.goto(URL+'index.html')
            assert '32.2' in p.title()
            p.click('[data-do=sample]')
            p.click('[data-do=saveDoc]')
            expect(p.locator('#results')).to_contain_text('Учебная мастерская')
            original = p.evaluate('localStorage.biz')
            # The origin and browser storage survive the package resource swap.
            active = next_apk
            p.reload()
            assert '32.3' in p.title()
            expect(p.locator('#nav [data-do=tools]')).to_be_visible()
            expect(p.locator('#page')).to_contain_text('Учебная мастерская')
            assert original == p.evaluate('localStorage.biz')
            print('PASS retained business snapshot after loading 32.3 resources')
            shot('home')
            p.click('#nav [data-do=tools]')
            shot('hub')
            go('sales')
            p.click('[data-sale=sample]')
            assert p.evaluate('MangoBusinessDirty()')
            p.click('[data-sale=saveAd]')
            expect(p.locator('#sales323')).to_contain_text('Кресло из массива бука')
            p.reload()
            go('sales')
            expect(p.locator('#sales323')).to_contain_text('Кресло из массива бука')
            shot('sales')
            go('studio')
            p.click('[data-st=sample]')
            p.click('[data-st=png]')
            name, data = saved()
            assert name.endswith('.png') and data.startswith(b'\x89PNG')
            p.evaluate('window.scrollTo(0,0)')
            shot('studio')
            for key in ('tables','docs','browser','projects'):
                go(key)
                p.click('[data-task=sample]')
                p.click('[data-task=save]')
                p.wait_for_function("k=>JSON.parse(localStorage.suite)[k]?.items?.length>0", arg=key)
                shot(key)
            p.click('#nav [data-do=sync]')
            p.click('#suiteBackup [data-task=backup]')
            name, data = saved()
            assert name.endswith('.json')
            state = json.loads(data)
            assert state['format']=='mango-suite-323'
            assert len(state['sales']['ads']) == 1
            assert p.evaluate('localStorage.biz') == original
            assert not failures, failures
            print('PASS APK pages in offline mobile Chromium, sales, studio PNG, four tools, backup, business intact')
        except Exception:
            print('Page errors:', failures)
            print(p.inner_text('body')[:1100])
            if shots:
                p.screenshot(path=shots.parent/'failure-323.png')
            raise
        finally:
            browser.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('old', type=Path)
    parser.add_argument('new', type=Path)
    parser.add_argument('--chromium', default=os.getenv('CHROME_PATH','/usr/bin/chromium'))
    parser.add_argument('--shots', type=Path)
    run(**vars(parser.parse_args()))
