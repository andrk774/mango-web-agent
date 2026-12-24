"""Smoke test. Test-only loopback endpoint, no LAN enablement and no real phone."""
import sys
import os
import base64
import threading
from types import SimpleNamespace
from pathlib import Path
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from control28_test import send, allow_test, launch, host, lan
from playwright.sync_api import sync_playwright, expect

def main():
    home=Path(os.environ['D'])
    empty=SimpleNamespace(close=lambda:None)
    with patch.object(lan,'private',allow_test), patch.object(host,'interfaces',lambda:['127.0.0.1']),launch.server(0,empty,empty) as web:
        ctr=web.control28
        ctr.deck.binary=home/'test/Mango-Control-Deck/MangoControlDeck'
        assert ctr.deck.binary.is_file()
        assert not ctr.deck.summary()['running']
        threading.Thread(target=web.serve_forever,daemon=True).start()
        try:
            with sync_playwright() as pw:
                browser=pw.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--disable-dev-shm-usage'])
                page=browser.new_page(viewport={'width':1366,'height':900})
                page.set_default_timeout(8000)
                errors=[]
                outbound=[]
                page.on('pageerror',lambda e:errors.append(str(e)))
                page.on('console',lambda m:print(m.type,m.text[:140]) if m.type=='error' else None)
                page.on('request',lambda r:outbound.append(r.url) if not r.url.startswith('http://'+web.authority) else None)
                page.goto('http://'+web.authority+host.BASE)
                ui=lambda k:page.locator('#'+k)
                expect(ui('primary')).to_be_enabled()
                ui('primary').click()
                try:
                    expect(page.locator('#pills button')).to_have_count(6,timeout=30500)
                except Exception:
                    print(ctr.deck.summary(),ui('alert').inner_text())
                    raise
                expect(ui('primary')).to_be_enabled()
                print('Desktop launched, 6 pages')
                ui('machine').evaluate("el=>el.textContent='Mango PC'")
                page.mouse.move(5,5)
                page.screenshot(path=str(home/'Panel.png'),full_page=True)
                for w in [320,390,1024,1366]:
                    page.set_viewport_size({'width':w,'height':850})
                    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),w
                ui('screenTab').click()
                def invite():
                    ui('primary').click()
                    page.locator('button[value=yes]').click()
                    expect(ui('qr')).to_be_visible()
                    page.wait_for_function("document.getElementById('qr').naturalWidth>0")
                invite()
                ui('stop').click()
                expect(ui('primary')).to_be_visible()
                assert ctr.bridge.receiver is None
                invite()
                r=ctr.bridge.engine.room
                receiver=ctr.bridge.receiver
                status, data=send(receiver,dict(token=r.invite,code='492110',op='join'))
                assert status==200
                def poll(**kw):
                    return send(receiver,dict(token=data['token'],op='poll',manual=True,source='screen',ready=True,control=False,actions=True,apps=True,**kw))
                assert poll()[1]['state']=='ready'
                ui('digits').fill('492110')
                page.locator('#accept button').click()
                expect(ui('stage')).to_be_visible()
                frame=base64.b64encode(ui('home').screenshot(type='jpeg')).decode()
                assert poll(frame=frame)[1]['state']=='live'
                expect(ui('shot')).to_be_visible()
                page.wait_for_function("document.getElementById('shot').naturalWidth>0")
                ui('stop').click()
                expect(ui('primary')).to_be_visible()
                assert not ctr.bridge.receiver and not errors and not outbound,(errors,outbound)
                print('Responsive UI, QR, cancel, rejoin, live JPEG, stop, no external UI requests')
                browser.close()
        finally:
            web.shutdown()
            if ctr.deck.child is not None:
                ctr.deck.child.terminate()
                ctr.deck.child.wait(timeout=8)
if __name__=='__main__':main()
