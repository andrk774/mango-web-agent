"""Playwright checks for Mango's offline 3D frame handoff, draft and project lifecycle."""
import json
import os
from pathlib import Path
import tempfile
from playwright.sync_api import sync_playwright, expect
from ui373 import server


def run():
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
        root=Path(tmp)
        project=root/'Пример'
        project.mkdir()
        profile=root/'Профиль'
        browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'))
        errors=[]
        with server(project,profile) as url:
            p=browser.new_page(viewport={'width':390,'height':840},service_workers='block')
            p.set_default_timeout(8000)
            def route(r):
                if r.request.url.startswith((url.split('/hub37')[0]+'/', 'blob:', 'data:')):
                    return r.continue_()
                errors.append(r.request.url)
                r.abort()
            p.route('**/*',route)
            p.on('pageerror',lambda exc:errors.append(str(exc)))
            p.goto(url)
            p.wait_for_selector('#home [data-motion]')
            # A pair of distinct PNGs makes the sampled frame unambiguous.
            data=p.evaluate("""()=>{
              const c=document.createElement('canvas');c.width=c.height=360;
              const ctx=c.getContext('2d');
              const frames=['red','blue'].map(color=>{
                ctx.fillStyle=color;ctx.fillRect(0,0,360,360);return c.toDataURL('image/png')
              });
              const doc={frames,name:'Крепление',duration:1};
              sessionStorage.setItem('mango.3d.frames375',JSON.stringify(doc));
              return doc
            }""")
            p.goto(url.split('/hub37')[0]+'/motion374.html#from=forma375')
            def middle():
                return p.evaluate("""()=>[...document.querySelector('#preview').getContext('2d')
                    .getImageData(432,432,1,1).data].slice(0,3)""")
            def save(selector,ext):
                with p.expect_download(timeout=18000) as dl:p.click(selector)
                path=root/('Пример.'+ext)
                dl.value.save_as(path)
                return path
            expect(p.locator('#subject')).to_have_value('turntable')
            assert p.evaluate("sessionStorage.getItem('mango.3d.frames375')") is None
            assert middle()[0]>190
            p.locator('#seek').evaluate("e=>{e.value=.75;e.dispatchEvent(new Event('input'))}")
            assert middle()[2]>190
            p.select_option('#motion','reverse')
            assert middle()[0]>190
            p.click('#copy')
            p.click('#undo')
            expect(p.locator('#timeline button')).to_have_count(1)
            p.click('#add')
            p.fill('#title','Сводка')
            p.click('#prev')
            p.select_option('#style','arctic-film')
            p.click('#project')
            p.click('#draft')
            expect(p.locator('#status')).to_contain_text('Черновик сохранён')
            p.click('#project')
            f=save('#save','motion.json')
            doc=json.loads(f.read_bytes())
            assert doc['version']==2 and doc['frames']==data['frames'] and len(doc['scenes'])==2
            p.click('#delete')
            p.locator('#file').set_input_files(f)
            expect(p.locator('#subject')).to_have_value('turntable')
            assert middle()[2]>190
            assert not p.evaluate('document.documentElement.scrollWidth>innerWidth')
            p.click('#next')
            p.click('#delete')
            p.click('#export')
            gif=save('#options button:has-text("GIF")','gif')
            assert gif.read_bytes()[:4]==b'GIF8'
            def upload(frames):
                p.locator('#file').set_input_files(dict(name='Модель.frames.json', mimeType='application/json',
                    buffer=json.dumps(dict(data,frames=frames)).encode()))
            for frames,expected in [
                (['https://example.org/frame.png']*2,'квадратные PNG'),
                (data['frames']*13,'от 2 до 24'),
                ([data['frames'][0],'data:image/png;base64,dGVzdA=='],'квадратные PNG'),
                ([data['frames'][0],'x'*4194304],'до 4 МиБ')
            ]:
                upload(frames)
                expect(p.locator('#status')).to_contain_text(expected)
                assert middle()[2]>190
            upload(data['frames'])
            expect(p.locator('#status')).to_contain_text('Модель из Forma')
            assert middle()[0]>190
            assert not errors,errors
            p.close()
        with server(project,profile) as url:
            p=browser.new_page()
            p.goto(url)
            p.wait_for_selector('#home [data-motion]')
            p.goto(url.split('/hub37')[0]+'/motion374.html')
            p.click('#project')
            p.click('#load')
            expect(p.locator('#subject')).to_have_value('turntable')
            expect(p.locator('#timeline button')).to_have_count(2)
            assert middle()[2]>190
        browser.close()
    print('PASS 3D handoff, frame order, copy, undo, 2D + 3D, draft after restart, JSON, GIF, invalid and oversized data')


if __name__=='__main__':
    run()
