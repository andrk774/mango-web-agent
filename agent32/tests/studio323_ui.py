"""Run with Playwright and Chromium. Synthetic images and a fake save bridge, no outside network."""
import base64
import io
import os
import tempfile
from pathlib import Path
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright, expect


ROOT=Path(__file__).resolve().parents[1]/'public'/'biz322'
URL='https://business.mango.invalid/'


def check(tmp):
    shots=Path(os.environ.get('MANGO_SHOTS',tmp))
    shots.mkdir(exist_ok=True)
    with sync_playwright() as playwright:
        web=playwright.chromium.launch(executable_path=os.environ.get('CHROME_PATH','/usr/bin/chromium'),
                                      args=['--disable-background-networking'])
        errors=[]
        ctx=web.new_context(viewport=dict(width=1370,height=960))
        page=ctx.new_page()
        page.set_default_timeout(12000)
        scripts="""let style={},errors=[],downloads=[],changed=false;
        window.Suite323={save:async(k,v)=>{style=v},data:()=>style,dirty:v=>{changed=v},
          error:e=>errors.push(e.message),toast:()=>{},download:async(name,blob)=>{
          let reader=new FileReader();reader.onload=()=>downloads.push([name,reader.result]);reader.readAsDataURL(blob)}};
        window.addEventListener('load',()=>MangoStudio.render())"""
        fixture=(ROOT/'index.html').read_text(encoding='utf8').split('<title>')[0]+"""
        <title>Mango Studio</title><link rel="stylesheet" href="style.css"><link rel="stylesheet" href="studio323.css">
        <script defer src="studio323.js"></script><script defer src="stub.js"></script></head>
        <body><main><div id="studio323"></div></main></body></html>"""
        def route(r):
            target=r.request.url
            if target==URL:
                r.fulfill(content_type='text/html; charset=utf-8',body=fixture)
            elif target==URL+'stub.js':
                r.fulfill(content_type='text/javascript',body=scripts)
            elif target in [URL+x for x in ['studio323.js','studio323.css','style.css']]:
                r.fulfill(path=ROOT/target.split('/')[-1])
            else:
                errors.append(target)
                r.abort()
        ctx.route('**/*',route)
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('dialog',lambda d:d.accept())
        page.on('console',lambda m:print(m.text[:150]) if m.type=='error' else None)
        page.goto(URL)
        def click(name):
            page.locator('[data-st="'+name+'"]').click()
        def field(name):
            return page.locator('[data-key="'+name+'"]')
        def read(index,ext):
            page.wait_for_function("n=>downloads.length>n",arg=index)
            name,data=page.evaluate("n=>downloads[n]",index)
            assert name.endswith(ext)
            return base64.b64decode(data.split(',')[1])
        def shot(name):
            page.screenshot(path=shots/('studio-'+name+'.png'))
        expect(page.locator('canvas')).to_be_visible()
        shot('desktop')
        click('png')
        im=Image.open(io.BytesIO(read(0,'.png')))
        assert im.size==(1080,1080)
        for width in [320,390,768,850,1100,1370]:
            page.set_viewport_size(dict(width=width,height=860))
            for tab in ('frame','type','retouch','motion'):
                click(tab)
                assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"),(width,tab)
            if width==390:shot('mobile')
        print('PASS preview PNG and responsive tabs')
        click('frame')
        field('shape').select_option('story')
        click('rotate')
        click('mirror')
        click('preset')
        click('reset')
        click('load')
        expect(field('shape')).to_have_value('story')
        page.evaluate("MangoStudio.validate(style)")
        assert page.evaluate("()=>{try{MangoStudio.validate({preset:{shape:'broken'}})}catch{return true}return false}")
        click('jpg')
        assert Image.open(io.BytesIO(read(1,'.jpg'))).size==(720,1280)
        click('retouch')
        click('light')
        assert int(field('light').input_value()) or int(field('contrast').input_value())
        print('PASS preset, rotation, JPEG and ML correction')
        image=Image.new('RGB',(450,450),'white')
        ImageDraw.Draw(image).ellipse([125,125,325,325],fill='#35130b')
        file=io.BytesIO()
        image.save(file,format='PNG')
        page.set_input_files('[data-st-role=file]',dict(name='товар.png',mimeType='image/png',buffer=file.getvalue()))
        expect(page.locator('[data-st-role=name]')).to_have_text('товар.png')
        click('cut')
        page.locator('[data-st-role=alpha]').check()
        click('object')
        page.locator('canvas').click()
        click('png')
        out=Image.open(io.BytesIO(read(2,'.png'))).convert('RGBA')
        assert out.getpixel((0,0))[3]==0 and out.getpixel((540,540))[3]==255
        click('type')
        field('caption').fill('Учебный образец <script>')
        field('price').fill('100 ₽')
        assert not page.locator('#studio323 script').count()
        assert page.evaluate('changed')
        print('PASS real image import, background classifier, brush and transparency')
        click('motion')
        field('seconds').select_option('3')
        click('video')
        video=read(3,'.webm')
        assert video.startswith(bytes.fromhex("1a45dfa3"))
        if os.environ.get('STUDIO_SAVE_VIDEO'):
            Path(os.environ['STUDIO_SAVE_VIDEO']).write_bytes(video)
        page.evaluate("""async()=>{const video=document.createElement('video');video.muted=true;
            const bin=atob(downloads[3][1].split(',')[1]);
            const blob=new Blob([Uint8Array.from(bin,c=>c.charCodeAt(0))],{type:'video/webm'});
            video.src=URL.createObjectURL(blob);await video.play();video.pause();URL.revokeObjectURL(video.src);
            if(!video.videoWidth)throw Error('no frames')}""")
        print('PASS WebM with decoded video frames')
        click('play');click('cancel')
        expect(page.locator('[data-st-role=record]')).to_be_hidden()
        page.evaluate("MangoStudio.destroy();MangoStudio.render({title:'Кувшин',price:'50 ₽'})")
        expect(field('caption')).to_have_value('Кувшин')
        page.set_input_files('[data-st-role=file]',dict(name='ошибка.jpg',mimeType='image/jpeg',buffer=b'bad'))
        page.wait_for_function("errors.length===1")
        assert 'изображение' in page.evaluate('errors[0]')
        expect(field('caption')).to_have_value('Кувшин')
        assert not errors,errors
        print('PASS cancellation, destroy, prefilled offer, corrupted input and blocked outside requests')
        web.close()


if __name__=='__main__':
    with tempfile.TemporaryDirectory() as tmp:
        check(tmp)
