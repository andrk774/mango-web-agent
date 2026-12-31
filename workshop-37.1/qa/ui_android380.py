"""Playwright + packaged UI with synthetic QR, mailbox and native callbacks. No LAN."""
import os
import sys
from zipfile import ZipFile

from playwright.sync_api import expect, sync_playwright

BASE = "https://post.mango.invalid/"
NODE = "a" * 32
QR = "mangobridge://hub/192.168.4.9/4980/" + "0"*64 + "/" + "B"*43
SHIM = r"""
{
 const node='a'.repeat(32);
 let box={nodes:[{id:node,label:'Профиль'}],rows:[{id:'draft',title:'Тест',kind:'draft',body:'Сохранено'}],acks:[],last:''};
 window.profilesSeen=[];
 window.pairs=0;
 window.writes=0;
 window.MangoPost={
  validPair380(s){return s.startsWith('mangobridge://hub/192.168.4.9/4980/')},
  selectProfile380(id){profilesSeen.push(id);return id==='local'||id===node},
  request(i,s){
   const req=JSON.parse(s);
   let result={};
   if(req.op==='load')result={version:3,data:structuredClone(box)};
   else if(req.op==='save'){
    box=req.data;
    result={version:3+(++writes)}
   }else if(req.op==='security380'){
    window.pending380=i;
    return
   }else if(req.op==='join'&&req.approved===true){
    pairs++;
    result={label:'Офис'}
   }else if(req.op==='status')result={rights:{mail:true},generation:{mail:1}};
   else if(req.op==='exchange'){
    if(req.probe)result={node,profile:'test',account:'Офис'};
    else result={node,ack:[],items:req.ack.length?[]:[{id:'c'.repeat(32),title:'Заметка',sender:'Офис',room:'',
       body:'<План> на четверг',at:'2026-05-07T14:00:00+00:00',extra:8}]};
   }else if(req.op!=='leave')throw Error('Unexpected operation '+req.op);
   setTimeout(()=>receive(i,result),1)
  }
 };
}
"""


def exercise(apk):
    with ZipFile(apk) as files, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium"),
                                     args=["--disable-background-networking"])
        page = browser.new_page(viewport={"width": 320, "height": 690}, has_touch=True, is_mobile=True,
                                locale="ru-RU", service_workers="block")
        page.set_default_timeout(4500)
        errors, questions = [], []
        approve = False

        def serve(route):
            url = route.request.url
            if not url.startswith(BASE):
                errors.append(url)
                return route.abort()
            name = url[len(BASE):]
            mime = dict(html="text/html", js="text/javascript", css="text/css")[name.rsplit(".", 1)[1]]
            route.fulfill(body=files.read("assets/" + name), content_type=mime + "; charset=utf-8")

        def confirm(dialog):
            questions.append(dialog.message)
            if approve:
                dialog.accept()
            else:
                dialog.dismiss()

        page.route("**/*", serve)
        page.on("dialog", confirm)
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.add_init_script(SHIM)
        page.goto(BASE + "index.html")
        expect(page.locator("#rows")).to_contain_text("Сохранено")
        assert page.evaluate("profilesSeen") == ["local"]
        page.evaluate("""() => {
            window.late=native('security380',{profile:'local',request:{action:'status'}})
                .then(()=>false,e=>e.message==='Профиль изменился');
        }""")
        page.select_option("#pc", NODE)
        page.select_option("#pc", "")
        assert page.evaluate("profilesSeen") == ["local", NODE, "local"]
        assert page.evaluate("()=>{receive(pending380,{checks:[]});return late}")
        page.evaluate("v=>scanned(v)", QR.replace("192.168.4.9", "203.0.113.20"))
        expect(page.locator("#error")).to_contain_text("Проверьте код")
        assert not questions
        page.evaluate("v=>scanned(v)", QR)
        assert len(questions) == 1 and "192.168.4.9:4980" in questions[0] and "B"*43 not in questions[0]
        assert page.input_value("#qr") == "" and page.evaluate("[pairs,writes]") == [0, 0]
        approve = True
        page.evaluate("v=>scanned(v)", QR)
        expect(page.locator("#status")).to_contain_text("На связи")
        expect(page.locator("#rows")).to_contain_text("<План> на четверг")
        assert page.evaluate("pairs===1 && state.rows[0].node===selected && !('extra' in state.rows[0])")
        assert page.evaluate("""()=>{
            const msg=state.rows[0];
            try{mailBatch380({ack:[],items:[msg,msg]},[]);return false}catch{}
            try{mailBatch380({ack:[msg.id],items:[]},[]);return false}catch{}
            return mailBatch380({ack:[msg.id],items:[]},[msg]).length===0
        }""")
        page.click("#leave")
        page.select_option("#pc", "")
        expect(page.locator("#rows")).to_contain_text("Сохранено")
        # Changing accounts must survive a restart without modifying the mailbox.
        page.select_option("#pc", NODE)
        page.reload()
        expect(page.locator("#pc")).to_have_value(NODE)
        assert page.evaluate("profilesSeen") == [NODE]
        page.select_option("#pc", "")
        page.reload()
        expect(page.locator("#rows")).to_contain_text("Сохранено")
        assert page.evaluate("writes") == 0
        page.click("#new")
        page.fill("#subject", "План")
        page.fill("#body", "Сохранить")
        page.fill("#room", "Совет\u202e")
        page.click("#save")
        expect(page.locator("#composeError")).to_contain_text("Уберите управляющие")
        assert page.evaluate("writes") == 0
        page.fill("#room", "Совет")
        page.click("#save")
        expect(page.locator("#compose")).to_be_hidden()
        assert page.evaluate("writes===1 && state.rows[0].room==='Совет'")
        assert not errors, errors
        browser.close()
        print("PASS QR validation, cancel/approve, same-profile callback expiry, receipt checks, preserved local draft")


if __name__ == "__main__":
    exercise(sys.argv[1])
