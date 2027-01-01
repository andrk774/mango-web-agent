"""Verify the signed APK payload and run it in Chromium with emulated Android file dialogs."""
import os
from pathlib import Path
import re
import sys
import tempfile
from urllib.parse import urlsplit
from zipfile import ZipFile
from playwright.sync_api import sync_playwright, expect

root = Path(__file__).resolve().parents[1]
mail = root / 'Source/mango-mail'
java = (mail/'Motion.java').read_text()
origin = 'https://motion.mango.invalid/'
post = 'https://post.mango.invalid/'
policy = (mail / "Security380.java").read_text()


def csp(name):
    def literal(key):
        source = policy.split(f"String {key} = ", 1)[1].split(";\n", 1)[0]
        return "".join(re.findall(r'"([^"]*)"', source))
    return literal("BASE") + literal(name)


mail_csp, studio_csp = csp("MAIL"), csp("STUDIO")
assert "Security380.headers(true)" in java and "Security380.headers(false)" in (mail / "Post.java").read_text()
assert "frame-ancestors 'none'" in mail_csp and "wasm-unsafe-eval" in studio_csp and "wasm-unsafe-eval" not in mail_csp
studio = set(re.findall(r'"([a-z0-9.-]+)"', java.split('FILES=',1)[1].split('));',1)[0]))
letter = set(re.findall(r'"([a-z0-9.-]+)"', (mail/'Post.java').read_text().split('ASSETS=',1)[1].split('};',1)[0]))
save_to = Path(os.environ.get('MANGO_SHOTS', tempfile.gettempdir()))


def payload(apk):
    assert apk.testzip() is None
    assets = {n[7:] for n in apk.namelist() if n.startswith('assets/')}
    # Native databases and trust anchors must not be addressable through WebView.
    private = {'Apache-2.0.txt', 'mango377.ndb', 'daily.cvd', 'daily-28227.cvd.sign',
               'bytecode.cvd', 'bytecode-339.cvd.sign',
               'clamav/clamav.crt', 'clamav/THIRD_PARTY_NOTICES.txt'}
    if 'video382.js' in studio:
        private.add('licenses/Video-Speech-382.txt')
    if 'main.cvd' in assets:
        private.update({'main.cvd','main-63.cvd.sign'})
    assert not private.intersection(letter | studio)
    assert assets == studio | letter | private, (assets-studio-letter,studio-assets,letter-assets)
    for name in assets:
        file=mail/'assets'/name
        if name.startswith('licenses/'):file=root/name
        if name.startswith(('main.', 'main-')):
            file=Path(os.environ.get('MANGO_FULL_CVD',root/'ClamAV/database'))/name
        if name.startswith(('daily','bytecode')):file=root/'ClamAV/database'/name
        if not file.exists():file=root/'app'/name
        data=file.read_bytes()
        if name in ('forma375.html','motion374.html'):
            data=data.replace(b'<head>',b'<head><script src="mobile-motion.js"></script>',1)
        assert apk.read('assets/'+name)==data,name
    for abi in ('arm64-v8a','x86_64'):
        with ZipFile(mail/'clamav'/(abi+'.zip')) as native:
            paths={n for n in apk.namelist() if n.startswith('lib/'+abi+'/')}
            assert paths==set(native.namelist()) and 'lib/'+abi+'/libclamscan.so' in paths
            for name in paths:
                assert apk.read(name)==native.read(name),name
    print('PASS',len(assets),'APK assets, Java allowlists and HTML bridge injection')


def run(apk):
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),
                                      args=['--disable-background-networking'])
        page=browser.new_page(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,locale='ru',
                              service_workers='block')
        page.set_default_timeout(14000)
        errors=[]
        def serve(route):
            url=route.request.url
            name=urlsplit(url).path.lstrip('/')
            is_post=url.startswith(post)
            allowed=letter if is_post else studio if url.startswith(origin) else set()
            if name not in allowed:
                errors.append('unexpected URL '+url[:100])
                return route.abort()
            content={'js':'text/javascript','html':'text/html','css':'text/css'}[name.split('.')[-1]]
            return route.fulfill(body=apk.read('assets/'+name),content_type=content+'; charset=utf-8',
                                 headers={'Content-Security-Policy':mail_csp if is_post else studio_csp})
        page.route('**/*',serve)
        page.on('pageerror',lambda exc:errors.append(str(exc)))
        page.on('dialog',lambda d:d.accept())
        page.add_init_script('''if(location.hostname==="post.mango.invalid"){
           window.MangoPost={
             openForma:profile=>window.called=profile,
             request:(n,raw)=>setTimeout(()=>receive(n,{version:8,data:{
               nodes:[{label:"Тест",id:"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}],
               rows:[{kind:"draft",body:"Письмо",title:"Черновик 1.4",node:"",id:"12"}],acks:[],last:""
             }}),5)
           }
        }else{
           window.saved=[];
           window.StudioBridge={
             totalRamMiB:()=>8192,availableRamMiB:()=>3210,
             begin:(name,size)=>{window.current={name,size,raw:''};return true},
             append:d=>{current.raw+=atob(d);return true},
             finishSave:()=>{saved.push(current);setTimeout(()=>motionExportDone374(1),1);return true},
             abortSave:()=>{},close:()=>window.closedStudio=true
           }
        }''')
        def fits():
            for width in [320,470,390]:
                page.set_viewport_size({'width':width,'height':844})
                assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),(width,page.url)
                assert page.evaluate('''()=>[...document.querySelectorAll('#presets button')].every(button=>
                    button.scrollWidth<=button.clientWidth+1)'''),('preset labels',width)
        def shot(name):
            page.evaluate('window.scrollTo(0,0)')
            page.screenshot(path=save_to/(name+'.png'))
        try:
            page.goto(post+'index.html')
            expect(page.locator('#rows')).to_contain_text('Черновик 1.4')
            fits()
            page.click('#openForma')
            assert page.evaluate('typeof window.called==="string"')
            shot('mail375')
            page.goto(origin+'forma375.html')
            check_studio(page, fits, shot)
            assert not errors,errors
        except Exception:
            print('Page errors',errors,'UI',page.locator('body').inner_text()[:900])
            raise
        finally:
            browser.close()


def check_studio(page, fits, shot):
    def count(target):
        for _ in range(200):
            if page.evaluate("saved.length")==target:return
            page.wait_for_timeout(100)
        raise AssertionError(('expected saves',target,page.locator('#status').inner_text()))
    expect(page.locator('#size')).not_to_be_empty(timeout=30000)
    fits()
    shot('forma375')
    page.click('[data-tab=power]')
    expect(page.locator('#power')).to_contain_text('ГиБ')
    page.click('[data-tab=edit]')
    page.click('#save')
    count(1)
    page.fill('#description','Кольцо 60×40×8')
    page.click('#create')
    expect(page.locator('#title')).to_contain_text('Кольцо')
    expect(page.locator('#size')).to_contain_text('60')
    for i,ext in enumerate(['stl','obj','step','glb','svg','png'],2):
        page.select_option('#format',ext)
        page.click('#export')
        count(i)
        n=page.evaluate("""ext=>{
          const {raw,size,name}=saved.at(-1);
          if(!name.toLowerCase().endsWith("."+ext)||raw.length!==size||size<80)throw Error("Неполный файл");
          if(ext==="glb"&&!raw.startsWith("glTF"))throw Error("GLB");
          if(ext==="step"&&!raw.startsWith("ISO-10303-21"))throw Error("STEP");
          if(ext==="png"&&raw.slice(1,4)!=="PNG")throw Error("PNG");
          if(ext==="svg"&&!raw.includes("<svg"))throw Error("SVG");
          return size
        }""",ext)
        print(ext, n)
    for idx in [1,2,0]:
        name=page.evaluate("""n=>{
           const picker=document.querySelector('#input');
           const {raw,name}=saved[n],files=new DataTransfer();
           files.items.add(new File([Uint8Array.from(raw,c=>c.charCodeAt(0))],name));
           picker.files=files.files;
           picker.dispatchEvent(new Event("change"));
           return name
        }""",idx)
        if idx: expect(page.locator('#title')).to_have_text(name)
        else: expect(page.locator('#title')).to_have_text('Фланец')
    page.click('#motion')
    expect(page.locator('#subject')).to_have_value('turntable')
    expect(page.locator('#turntable')).to_be_visible()
    fits()
    shot('scene375')
    page.click('#project')
    page.click('#save')
    count(1)
    assert page.evaluate('''()=>{
      const {size,raw}=saved[0];
      const file=JSON.parse(new TextDecoder().decode(Uint8Array.from(raw,c=>c.charCodeAt(0))));
      return size===raw.length && file.version===2 && file.frames.length>1 &&
        file.frames[0]!==file.frames[1] && file.scenes[0].subject==="turntable"
    }''')
    page.click('#back')
    assert page.evaluate("window.closedStudio")
    print('PASS mobile layout, entry from mail, Sculta WASM, STL/OBJ/STEP/GLB, 3D handoff, project, back, offline')


if __name__=='__main__':
    with ZipFile(sys.argv[1]) as apk:
        payload(apk)
        run(apk)
