"""Smoke test in an isolated HOME. Wi-Fi tests only use the loopback-only test binary."""
import sys, os, time, subprocess, tempfile, json, socket, ssl, hashlib, base64
from pathlib import Path
from urllib.parse import urlparse, parse_qs
from urllib.request import Request, build_opener, ProxyHandler, HTTPSHandler
from urllib.error import HTTPError, URLError
from playwright.sync_api import sync_playwright
d=Path(os.environ['D'])
trial='--loopback' in sys.argv
bin=d/('trialrun' if trial else 'linux')
target=bin/'MangoControlDeck'
profile=Path(tempfile.mkdtemp(dir=d))
env={'HOME':str(profile),'XDG_CONFIG_HOME':str(profile),'XDG_DATA_HOME':str(profile/'data'),'TMPDIR':str(d/'tmp'),'PATH':'/usr/bin:/bin','LANG':'C.UTF-8','DOTNET_CLI_TELEMETRY_OPTOUT':'1','DOTNET_BUNDLE_EXTRACT_BASE_DIR':str(profile/'runtime')}
port=19384 if trial else 19394
addr='http://127.0.0.1:'+str(port)
wifi='https://127.0.0.1:'+str(port+2)
def api(path,body=None,headers={},base=addr,expected=(200,)):
    opener=build_opener(ProxyHandler({}),HTTPSHandler(context=ssl._create_unverified_context()))
    if isinstance(body,dict):
        body=json.dumps(body).encode()
        headers=dict(headers,**{'Content-Type':'application/json'})
    try:
        response=opener.open(Request(base+path,data=body,headers=headers),timeout=5)
    except HTTPError as err: response=err
    assert response.status in expected,(path,response.status)
    data=response.read()
    if not data or response.status>=400:return {}
    if 'json' not in response.headers.get('Content-Type',''):return data
    return json.loads(data)
def change(name,version=None,expected=(200,)):
    return api('/api/mango/'+name,b'',{'X-Mango-Deck':'1','X-Config-Version':version or api('/api/mango')['version']},expected=expected)
def run():
    cfg=json.loads((bin/'config.default.linux.json').read_text())
    assert not cfg['lan']['enabled'] and cfg['ping']['host']=='' and not cfg['updates']['auto']
    if trial:
        cfg['lan'].update(enabled=True,port=port+2,extraHosts=['192.168.57.2'])
        (profile/'MangoControlDeck').mkdir()
        (profile/'MangoControlDeck/config.json').write_text(json.dumps(cfg))
    log=profile/'log'
    p=subprocess.Popen([target,'--port',str(port)],cwd=bin,env=env,stdout=log.open('wb'),stderr=subprocess.STDOUT)
    try:
        for _ in range(100):
            if p.poll()!=None:
                print(log.read_text()[-1300:]);raise RuntimeError('failed to start')
            try: status=api('/api/mango');break
            except (URLError,ConnectionError):time.sleep(.15)
        else:raise TimeoutError('agent')
        assert len(status['pages'])==6 and not status['external']
        print('Pages:',[(i['id'],len(i['widgets'])) for i in status['pages']],flush=True)
        assert api('/api/lan')['active']==trial
        assert not api('/api/settings')['updates']['auto']
        assert b'Mango Control Deck' in api('/deck')
        api('/api/mango/enable',b'',expected=(400,403))
        api('/api/mango/enable',b'',{'Origin':'https://invalid.example','X-Mango-Deck':'1','X-Config-Version':status['version']},expected=(400,403))
        assert not api('/api/settings')['cameras']['desktop']
        if trial:
            api('/api/mango',base=wifi,expected=(401,403,404))
            api('/api/config',base=wifi,expected=(401,403))
            old=api('/api/pair/start',b'')
            api('/api/pair/cancel?attempt='+str(old['attempt']),b'')
            def claim(data,expected):
                url=urlparse(data['link'])
                assert url.scheme=='mangodeck' and url.netloc=='pair'
                q=parse_qs(url.query)
                fp=q['fp'][0]
                assert str(q['port'][0])==str(port+2) and fp[:8].upper()==data['check'].replace(' ','')
                assert hashlib.sha256(ssl.PEM_cert_to_DER_cert(ssl.get_server_certificate(('127.0.0.1',port+2)))).hexdigest().lower()==fp.lower()
                return api('/api/pair/claim',{'code':q['c'][0]},base=wifi,expected=expected)
            claim(old,(403,))
            code=api('/api/pair/start',b'')
            reply=claim(code,(200,))
            claim(code,(403,))
            hdr={'Authorization':'Bearer '+reply['token'],'X-PhoneBox-Device':'abc123def456'}
            api('/api/config',headers={**hdr,'X-PhoneBox-Device':'bad-id'},base=wifi,expected=(403,))
            assert len(api('/api/config',headers=hdr,base=wifi)['config']['pages'])==6
            api('/api/mango',headers=hdr,base=wifi,expected=(401,403,404))
            api('/api/settings',headers=hdr,base=wifi,expected=(401,403,404))
            change('rotate')
            api('/api/config',headers=hdr,base=wifi,expected=(401,403))
            print('Pairing: fingerprint, cancel, replay, phone visibility, revocation OK')
        with sync_playwright() as pw:
            browser=pw.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--disable-background-networking','--disable-dev-shm-usage'])
            page=browser.new_page(viewport=dict(width=1440,height=960))
            page.set_default_timeout(12000)
            errors=[]
            page.on('pageerror',lambda err:errors.append(str(err)[:120]))
            page.route('**/*',lambda route: route.continue_() if route.request.url.startswith(addr+'/') else route.abort())
            page.goto(addr+'/deck')
            page.wait_for_timeout(800)
            print('UI:',page.locator('body').inner_text()[:175],errors,flush=True)
            assert page.locator('#pages button').count()==6
            page.locator('#pages button').nth(1).click()
            assert page.locator('#layout .tile').count()==2
            page.locator('#prev').click()
            assert page.locator('#panelTitle').inner_text()=='Пульт'
            if not trial:
                page.locator('#machine').evaluate("(e)=>e.textContent='Mango PC'")
                page.screenshot(path=str(d/'sample.png'),full_page=True)
            for w in (1080,800,390,350):
                page.set_viewport_size({'width':w,'height':780})
                assert page.evaluate('document.documentElement.scrollWidth<=window.innerWidth'), w
            page.set_viewport_size({'width':1280,'height':910})
            page.locator('[data-mode="usb"]').click()
            assert 'Настроить' in page.locator('#connect').inner_text()
            page.locator('[data-mode="pair"]').click()
            page.locator('#connect').click()
            if trial:
                page.locator('#qrBox').wait_for()
                page.wait_for_function("document.querySelector('#qr').naturalWidth>0")
                page.locator('#qr').screenshot(path=str(d/'tempqr.png'))
                page.locator('#cancel').click()
                page.locator('#qrBox').wait_for(state='hidden')
                page.locator('[data-mode="browsers"]').click()
                page.locator('#connect').click()
                page.locator('#yes').click()
                page.locator('#qrBox').wait_for()
                assert page.locator('#check').inner_text()
                page.locator('#cancel').click()
                page.locator('#qrBox').wait_for(state='hidden')
            else:
                page.locator('#ask').wait_for()
                page.keyboard.press('Escape')
                assert not api('/api/lan')['configured']
            page.goto(addr+'/#pages')
            page.wait_for_timeout(1800)
            print('Editor:',page.locator('body').inner_text()[:140],errors[:4],flush=True)
            assert 'Пульт' in page.locator('body').inner_text()
            page.goto(addr+'/#s/system/wifi')
            page.wait_for_timeout(600)
            print('Wi-Fi settings visible:',page.locator('#lanPair').is_visible())
            page.goto(addr+'/panel/?preview=1')
            page.wait_for_timeout(1000)
            print('Panel loaded:',page.title(),'errors',errors[:5])
            browser.close()
            assert not errors
        if not trial:
            change('enable')
            assert api('/api/lan')['restartNeeded']
            change('enable',status['version'],(409,))
            change('disable')
            assert not api('/api/lan')['restartNeeded']
        print('PASS',flush=True)
    finally:
        if p.poll()==None:p.terminate()
        try:p.wait(timeout=6)
        except subprocess.TimeoutExpired:p.kill();p.wait()
if __name__=='__main__':run()
