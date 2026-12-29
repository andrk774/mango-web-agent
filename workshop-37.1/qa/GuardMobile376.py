"""Exercise the Post integration with a stubbed Android bridge. Run from workshop-37.1."""
import os
from pathlib import Path
import sys
from zipfile import ZipFile
from playwright.sync_api import expect, sync_playwright

root = Path(__file__).resolve().parents[1]
mobile = root / "Source/mango-mail/assets"
host = "https://post.mango.invalid/"

def run():
    with sync_playwright() as pw:
        apk = ZipFile(sys.argv[1]) if len(sys.argv) > 1 else None
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM","/usr/bin/chromium"))
        p = browser.new_page(viewport={"width":320,"height":741},is_mobile=True,has_touch=True)
        p.set_default_timeout(5000)
        errors=[]
        p.on("pageerror",lambda e:errors.append(str(e)))
        def serve(r):
            url=r.request.url
            if not url.startswith(host):
                errors.append("Unexpected request");return r.abort()
            name=url[len(host):]
            mime={"js":"text/javascript","html":"text/html","css":"text/css"}[name.rsplit(".",1)[1]]
            if apk:
                data=apk.read("assets/"+name)
            else:
                source=mobile/name if (mobile/name).is_file() else root/"app"/name
                data=source.read_bytes() if source.is_file() else b""
            r.fulfill(body=data, content_type=mime+"; charset=utf-8")
        p.route("**/*",serve)
        p.add_init_script("""{
            window.guardCalls=[];
            window.exportMode=1;
            window.MangoPost={
              request(i,s){if(JSON.parse(s).op==='load')setTimeout(()=>receive(i,{version:8,data:{
                last:'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',nodes:[{id:'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',label:'My profile'}],acks:[],rows:[
                  {id:'one',node:'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',kind:'in',title:'Скидка',body:'Перейдите по ссылке https://example.org'}
                ]
              }}),5)},
              avBegin(id,size){window.avInput={id,size,body:''};return true},
              avChunk(id,data){if(id!==avInput.id)return false;avInput.body+=atob(data);return true},
              avRun(id,op){
                const s={engine:'ClamAV',ready:true,full:false,databases:['daily.cvd','mango377.ndb'],
                         reason:'Тест интерфейса · базовый набор',version:'1.5.5'};
                let result=s;
                if(op==='install')result={cancelled:true};
                if(op==='scan'){
                  if(id!==avInput.id||avInput.body.length!==avInput.size)return false;
                  const test=avInput.body.includes('MANGO-CLAMAV-SELFTEST');
                  result={...s,level:test?'high':'info',reasons:[test?'Mango.Test.Offline-377':'ClamAV · OK']};
                }
                setTimeout(()=>MangoAV377.receive(id,result),2);
                return true;
              },
              guardStart(name,size){guardCalls.push([name,size]);return true},
              guardChunk(data){guardCalls.push(atob(data).length);return exportMode!==-2},
              guardFinish(){setTimeout(()=>window.guardExportDone376(exportMode),0);return true},
              guardAbort(){guardCalls.push('aborted')},
              permissions(){return JSON.stringify([{label:'Камера',packageName:'example.camera',
               requested:['android.permission.CAMERA','android.permission.READ_SMS'],
               granted:['android.permission.CAMERA']}])}
            };
        }""")
        try:
            p.goto(host+"index.html")
            p.wait_for_selector("#rows article")
            p.on("dialog", lambda dialog: dialog.accept())
            def idle():
                p.wait_for_selector("#guard376:not([hidden]):not([aria-busy]) [data-g=scan]")
            def go(name):
                p.click(f"#guard376 [data-g={name}]")
                idle()
            for width in (320,390,464):
                p.set_viewport_size({"width":width,"height":780})
                assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
            p.click("#openGuard")
            idle()
            for width in (320,360,390,464,700):
                p.set_viewport_size({"width":width,"height":840})
                assert p.locator("#guard376").evaluate("g=>g.scrollWidth<=g.clientWidth+1"),width
            p.set_viewport_size({"width":390,"height":864})
            def shot(name):
                if os.environ.get("MANGO_SHOTS"):
                    p.evaluate('document.getElementById("guard376").scrollTop=0')
                    p.screenshot(path=Path(os.environ['MANGO_SHOTS'])/(name+'.png'))
            shot("GuardMobile")
            go("avDetails")
            go("avTest")
            expect(p.locator(".g-msg")).to_contain_text("прошла успешно")
            go("avInstall")
            expect(p.locator(".g-msg")).to_contain_text("отменён")
            go("scan")
            p.set_input_files("[data-g=files]",dict(name="blocks.txt",mimeType="text/plain",buffer=b"a"*120034))
            idle()
            assert p.evaluate("avInput.body.length===120034")
            expect(p.locator(".g-report")).to_contain_text("ClamAV · OK")
            go("apps")
            go("permissions")
            expect(p.locator("#guard376 summary")).to_contain_text("Камера")
            p.click("#guard376 summary")
            expect(p.locator("#guard376")).to_contain_text("Выдано")
            expect(p.locator("#guard376")).to_contain_text("Запрошено")
            shot("Permissions")
            go("appsExport")
            assert p.evaluate("guardCalls[0][0]")=="Mango-Android.json"
            assert p.evaluate("back373()")
            expect(p.locator("#guard376")).to_be_hidden()
            p.click("#rows [data-guard-message]")
            idle()
            assert p.input_value("[data-g=message]")=="Скидка\nПерейдите по ссылке https://example.org"
            p.set_input_files("[data-g=files]",dict(name="one.txt",mimeType="text/plain",buffer=b"test"))
            idle()
            go("isolate")
            go("restore")
            assert p.evaluate("guardCalls.at(-2)[0].endsWith('.bin') && guardCalls.at(-1)===4")
            go("projects")
            p.set_input_files("[data-g=backupFiles]",dict(name="project.txt",mimeType="text/plain",buffer=b"files"))
            idle()
            go("restore")
            assert p.evaluate("guardCalls.at(-2)[0].endsWith('.zip')")
            p.evaluate("selected='';render()")
            expect(p.locator("#guard376")).to_be_hidden()
            p.click("#openGuard")
            idle()
            go("vault")
            expect(p.locator("[data-g=restore]")).to_have_count(0)
            assert p.evaluate("back373()")
            p.select_option("#pc","a"*32)
            p.click("#openGuard")
            idle()
            go("vault")
            expect(p.locator("[data-g=restore]")).to_have_count(1)
            p.reload()
            p.wait_for_selector("#rows article")
            p.click("#openGuard")
            idle()
            go("vault")
            go("restore")
            assert p.evaluate("guardCalls.at(-1)===4")
            p.evaluate("guardCalls.length=0")
            assert p.evaluate("saveGuard376('test.bin',new Blob([new Uint8Array(98305)]))")
            assert p.evaluate("guardCalls")==[['test.bin',98305],98304,1]
            assert p.evaluate("exportMode=0;saveGuard376('empty.bin',new Blob())") is False
            for code in [-1,-2]:
                assert p.evaluate("code=>{exportMode=code;return saveGuard376('x.bin',new Blob(['a'])).then(()=>false,()=>true)}",code)
            assert p.evaluate("guardCalls.includes('aborted')")
            assert p.evaluate("saveGuard376('x.bin',new Blob([new Uint8Array(33554433)])).then(()=>false,()=>true)")
            assert not errors,errors
            print("PASS mobile Guard entry, message, permissions, quarantine, backup, profile isolation, back, multi-block export, cancel, offline")
        finally:
            if apk:apk.close()
            browser.close()

if __name__=="__main__":run()
