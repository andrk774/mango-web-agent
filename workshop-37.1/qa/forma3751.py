"""Regression cases for stale geometry, broken imports and inconsistent motion frames."""
import json
import os
import tempfile
from pathlib import Path

from playwright.sync_api import sync_playwright, expect
import ui373

if os.environ.get('MANGO_TEST_PORTABLE'):
    ui373.ROOT = Path(os.environ['MANGO_TEST_PORTABLE'])

OPEN = b'v 0 0 0\nv 10 0 0\nv 0 10 0\nv 0 0 10\nf 1 3 2\nf 1 2 4\nf 2 3 4\n'


def run():
    with tempfile.TemporaryDirectory() as td, sync_playwright() as pw:
        root = Path(td)
        (root/'project').mkdir()
        with ui373.server(root/'project',root/'home') as home:
            browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),
                                         args=['--disable-background-networking'])
            page = browser.new_page(viewport={'width':390,'height':844},accept_downloads=True)
            page.set_default_timeout(14000)
            errors = []
            page.on('pageerror', lambda err: errors.append(str(err)))
            base=home.split('/hub37')[0]
            def route(r):
                if r.request.url.startswith((base+'/', 'blob:', 'data:')):
                    return r.continue_()
                errors.append(r.request.url)
                r.abort()
            page.route('**/*',route)
            page.goto(home)
            page.goto(base+'/forma375.html')
            def ready():
                page.wait_for_selector('body:not([aria-busy]) #stage canvas:visible')
            def load(name,data):
                page.set_input_files('#input',dict(name=name,mimeType='application/octet-stream',buffer=data))
                ready()
            def project(diameter,repair=False):
                return json.dumps(dict(version='mango.forma.1',id='ring',params=dict(
                    diameter=diameter,bore=20,height=4),repair=repair,color='#44dfbb')).encode()
            def can_publish():
                return page.evaluate("""()=>['export','save','blueprint','motion','repair'].filter(k=>
                    !document.getElementById(k).disabled)""")
            ready()
            expect(page.locator('#title')).to_have_text('Фланец')
            page.fill('[name=diameter]','112')
            if page.is_enabled('#save'):
                with page.expect_download() as result:page.click('#save')
                actual=json.loads(result.value.path().read_bytes())['params']['diameter']
                print('Diameter shown 112, saved',actual)
            if can_publish():errors.append('Stale geometry available after size edit: '+str(can_publish()))
            page.fill('[name=diameter]','')
            if can_publish():errors.append('Blank dimensions are still publishable')
            page.fill('[name=diameter]','112')
            page.click('#controls button')
            ready()
            assert '112 × 112' in page.inner_text('#size'),page.inner_text('#status')
            with page.expect_download() as result:page.click('#save')
            assert json.loads(result.value.path().read_bytes())['params']['diameter']==112
            page.fill('#description','Дом с балконом')
            if can_publish():errors.append('Unapplied description available for transfer')
            page.click('#create')
            ready()
            if '112 × 112' not in page.inner_text('#size'):errors.append('Unsupported text overwrote the current part')
            if page.is_visible('#discard'):
                page.click('#discard')
                assert page.is_enabled('#save')
            page.fill('#description','Кольцо 80×40×8')
            page.click('#create')
            ready()
            assert '80 × 80 × 8' in page.inner_text('#size')
            # An unsaved model has applied edits, even when neither form has pending input.
            dialogs=[]
            def stay(dialog):
                dialogs.append(dialog.message)
                dialog.dismiss()
            page.on('dialog',stay)
            page.click('[data-id=gear]')
            ready()
            assert len(dialogs)==1 and '80 × 80 × 8' in page.inner_text('#size'), 'Lost unsaved model'
            page.click('#motion')
            assert len(dialogs)==2 and page.url.endswith('/forma375.html')
            page.remove_listener('dialog',stay)
            load('invalid.forma.json',project(-10))
            if '80 × 80 × 8' not in page.inner_text('#size'):errors.append('Invalid file silently replaced model')
            load('broken.obj',OPEN)
            assert 'Открытых рёбер · 3' in page.inner_text('#checklist')
            page.click('#repair')
            ready()
            assert 'Открытых рёбер · 0' in page.inner_text('#checklist')
            if page.is_enabled('#repair'):
                page.click('#repair')
                ready()
                assert 'Открытых рёбер · 3' in page.inner_text('#checklist')
            else:errors.append('No way to undo hole closure')
            load('open.obj',OPEN)
            load('ring.forma.json',project(74,True))
            if 'до ремонта · 3' in page.inner_text('#repaired'):errors.append('Unrelated pre-repair statistics')
            assert '74 × 74' in page.inner_text('#size')
            assert page.is_disabled('#controls button'), 'Should not reset repair on unchanged parameters'
            page.click('#license')
            if page.evaluate("typeof window.mangoBack375==='function'"):
                page.evaluate("window.mangoBack375()")
                assert not page.is_visible('#sheet')
            else:
                errors.append('System Back cannot close a dialog')
                page.click('#close')
            # Access to storage may be blocked by browser policy. GLB still has an offline path.
            outcome=page.evaluate("""async()=>{
              const m=MangoModels375.build('flange');
              const {bytes}=await MangoEngine375.request(m);
              const descriptor=Object.getOwnPropertyDescriptor(window,'sessionStorage');
              try{
                Object.defineProperty(window,'sessionStorage',{configurable:true,get(){throw Error('no storage')}});
                const out=await MangoEngine375.output(m,bytes,'glb');
                return String.fromCharCode(...out.bytes.subarray(0,4));
              }catch(e){return e.message}finally{Object.defineProperty(window,'sessionStorage',descriptor)}
            }""")
            if outcome!='glTF':errors.append('Storage unavailable broke WASM export: '+outcome)
            page.click('[data-tab=power]')
            page.evaluate("""()=>{
              const orig=HTMLCanvasElement.prototype.toDataURL;
              let calls=0;
              HTMLCanvasElement.prototype.toDataURL=function(...a){
                if(++calls===3) document.querySelector('.pfSave input').click();
                return orig.apply(this,a);
              }
            }""")
            page.click('#motion')
            page.wait_for_url('**/motion374.html*')
            page.wait_for_timeout(1200)
            if page.input_value('#subject')!='turntable':
                errors.append('Switching power during transfer: '+page.inner_text('#status'))
            browser.close()
            assert not errors,errors
            print('PASS stale geometry, input rollback, mesh repair and undo, back, WASM fallback, fixed-size frames')


if __name__=='__main__':
    run()
