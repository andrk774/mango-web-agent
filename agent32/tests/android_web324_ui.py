"""Mobile Chromium QA using packaged resources and simulated Java bridges, offline."""
import argparse
import base64
import json
import mimetypes
import os
from time import monotonic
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
                p.screenshot(path=shots/('mobile324-'+name+'.png'))

        # Check the simulated bridge without a string-eval predicate under the app CSP.
        def wait_for_write(predicate, arg=None):
            limit = monotonic()+15
            while not p.evaluate(predicate, arg):
                if monotonic() >= limit:
                    raise AssertionError('Missing bridge write: '+predicate)
                p.wait_for_timeout(50)

        def saved():
            wait_for_write('() => !!window.saved')
            filename, encoded = p.evaluate('window.saved')
            p.evaluate('window.saved=null')
            return filename, base64.b64decode(encoded, validate=True)

        try:
            p.goto(URL+'index.html')
            assert '32.3' in p.title()
            p.click('[data-do=sample]')
            p.click('[data-do=saveDoc]')
            expect(p.locator('#results')).to_contain_text('Учебная мастерская')
            original = p.evaluate('localStorage.biz')
            go('sales')
            p.click('[data-sale=sample]')
            assert p.evaluate('MangoBusinessDirty()')
            p.click('[data-sale=saveAd]')
            expect(p.locator('#sales323')).to_contain_text('Кресло из массива бука')
            legacy = json.loads(p.evaluate('localStorage.suite'))
            assert 'ops' not in legacy and len(legacy['sales']['ads']) == 1
            # The origin and browser storage survive the package resource swap.
            active = next_apk
            p.reload()
            assert '32.4' in p.title()
            expect(p.locator('#nav [data-do=tools]')).to_be_visible()
            expect(p.locator('#page')).to_contain_text('Учебная мастерская')
            assert original == p.evaluate('localStorage.biz')
            assert json.loads(p.evaluate('localStorage.suite'))['sales'] == legacy['sales']
            print('PASS retained business documents and sales from 32.3 after loading 32.4 resources')
            # Request the actual binaries through the same local origin the workers use.
            for name in next_apk.namelist():
                if not name.startswith('assets/biz322/') or not name.endswith(('.traineddata.gz', '.wasm')):
                    continue
                mime, length, magic = p.evaluate("""async name=>{
                    const res=await fetch(name);
                    if(!res.ok) throw Error(name);
                    const bytes=new Uint8Array(await res.arrayBuffer());
                    return [res.headers.get('Content-Type'), bytes.length, Array.from(bytes.slice(0,4))];
                }""",name.removeprefix('assets/biz322/'))
                assert length == next_apk.getinfo(name).file_size, name
                if name.endswith('.wasm'):
                    assert mime == 'application/wasm' and magic == [0, 97, 115, 109], name
                else:
                    assert mime == 'application/octet-stream' and magic[:2] == [31, 139], name
            p.evaluate('window.scrollTo(0,0)')
            shot('home')
            p.click('#nav [data-do=tools]')
            shot('hub')
            go('ops')
            expect(p.locator('#ops324')).to_be_visible()
            p.click('[data-op=sample]')
            # Standard EAN-13 test symbol 4006381333931, including quiet margins.
            symbol = p.evaluate("""() => {
                const bars = [
                    '101', '0001101', '0100111', '0101111', '0111101', '0001001', '0110011',
                    '01010', '1000010', '1000010', '1000010', '1110100', '1000010', '1100110', '101'
                ].join('');
                const c = document.createElement('canvas');
                c.width = (bars.length+40)*5;
                c.height = 240;
                const g=c.getContext('2d');
                g.fillStyle='white';
                g.fillRect(0,0,c.width,c.height);
                g.fillStyle='black';
                for(let i=0;i<bars.length;i++) if(bars[i]==='1') g.fillRect((20+i)*5,20,5,200);
                return c.toDataURL().split(',')[1];
            }""")
            photo = {'name':'scan.png','mimeType':'image/png','buffer':base64.b64decode(symbol)}
            expect(p.locator('#scanFile')).to_have_attribute('capture', 'environment')
            p.set_input_files('#scanPhoto', photo)
            expect(p.locator('#sku')).to_have_value('4006381333931', timeout=25000)
            shot('ops')
            p.click('[data-op=saveOrder]')
            p.locator('[data-op=move]').first.click()
            p.fill('#moveRef', 'Моб-0324')
            p.fill('#movePlace', 'Секция А')
            order = p.evaluate('localStorage.suite')
            p.fill('#moveQty', '101')
            p.click('[data-op=saveMove]')
            expect(p.locator('#alerts')).to_be_visible()
            assert order == p.evaluate('localStorage.suite')
            p.fill('#moveQty', '1')
            p.click('[data-op=saveMove]')
            wait_for_write("() => JSON.stringify(JSON.parse(localStorage.suite).ops || {}).includes('Моб-0324')")
            p.click('[data-op=qr]')
            symbol = p.locator('#orderCode canvas').evaluate("canvas=>canvas.toDataURL().split(',')[1]")
            code = {'name':'order.png','mimeType':'image/png','buffer':base64.b64decode(symbol)}
            shot('qr')
            p.reload()
            go('ops')
            p.click('[data-op=stock]')
            before_scan = p.evaluate('localStorage.suite')
            p.set_input_files('#scanFile', photo)
            expect(p.locator('#barInput')).to_have_value('4006381333931', timeout=25000)
            expect(p.locator('#lots324')).to_contain_text('Секция А')
            assert before_scan == p.evaluate('localStorage.suite')
            shot('stock')
            p.click('[data-op=exchange]')
            expect(p.locator('#readQR')).to_have_attribute('capture','environment')
            p.set_input_files('#fileQR',code)
            expect(p.locator('#plan324')).to_contain_text('Пропущено · 1', timeout=25000)
            expect(p.locator('[data-op=merge]')).to_have_count(0)
            assert before_scan == p.evaluate('localStorage.suite')
            p.click('[data-op=transferOut]')
            name, data = saved()
            transfer = json.loads(data)
            assert name.endswith('.json') and transfer['format'] == 'mango-procurement-324'
            movement, = transfer['orders'][0]['moves']
            assert movement['ref'] == 'Моб-0324' and movement['qty'] == 1
            p.click('[data-op=exchange]')
            expect(p.locator('#plan324')).to_be_empty()
            p.set_input_files('#opsImport',{'name':name, 'mimeType':'application/json','buffer':data})
            expect(p.locator('#plan324')).to_contain_text('Пропущено · 1')
            expect(p.locator('[data-op=merge]')).to_have_count(0)
            assert before_scan == p.evaluate('localStorage.suite')
            # A pre-procurement 32.3 backup cannot clear a 32.4 stock journal.
            p.click('#nav [data-do=sync]')
            p.set_input_files('#suiteRestore',{'name':'tools-323.json','mimeType':'application/json',
                                               'buffer':json.dumps(legacy).encode()})
            p.click('#suitePlan [data-task=apply]')
            expect(p.locator('#suitePlan [data-task=apply]')).to_have_count(0)
            assert json.loads(before_scan) == json.loads(p.evaluate('localStorage.suite'))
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
                wait_for_write("k=>JSON.parse(localStorage.suite)[k]?.items?.length>0", arg=key)
                shot(key)
            p.click('#nav [data-do=sync]')
            p.click('#suiteBackup [data-task=backup]')
            name, data = saved()
            assert name.endswith('.json')
            state = json.loads(data)
            assert state['format']=='mango-suite-323'
            assert state['sales'] == legacy['sales']
            assert isinstance(state['ops'], dict) and 'Моб-0324' in json.dumps(state['ops'], ensure_ascii=False)
            assert p.evaluate('localStorage.biz') == original
            assert not failures, failures
            print('PASS APK pages in offline mobile Chromium, procurement, stock, QR and JSON exchange, sales, studio PNG, four tools, backup, original documents')
        except Exception:
            print('Page errors:', failures)
            print(p.inner_text('body')[:1100])
            if shots:
                p.screenshot(path=shots.parent/'failure-324.png')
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
