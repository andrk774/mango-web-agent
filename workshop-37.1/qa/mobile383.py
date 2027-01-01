"""Check the 2.3 APK center, Android bridge contract and optional real offline ASR in Chromium."""
import argparse
from pathlib import Path
import json
import os
from urllib.parse import urlsplit
from zipfile import ZipFile
from playwright.sync_api import sync_playwright, expect
from mobile375 import root, mail, mail_csp, studio_csp, letter, post

BRIDGE = r"""
window.MangoPost={
 selectProfile380:()=>true,
 openVideo:profile=>window.videoProfile=profile,
 request(n,raw){
  const {op,profile,key,catalog}=JSON.parse(raw);
  let response;
  if(op==='load')response={version:7,data:{
    nodes:[{id:'a'.repeat(32),label:'Кабинет'}],rows:[],acks:[],last:''}};
  else if(op==='partner383'){
    window.openedApp=key;
    response={error:'Не установлено'};
  }else if(op==='apk383'){
    window.sentCatalog=catalog;
    const base={id:'app.mango.post',version:'2.2.1',code:'17',signers:['0'.repeat(64)],
                permissions:['android.permission.CAMERA'],minSdk:29};
    response={candidate:{...base,version:'2.3',code:'18',permissions:['android.permission.CAMERA',
      '<img src=a onerror=alert(1)>']},installed:base,deviceSdk:34,size:1234,sha256:'a'.repeat(64),matched:!!catalog};
    if(window.mock==='cancel')response={cancelled:true};
    if(window.mock==='mismatch')response={error:'SHA-256 не совпадает'};
    if(window.mock==='other')response.candidate.signers=['b'.repeat(64)];
    if(window.mock==='delayed'){window.finishApk=()=>receive(n,response);return}
  }else throw Error('Unexpected operation '+op);
  queueMicrotask(()=>receive(n,response));
 }
};
"""


def run(apk, wav):
    errors, requested = [], []
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.environ.get("CHROMIUM","/usr/bin/chromium"),
                                    args=['--disable-background-networking'])
        page = browser.new_page(viewport={'width':360,'height':810},is_mobile=True,has_touch=True,
                                service_workers='block',locale='ru')
        page.set_default_timeout(8000)

        def serve(route):
            req = route.request
            name = urlsplit(req.url).path.lstrip('/')
            if req.method != 'GET' or req.url != post+name or name not in letter | {
                    "video-vosk382.js","video-ru382.tar.gz"}:
                errors.append('Unexpected request '+req.url[:80])
                return route.abort()
            requested.append(name)
            path = mail/'assets'/name
            if not path.is_file():
                path = root/'app'/name
            data = apk.read('assets/'+name) if apk else path.read_bytes()
            mime={'html':'text/html; charset=utf-8','js':'text/javascript; charset=utf-8',
                  'css':'text/css; charset=utf-8','gz':'application/gzip'}[name.split('.')[-1]]
            return route.fulfill(body=data,content_type=mime,headers={
                'Content-Security-Policy':studio_csp if name=='video-vosk382.js' else mail_csp,
                'Permissions-Policy':'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
                'X-Content-Type-Options':'nosniff','Cache-Control':'no-store'})
        page.context.route('**/*',serve)
        page.on('pageerror',lambda err:errors.append(str(err)))
        page.add_init_script(BRIDGE)
        page.goto(post+'index.html')
        expect(page.locator('#pc option')).to_have_count(2)
        center=page.locator('#center383')
        page.click('[data-area="center383"]')
        for width in (320,390,480):
            page.set_viewport_size({'width':width,'height':810})
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
        page.click('[data-service="messenger"]')
        expect(center.locator('.mc-message')).to_have_text('Не установлено')
        assert page.evaluate("openedApp")=='messenger'
        page.click('[data-service="atlas"]')
        assert page.evaluate("openedApp")=='atlas'
        page.click('[data-service="apk"]')
        result=page.locator('#apk383')
        expect(result).to_contain_text('Сертификаты подписантов совпадают')
        expect(result).to_contain_text('В файле более новая версия')
        expect(result).to_contain_text('<img src=a onerror=alert(1)>')
        expect(result.locator('img')).to_have_count(0)
        assert page.evaluate('back373()')
        expect(result).to_have_count(0)
        page.evaluate("window.mock='other'")
        page.click('[data-service="apk"]')
        expect(result).to_contain_text('различаются')
        result.locator('button').click()
        page.evaluate("window.mock='cancel'")
        page.click('[data-service="apk"]')
        expect(result).to_have_count(0)
        center.locator('.mc-nav').get_by_text('Обновления',exact=True).click()
        entry={'name':'Mango-2.3.apk','size':1234,'sha256':'a'*64}
        center.locator('input[accept=".json"]').set_input_files({
            'name':'mango-updates.json','mimeType':'application/json',
            'buffer':json.dumps({'format':'MangoUpdates/1','files':[entry]}).encode()})
        card=center.locator('.mc-package button')
        page.evaluate("window.mock='mismatch'")
        card.click()
        expect(center.locator('.mc-message')).to_contain_text('не совпадает')
        page.evaluate("window.mock='valid'")
        card.click()
        assert page.evaluate('sentCatalog')=={'size':entry['size'],'sha256':entry['sha256']}
        expect(result).to_contain_text('совпали с записью')
        result.locator('button').click()
        page.evaluate("window.mock='delayed'")
        card.click()
        page.select_option('#pc','a'*32)
        page.evaluate('finishApk()')
        expect(result).to_have_count(0)
        expect(center.locator('.mc-package')).to_have_count(0)
        center.locator('.mc-nav').get_by_text('Команды',exact=True).click()
        field=center.locator('input[aria-label="Команда"]')
        field.fill('открой видеомонтаж')
        assert page.evaluate("typeof videoProfile==='undefined'")
        center.get_by_text('Открыть · Видеомонтаж',exact=True).click()
        assert page.evaluate('videoProfile')=='a'*32
        assert 'video-ru382.tar.gz' not in requested
        if wav:
            center.locator('input[accept="audio/*"]').set_input_files(wav)
            expect(field).to_be_enabled(timeout=200000)
            assert field.input_value().strip(),center.locator('.mc-message').text_content()
            assert 'video-ru382.tar.gz' in requested
            print('PASS real Russian ASR with isolated worker policy',flush=True)
        field.fill('открой почту')
        center.get_by_text('Открыть · Почта',exact=True).click()
        expect(page.locator('#mail')).to_be_visible()
        assert not errors,errors
        browser.close()
        print('PASS center, offline voice nav, APK metadata and canceled/stale picker, verified catalog contract')


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('apk',nargs='?',type=Path)
    parser.add_argument('--wav',type=Path)
    args=parser.parse_args()
    if args.apk:
        with ZipFile(args.apk) as archive:
            run(archive,args.wav)
    else:
        run(None,args.wav)
