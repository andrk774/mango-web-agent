"""Run from workshop-37.1, with MANGO_VAULT_RUNNER optionally pointing to a Wine + Python launcher."""
from pathlib import Path
import base64
import json
import os
import subprocess
import sys
import tempfile

ROOT=Path(__file__).resolve().parents[1]


def backend():
    sys.path.insert(0,str(ROOT/'app'))
    import vault378
    with tempfile.TemporaryDirectory() as tmp:
        for line in sys.stdin:
            request=json.loads(line)
            try: result=vault378.command(Path(tmp).resolve(),request)
            except Exception: result={'error':'Request refused'}
            print(json.dumps(result),flush=True)


def run():
    from playwright.sync_api import sync_playwright,expect
    command=[os.getenv('MANGO_VAULT_RUNNER',str(ROOT/'runtime-win64/python.exe')),
             'qa/vault_ui378.py','--backend']
    with subprocess.Popen(command,cwd=ROOT,stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True) as worker, sync_playwright() as pw:
        def request(op,data):
            assert 'example-vault-name' not in json.dumps(data)
            assert 'test-only-credentials' not in json.dumps(data)
            worker.stdin.write(json.dumps(dict(action=op,**data))+'\n')
            worker.stdin.flush()
            return json.loads(worker.stdout.readline())
        browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'))
        try:
            page=browser.new_page(viewport={'width':340,'height':790})
            origin='https://vault.mango.invalid/'
            errors=[]
            def serve(route):
                if route.request.url==origin:
                    return route.fulfill(content_type='text/html',body='<!doctype html><meta charset="utf-8"><main></main>')
                errors.append('unexpected request');return route.abort()
            page.route('**/*',serve)
            page.on('pageerror',lambda e:errors.append(str(e)))
            page.on('dialog',lambda dialog:dialog.accept())
            page.expose_function('invoke',request)
            page.goto(origin)
            page.add_script_tag(path=ROOT/'app/vault378.js')
            page.add_style_tag(path=ROOT/'app/vault378.css')
            page.evaluate('''window.start=()=>{window.dispose=MangoVault378.mount(document.querySelector('main'),{
                call:invoke,save:async(name,blob)=>{
                    window.output=[name,btoa(String.fromCharCode(...new Uint8Array(await blob.arrayBuffer())))];
                    return true;
                }
            })}''')
            page.evaluate('start()')
            field=lambda name: page.locator(f'[data-vault="{name}"]')
            def login(create=False,wrong=False):
                field('password').fill('wrong-vault-pass' if wrong else 'test-only-credentials')
                if create:field('repeat').fill('test-only-credentials')
                field('unlock').click()
                if wrong:expect(page.locator('.v378-status')).to_contain_text('Проверьте пароль')
                else:expect(field('add')).to_be_visible()
            login(True)
            name='example-vault-name-'+('д'*98)+'.txt'
            sample=b'\0\xff\x1a\r\n'*2442
            field('file').set_input_files(dict(name=name,mimeType='text/plain',buffer=sample))
            expect(page.locator('.v378-file')).to_contain_text(name)
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
            field('lock').click()
            expect(page.locator('body')).not_to_contain_text(name)
            page.evaluate('dispose();start()')
            login(wrong=True)
            login()
            expect(page.locator('.v378-file')).to_contain_text(name)
            field('export').click()
            page.wait_for_function('!!window.output')
            out=page.evaluate('output')
            assert out[0].endswith('.bin') and base64.b64decode(out[1])==sample
            field('remove').click()
            expect(page.locator('.v378-file')).to_have_count(0)
            field('lock').click()
            login()
            expect(page.locator('.v378-file')).to_have_count(0)
            page.evaluate('dispose()')
            assert not errors,errors
            print('PASS Windows native DPAPI with WebCrypto, login, lock, reopen, wrong password, byte-exact export, removal, narrow UI and offline')
        finally:
            browser.close()
            worker.stdin.close()


if __name__=='__main__':
    if '--backend' in sys.argv:backend()
    else:run()
