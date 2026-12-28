"""Real local server, full factory → Sculta → studio/export path, no external traffic."""
import json
import os
from pathlib import Path
import subprocess
import tempfile

from playwright.sync_api import expect, sync_playwright
from ui373 import server


def run():
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
        root=Path(tmp)
        project=root/'Мастерская'
        project.mkdir()
        output=Path(os.environ.get('MANGO_SHOTS',tmp))
        output.mkdir(parents=True,exist_ok=True)
        browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),
                                   args=['--disable-background-networking','--enable-unsafe-swiftshader'])
        errors=[]
        with server(project,root/'Профиль') as url:
            context=browser.new_context(viewport={'width':1380,'height':910},service_workers='block')
            context.set_default_timeout(18000)

            def route(r):
                if r.request.url.startswith((url.split('/hub37')[0]+'/', 'blob:', 'data:')):
                    return r.continue_()
                errors.append(r.request.url)
                r.abort()
            context.route('**/*',route)
            context.on('page',lambda page:page.on('pageerror',lambda e:errors.append(str(e))))
            h=context.new_page()
            # A quick user can enter the factory while the startup profile is still in flight.
            h.add_init_script("""{
                const original = window.fetch;
                const gate = new Promise(resolve => window.releaseProfile = resolve);
                window.fetch = async (...args) => {
                    if(args[0] === '/api/hub' && JSON.parse(args[1].body).op === 'init'){
                        window.loadingProfile = true;
                        await gate;
                    }
                    return original(...args);
                };
            }""")
            h.goto(url)
            h.wait_for_function("() => window.loadingProfile")
            h.click('[data-page=factory]')
            h.click('#f3D')
            h.evaluate("window.releaseProfile()")
            expect(h.locator('#fName')).to_have_value('Деталь для Forma 3D')
            expect(h.locator('#fSteps article')).to_have_count(3)
            h.click('#fRun')
            expect(h.locator('#jobs')).to_contain_text('готово',timeout=20000)
            steps=h.locator('#jobs details')
            expect(steps).to_have_count(3)
            assert 'Деталь · Фланец' in steps.last.text_content()
            steps.last.locator('summary').click()
            with h.expect_popup() as popup:
                steps.last.locator('button:has-text("В Forma 3D")').click()
            p=popup.value
            def ready():
                p.wait_for_selector('body:not([aria-busy]) #export:enabled')
                p.wait_for_timeout(150)
            def download(sel,ext):
                with p.expect_download(timeout=30000) as event:p.click(sel)
                path=output/('Mango-Gear.'+ext)
                event.value.save_as(path)
                return path
            def shot(name):
                p.screenshot(path=output/(name+'.png'),full_page=True)
            ready()
            expect(p.locator('#title')).to_have_text('Фланец')
            assert p.input_value('#description').startswith('Фланец Ø90')
            assert '90 × 90 × 8' in p.inner_text('#size')
            assert p.evaluate('!!sessionStorage.workshop')
            shot('forma')
            print('PASS factory, three offline rules and handoff')
            p.fill('[name=diameter]','96')
            expect(p.locator('#export')).to_be_disabled()
            shot('pending')
            p.click('#apply')
            ready()
            assert '96 × 96 × 8' in p.inner_text('#size')
            p.fill('#description','Корпус 120×60×24, радиус 4, стенка 2')
            p.click('#create')
            ready()
            assert '120 × 60 × 24' in p.inner_text('#size')
            for w in (320,360,390,640,761,810,1024,1380):
                p.set_viewport_size({'width':w,'height':910})
                assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),w
                assert p.evaluate('[...presets.children].every(b=>b.scrollWidth<=b.clientWidth+1)'),w
            p.click('button[data-tab=power]')
            p.select_option('.pfBackend','gpu')
            expect(p.locator('#engine')).to_contain_text('WEBGL')
            p.wait_for_timeout(340)
            assert p.evaluate("""()=>{
               const c=document.querySelector('#stage canvas:not([hidden])');
               const gl=c.getContext('webgl2'),data=new Uint8Array(c.width*c.height*4);
               gl.readPixels(0,0,c.width,c.height,gl.RGBA,gl.UNSIGNED_BYTE,data);
               return data.some(x=>x>0)
            }""")
            shot('power')
            p.select_option('.pfBackend','cpu')
            expect(p.locator('#engine')).to_contain_text('CPU')
            bad=b'v 0 0 0\nv 10 0 0\nv 0 10 0\nv 0 0 10\nf 1 3 2\nf 1 2 4\nf 2 3 4\n'
            p.set_input_files('#input',dict(name='open.obj',mimeType='model/obj',buffer=bad))
            ready()
            assert 'Открытых рёбер · 3' in p.inner_text('#checklist'),p.inner_text('#status')
            p.click('#repair')
            ready()
            assert 'Открытых рёбер · 0' in p.inner_text('#checklist')
            print('PASS manual parameters, Russian text, 8 widths, WebGL and CPU, open OBJ and repair')
            prompts=[]
            def replace_part(dialog):
                prompts.append(dialog.message)
                dialog.accept()
            p.on('dialog',replace_part)
            p.click('[data-id=gear]')
            ready()
            p.click('[aria-label=Нефрит]')
            p.wait_for_timeout(200)
            shot('gear')
            saved=download('#save','forma.json')
            p.click('[data-id=nut]')
            ready()
            p.remove_listener('dialog',replace_part)
            assert len(prompts)==2 and 'скачан' in prompts[-1],prompts
            p.set_input_files('#input',saved)
            ready()
            assert p.inner_text('#title')=='Шестерня'
            p.set_input_files('#input',dict(name='invalid.json',mimeType='application/json',buffer=b'{}'))
            ready()
            assert 'числовыми' in p.inner_text('#status')
            assert p.inner_text('#title')=='Шестерня'
            p.click('#blueprint')
            expect(p.locator('#drawing')).to_have_js_property('naturalWidth',1200)
            shot('drawing')
            p.click('#close')
            for ext,signature in {'stl':b'sculta','obj':b'#','step':b'ISO-10303-21','glb':b'glTF','svg':b'<svg','png':b'\x89PNG'}.items():
                p.select_option('#format',ext)
                out=download('#export',ext)
                assert out.read_bytes().startswith(signature),ext
                print(ext,out.stat().st_size)
            p.set_input_files('#input',output/'Mango-Gear.stl')
            ready()
            assert 'Сетка замкнута' in p.inner_text('#status')
            p.remove_listener('dialog',replace_part)
            assert len(prompts)==2 and 'скачан' in prompts[-1],prompts
            p.set_input_files('#input',saved)
            ready()
            p.click('[data-tab=inspect]')
            assert '100%' in p.inner_text('#weight')
            p.set_viewport_size(dict(width=390,height=844))
            shot('narrow')
            p.set_viewport_size(dict(width=1380,height=910))
            p.click('#motion')
            expect(p.locator('#subject')).to_have_value('turntable',timeout=25000)
            shot('animation')
            p.click('#project')
            doc=json.loads(download('#save','motion.json').read_bytes())
            assert len(doc['frames'])==24 and len(set(doc['frames']))>10
            p.click('#export')
            video=download('#options button:has-text("MP4")','mp4')
            streams=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_streams','-of','json',video]))['streams']
            assert len(streams)==1 and streams[0]['codec_name']=='h264'
            assert streams[0]['width']==streams[0]['height']==864
            assert not errors,errors
            print('PASS 3D → 24 frames → project and MP4, no external requests')
        browser.close()


if __name__=='__main__':
    run()
