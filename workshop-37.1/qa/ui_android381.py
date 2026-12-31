"""Offline mail-to-Guard flow in Chromium. Native picker and AV are local test doubles."""
import base64
from io import BytesIO
from pathlib import Path
import os
import sys
from zipfile import ZIP_DEFLATED, ZipFile
from playwright.sync_api import sync_playwright, expect

BASE = "https://post.mango.invalid/"
WORD = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
BRIDGE = r"""
{
 const node='a'.repeat(32);
 window.operations=[];
 window.exports381=[];
 window.scans=0;
 window.saveResult=1;
 window.MangoPost={
  request(i,s){
   operations.push(JSON.parse(s).op);
   const data={last:'',nodes:[{id:node,label:'Проект'}],rows:[],acks:[]};
   setTimeout(()=>receive(i,{version:3,data}),1)
  },
  avBegin(id,size){window.avInput={id,size,body:''};return true},
  avChunk(id,part){if(id!==avInput.id)return false;avInput.body+=atob(part);return true},
  avRun(id,action){
   const result={engine:'ClamAV',ready:true,full:false,databases:['daily.cvd'],reason:'Тест',version:'1.5.5'};
   if(action==='scan'){
    if(id!==avInput.id||avInput.body.length!==avInput.size)return false;
    scans++;result.level='info';result.reasons=['Тест · OK']
   }
   setTimeout(()=>MangoAV377.receive(id,result),2);
   return true
  },
  guardStart(name,size){window.transfer={name,size,bytes:''};return true},
  guardChunk(b64){transfer.bytes+=atob(b64);return true},
  guardFinish(){
   if(transfer.bytes.length!==transfer.size)return false;
   if(saveResult===1)exports381.push({name:transfer.name,b64:btoa(transfer.bytes)});
   setTimeout(()=>guardExportDone376(saveResult),0);
   return true
  },
  guardAbort(){window.transfer=null}
 };
}
"""


def sample_docx():
    stream = BytesIO()
    with ZipFile(stream, "w", ZIP_DEFLATED) as out:
        out.writestr("[Content_Types].xml", """<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>""")
        out.writestr("_rels/.rels", """<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>""")
        out.writestr("word/document.xml", """<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:body><w:p><w:r><w:t>Протокол мая</w:t></w:r></w:p></w:body></w:document>""")
    return stream.getvalue()


def exercise(files, browser):
    page = browser.new_page(viewport={"width": 320, "height": 680}, has_touch=True, is_mobile=True,
                            locale="ru-RU", service_workers="block", device_scale_factor=2)
    page.set_default_timeout(8000)
    errors = []

    def serve(route):
        url = route.request.url
        if not url.startswith(BASE):
            errors.append(url)
            return route.abort()
        name = url[len(BASE):]
        mime = dict(html="text/html", js="text/javascript", css="text/css")[name.rsplit(".", 1)[1]]
        route.fulfill(body=files.read("assets/" + name), content_type=mime + "; charset=utf-8")

    def choose():
        with page.expect_file_chooser() as event:
            page.click("#checkAttachment381")
        assert not event.value.is_multiple()
        return event.value

    def idle():
        page.wait_for_selector("#guard376:not([hidden]):not([aria-busy]) [data-g=scan]")

    def action(key):
        page.click(f"#guard376 [data-g={key}]")
        idle()

    page.route("**/*", serve)
    page.add_init_script(BRIDGE)
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("dialog", lambda d: d.accept())
    page.goto(BASE + "index.html")
    page.wait_for_selector("#rows:not(:empty)")
    for width in [320, 390, 470]:
        page.set_viewport_size({"width": width, "height": 680})
        assert page.evaluate("""()=>{
            const [a,b]=[...document.querySelectorAll('.mail-actions381 button')];
            const left=a.getBoundingClientRect(),right=b.getBoundingClientRect();
            return left.left>=0&&left.right<right.left&&right.right<=innerWidth&&left.bottom<=innerHeight
                   &&document.documentElement.scrollWidth<=innerWidth
        }""")
    page.set_viewport_size({"width": 412, "height": 915})
    choose().set_files([])
    expect(page.locator("#guard376")).to_be_hidden()
    sample = {"name": "План.docx", "mimeType": WORD, "buffer": sample_docx()}
    stale = choose()
    page.select_option("#pc", "a"*32)
    stale.set_files(sample)
    expect(page.locator("#exportNotice")).to_contain_text("выберите файл заново")
    assert page.evaluate("scans===0")
    page.select_option("#pc", "")
    # Desktop also uses the same transfer outside the Guard panel, where the owner is null.
    # A round trip between profiles during the first chunk cannot resume a stale export.
    assert page.evaluate("""async()=>{
        const saved=saveGuard376('Mango-Backup-test.bin',new Blob(['copy']));
        selected='a'.repeat(32);render();
        selected='';render();
        try{await saved;return false}catch{}
        return !window.transfer && exports381.length===0
    }""")
    choose().set_files(sample)
    idle()
    expect(page.locator(".g-pane")).to_contain_text("План.docx")
    assert page.evaluate("scans===1 && document.querySelector('#attachment381').value===''")
    assert page.evaluate("btoa(avInput.body)") == base64.b64encode(sample["buffer"]).decode()
    assert page.evaluate("""async()=>{
        const bad=[
            ['Mango-Document.txt',new Blob(['test'],{type:'image/png'})],
            ['Mango-Document-Report.txt',new Blob([new Uint8Array(1048577)],{type:'text/plain'})],
            ['Mango-Document.docx',new Blob(['test'],{type:'text/plain'})]
        ];
        for(const [name,blob] of bad){
            try{await saveGuard376(name,blob);return false}catch{}
        }
        return exports381.length===0
    }""")
    shots = os.getenv("MANGO_SHOTS")
    if shots:
        Path(shots).mkdir(parents=True, exist_ok=True)
        page.locator("#guard376").evaluate("el=>el.scrollTop=0")
        page.screenshot(path=Path(shots)/"android381-overview.png", animations="disabled")
    # A cancelled system dialog must leave a second export possible.
    page.click("[data-g=docPreview381] summary")
    expect(page.locator("[data-g=docPreview381] pre")).to_contain_text("Протокол мая")
    if shots:
        card = page.locator(".g-card").filter(has=page.locator(".g-office381"))
        card.screenshot(path=Path(shots)/"android381-document.png", animations="disabled")
    page.evaluate("saveResult=0")
    action("docText381")
    assert page.evaluate("exports381.length===0")
    page.evaluate("saveResult=1")
    for key in ("docText381", "docWord381", "docReport381"):
        action(key)
    exports = {f["name"]: base64.b64decode(f["b64"]) for f in page.evaluate("exports381")}
    assert "Протокол мая" in exports["Mango-Document.txt"].decode("utf-8")
    assert exports["Mango-Document-Report.txt"].decode("utf-8").strip()
    with ZipFile(BytesIO(exports["Mango-Document.docx"])) as recreated:
        assert "Протокол мая" in recreated.read("word/document.xml").decode("utf-8")
    action("isolate")
    page.click("[data-g=close]")
    expect(page.locator("#guard376")).to_be_hidden()
    choose().set_files(sample)
    idle()
    expect(page.locator(".g-pane")).to_contain_text("карантине")
    expect(page.locator("[data-g=docText381], [data-g=docWord381], [data-g=docPreview381]")).to_have_count(0)
    assert page.evaluate("scans===2 && exports381.length===3")
    page.click("[data-g=close]")
    expect(page.locator("#guard376")).to_be_hidden()
    assert page.evaluate("operations.length===1&&operations[0]==='load'&&state.rows.length===0")
    assert not errors, errors
    page.close()
    print("PASS attachment choice, cancellation, profile switch, local scan, document exports, quarantine, no mail or network writes")


if __name__ == "__main__":
    with ZipFile(sys.argv[1]) as apk, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium"),
                                     args=["--disable-background-networking"])
        exercise(apk, browser)
        browser.close()
