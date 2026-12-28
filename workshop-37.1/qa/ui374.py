"""Exercise the actual device-only server. Offline export smoke test with a synthetic silent WAV."""
import json
import os
from pathlib import Path
import subprocess
import tempfile
import wave
from playwright.sync_api import sync_playwright, expect
from ui373 import server

def run():
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
        root=Path(tmp)
        project=root/'Работа'
        project.mkdir()
        profile=root/'profiles'
        output=Path(os.environ.get('MOTION_SHOTS',tmp))
        output.mkdir(parents=True,exist_ok=True)
        with wave.open(str(root/'sample.wav'),'wb') as f:
            f.setparams((1,2,24000,0,'NONE','NONE'))
            f.writeframes(bytes(24000*2*2))
        browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),args=['--disable-background-networking'])
        errors=[]
        with server(project,profile) as url:
            context=browser.new_context(viewport={'width':1366,'height':860},service_workers='block',accept_downloads=True)
            def route(r):
                if r.request.url.startswith((url.split('/hub37')[0]+'/', 'blob:', 'data:')):
                    return r.continue_()
                errors.append(r.request.url)
                r.abort()
            context.route('**/*',route)
            context.on('page',lambda page:page.on('pageerror',lambda exc:errors.append(str(exc))))
            h=context.new_page()
            h.goto(url)
            with h.expect_popup() as popup:
                h.locator('#home [data-motion]').click()
            p=popup.value
            p.set_default_timeout(6500)
            def click(selector): p.locator(selector).click()
            def tab(name):click('[data-tab='+name+']')
            def save(selector,ext):
                with p.expect_download(timeout=24000) as dl:click(selector)
                f=output/('demo.'+ext)
                dl.value.save_as(f)
                assert f.stat().st_size>250
                return f
            expect(p.locator('#timeline button')).to_have_count(4)
            assert p.locator('#style option').count()==83
            p.screenshot(path=output/'Mango-Studio.png',full_page=True)
            click('#delete')
            p.locator('#title').focus()
            click('#undo')
            expect(p.locator('#timeline button')).to_have_count(4)
            click('#play')
            p.wait_for_timeout(270)
            click('#play')
            assert float(p.locator('#seek').input_value())>0
            click('#next')
            click('#left')
            expect(p.locator('#title')).to_have_value('Долина просыпается')
            click('#undo')
            tab('story')
            p.locator('#script').fill('Космос | Движение звёзд\nПродажи | Рост продаж с 12 до 27')
            click('#generate')
            expect(p.locator('#timeline button')).to_have_count(2)
            expect(p.locator('#subject')).to_have_value('space')
            click('#next')
            expect(p.locator('#subject')).to_have_value('chart')
            expect(p.locator('#values')).to_have_value('12 27')
            click('[data-ratio="9:16"]')
            tab('move')
            for key,value in [('position','75'),('zoom','142'),('x','25')]:
                p.locator('#'+key).evaluate("(e,v)=>{e.value=v;e.dispatchEvent(new Event('input'))}",value)
            click('#put')
            expect(p.locator('#keys .row')).to_have_count(1)
            click('#project');click('#draft')
            expect(p.locator('#status')).to_contain_text('Черновик сохранён')
            click('#delete')
            click('#project');click('#load')
            expect(p.locator('#timeline button')).to_have_count(2)
            for width in (320,360,390,760,938,1280):
                p.set_viewport_size({'width':width,'height':830})
                assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
                assert p.evaluate('document.querySelector("#time").scrollWidth<=document.querySelector("#time").offsetWidth+1')
            click('[data-ratio="1:1"]')
            tab('sound')
            p.locator('#audioFile').set_input_files(root/'sample.wav')
            expect(p.locator('#audioInfo')).to_contain_text('sample.wav')
            click('#project');file=save('#save','motion.json')
            data=json.loads(file.read_bytes())
            assert data['audio']['data'] and data['scenes'][1]['keys'][0]['x']==.25
            click('#mute')
            p.locator('#file').set_input_files(file)
            expect(p.locator('#audioInfo')).to_contain_text('Из проекта')
            for ext in ('png','gif','mp4','webm'):
                click('#export')
                result=save('#options button:has-text("'+ext.upper()+'")',ext)
                raw=subprocess.check_output(['ffprobe','-v','error','-show_streams','-of','json',str(result)])
                streams=json.loads(raw)['streams']
                video=next(v for v in streams if v['codec_type']=='video')
                if ext in ('mp4','webm'):
                    assert any(a['codec_type']=='audio' for a in streams)
                    assert video['width']==video['height']==864
                if ext=='gif':assert int(video['nb_frames'])>2
                print(ext, video['codec_name'],result.stat().st_size,flush=True)
            tab('story')
            p.locator('#script').fill('Море')
            save('#quick','quick.mp4')
            expect(p.locator('#timeline button')).to_have_count(1)
            with h.expect_popup() as other:
                h.evaluate("openMotion374('Две сцены. Вторая сцена.')")
            pp=other.value
            expect(pp.locator('#script')).to_have_value('Две сцены. Вторая сцена.')
            pp.locator('#generate').click()
            expect(pp.locator('#timeline button')).to_have_count(2)
            assert not errors,errors
            context.close()
        with server(project,profile) as url:
            h=browser.new_page()
            h.goto(url)
            h.goto(url.split('/hub37')[0]+'/motion374.html')
            h.locator('#project').click()
            h.locator('#load').click()
            expect(h.locator('#timeline button')).to_have_count(2)
            print('PASS restart, storyboard, editing, camera, file, export, no external requests')
        browser.close()

if __name__=='__main__':
    run()
