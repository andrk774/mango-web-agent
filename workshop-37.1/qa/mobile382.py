"""Exercise the APK's video page and actual WASM using WebView origins in Chromium.

The native picker and StudioBridge are simulated. For adb use device3821_android.py.
"""
import argparse
import base64
import hashlib
import os
import tempfile
from pathlib import Path
from contextlib import ExitStack
from urllib.parse import urlsplit
import uuid
from zipfile import ZipFile

from playwright.sync_api import sync_playwright, expect
from mobile375 import letter, mail_csp, origin, post, studio, studio_csp

NODE = 'a' * 32
# Java UUID.nameUUIDFromBytes, with no extra RFC namespace prefix.
PAIRED = f'https://motion-{uuid.UUID(bytes=hashlib.md5(NODE.encode()).digest(), version=3)}.mango.invalid/'
BRIDGE = """
if(location.hostname==='post.mango.invalid'){
 window.MangoPost={
   openVideo:profile=>window.selectedVideo=profile,
   selectProfile380:()=>true,
   request:(n,s)=>queueMicrotask(()=>receive(n,{version:1,data:{
      nodes:[{label:'Проект 2',id:'a'.repeat(32)}],rows:[],acks:[],last:''}}))
 };
}else{
 window.studioBusyLog=[];
 window.StudioBridge={
   studioBusy:value=>studioBusyLog.push(value),
   availableRamMiB:()=>3072,totalRamMiB:()=>4096,
   begin:(name,length)=>{
      if(!/\\.(mango\\.zip|webm|mp4|srt|wav|png|gif)$/i.test(name)||length>128*1024**2)return false;
      window.output={name,length,parts:[]};return true
   },
   append:raw=>{
      const part=Uint8Array.from(atob(raw),ch=>ch.charCodeAt(0));
      if(part.length>96*1024)return false;
      output.parts.push(part);return true
   },
   finishSave:()=>{
      const blob=new Blob(output.parts);
      if(blob.size!==output.length)return false;
      window.saved=blob;
      setTimeout(()=>motionExportDone374(window.result??1),1);return true
   },
   abortSave:()=>{window.output=null},
   close:()=>{window.closedStudio=true}
 };
}
"""


def test(apk, pcm=None, previous=None):
    active = previous or apk
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'),
                                     args=['--disable-background-networking'])
        page = browser.new_page(viewport={'width': 390, 'height': 844}, has_touch=True,
                                is_mobile=True, locale='ru', service_workers='block')
        page.set_default_timeout(15000)
        errors, requests = [], []

        def serve(route):
            url = route.request.url
            name = urlsplit(url).path.lstrip('/')
            mail = url.startswith(post)
            allow = letter if mail else studio if url.startswith((origin, PAIRED)) else set()
            if name not in allow or route.request.method != 'GET':
                errors.append('Unexpected request ' + url[:80])
                return route.abort()
            requests.append(name)
            mime = {'html': 'text/html; charset=utf-8', 'css': 'text/css; charset=utf-8',
                    'js': 'text/javascript; charset=utf-8', 'gz': 'application/gzip'}[name.split('.')[-1]]
            return route.fulfill(body=active.read('assets/' + name), content_type=mime, headers={
                'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
                'Content-Security-Policy': mail_csp if mail else studio_csp,
                'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()'})

        page.route('**/*', serve)
        page.on('dialog', lambda d: d.accept())
        page.on('pageerror', lambda err: errors.append(str(err)))
        page.add_init_script(BRIDGE)
        try:
            page.goto(post + 'index.html')
            expect(page.locator('#pc option')).to_have_count(2)
            page.click('#openVideo')
            assert page.evaluate('selectedVideo') == ''
            page.select_option('#pc', NODE)
            page.click('#openVideo')
            assert page.evaluate('selectedVideo') == NODE
            page.goto(PAIRED + 'motion374.html#video')
            expect(page.get_by_text('Video Studio', exact=True)).to_be_visible()
            for width in [320, 470, 390]:
                page.set_viewport_size({'width': width, 'height': 844})
                assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'), width
            assert 'video-ru382.tar.gz' not in requests
            page.get_by_role('button', name='Титры', exact=True).click()
            expect(page.get_by_text('Сохранено', exact=True)).to_be_visible()
            expect(page.locator('#vTracks')).to_contain_text('Новый заголовок')
            # Wait for autosave while the keyboard field still owns focus.
            page.fill('#vName', 'Мой первый ролик')
            expect(page.locator('#vSave')).to_have_text('Сохранено')
            assert page.evaluate('document.activeElement===document.querySelector("#vName")')
            # Select an actual on-disk image. The committed draft must include
            # its bytes after the source file and picker grant disappear.
            image = page.evaluate("""()=>{
               const c=document.createElement('canvas');c.width=80;c.height=48;
               const g=c.getContext('2d');g.fillStyle='#7f35d9';g.fillRect(0,0,c.width,c.height);
               return c.toDataURL().split(',')[1]
            }""")
            with tempfile.TemporaryDirectory() as tmp:
                path = Path(tmp) / 'sample.png'
                path.write_bytes(base64.b64decode(image))
                with page.expect_file_chooser() as pick:
                    page.click('#vAdd')
                assert pick.value.is_multiple()
                pick.value.set_files(path)
                expect(page.locator('#vTracks')).to_contain_text('sample.png')
                expect(page.locator('#vSave')).to_have_text('Сохранено')
                assert page.evaluate("""async()=> (await (await VideoFiles382.storage()).load())
                    ?.files?.length===1""")
            # Upgrade the assets in place without resetting WebView storage.
            active = apk
            page.reload()
            expect(page.locator('#vName')).to_have_value('Мой первый ролик')
            expect(page.locator('#vTracks')).to_contain_text('Новый заголовок')
            expect(page.locator('#vTracks')).to_contain_text('sample.png')
            if previous:
                print('PASS previous IndexedDB draft and source media after APK asset upgrade', flush=True)
            page.click('#vProject')
            page.get_by_role('button', name='Сохранить проект в файл').click()
            expect(page.locator('#vMessage')).to_contain_text('.mango.zip')
            page.wait_for_function('studioBusyLog.includes(true) && studioBusyLog.at(-1)===false')
            archive = page.evaluate('async()=>Array.from(new Uint8Array(await saved.arrayBuffer()))')
            assert page.evaluate("""async()=>{
              const draft=await (await VideoFiles382.storage()).load();
              if((await draft.files[0].arrayBuffer()).byteLength<50)return false;
              if((await VideoFiles382.unpack(saved)).doc!==draft.doc)return false;
              window.result=0;
              if(await MangoMobile374.save('Тест.webm',new Blob([new Uint8Array(250000)])))return false;
              window.result=1;
              return await MangoMobile374.save('Тест.mp4',new Blob([new Uint8Array(250000)])) &&
                output.parts.length===3
            }""")
            page.click('#vExport')
            webm = page.get_by_role('button', name='WEBM', exact=True)
            if webm.is_enabled():
                webm.click()
                expect(page.locator('#vMessage')).to_contain_text('.webm', timeout=45000)
                assert page.evaluate('''async()=> (await saved.slice(0,4).arrayBuffer())
                    .byteLength===4 && new DataView(await saved.slice(0,4).arrayBuffer()).getUint32(0)===0x1a45dfa3''')
                print('PASS WebM export through the simulated Android save dialog', flush=True)
            else:
                page.click('#vClose')
                print('SKIP WebM unavailable in this Chromium build', flush=True)
            page.goto(origin + 'motion374.html#video')
            expect(page.get_by_text('Video Studio', exact=True)).to_be_visible()
            assert page.evaluate("""async()=>{
                const other=await (await VideoFiles382.storage()).load();
                return !other || JSON.parse(other.doc).project.clips.length===0
            }""")
            with tempfile.TemporaryDirectory() as tmp:
                path = Path(tmp) / 'example.mango.zip'
                path.write_bytes(bytes(archive))
                page.click('#vProject')
                with page.expect_file_chooser() as pick:
                    page.locator('#vBody').get_by_role('button', name='Открыть проект').click()
                assert not pick.value.is_multiple()
                pick.value.set_files(path)
                expect(page.locator('#vTracks')).to_contain_text('sample.png')
                expect(page.locator('#vSave')).to_have_text('Сохранено')
            page.reload()
            expect(page.locator('#vTracks')).to_contain_text('sample.png')
            # Use the exact worker, model and integrity checks from the signed APK.
            result = page.evaluate("""async raw=>{
              const pcm=raw?new Float32Array(Uint8Array.from(atob(raw),c=>c.charCodeAt(0)).buffer)
                     :new Float32Array(32000);
              const rows=await MangoSpeech382.recognize(pcm);
              return raw ? rows.some(row=>/[а-яё]/i.test(row.text)) : !rows.length
            }""", base64.b64encode(pcm.read_bytes()).decode() if pcm else None)
            assert result and 'video-vosk382.js' in requests and 'video-ru382.tar.gz' in requests
            page.evaluate('window.mangoBack375()')
            page.wait_for_function('window.closedStudio===true')
            assert not errors, errors
            print('PASS APK launch, widths, image picker, offline IndexedDB restore, isolation, project round trip, '
                  'native bridge simulation, worker + WASM,', 'Russian speech' if pcm else 'silence')
        finally:
            browser.close()


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('apk', type=Path)
    cli.add_argument('--pcm', type=Path, help='Optional local 16 kHz mono float32 LE Russian speech sample')
    cli.add_argument('--previous', type=Path, help='Optional signed 2.2 APK to seed the video draft before upgrade')
    args = cli.parse_args()
    with ExitStack() as stack:
        package = stack.enter_context(ZipFile(args.apk))
        previous = stack.enter_context(ZipFile(args.previous)) if args.previous else None
        test(package, args.pcm, previous)
