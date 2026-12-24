"""Two real Chromium profiles and a temporary local server, isolated fake Telegram."""
import tempfile
from concurrent.futures import ThreadPoolExecutor
import threading
from pathlib import Path
from desk20_ui import sync_playwright, expect, portable, make, out, errors
from sync21_test import Channel,configured


def run(browser):
    with tempfile.TemporaryDirectory() as tmp:
        svc=configured(Path(tmp))
        tg=Channel()
        with portable(0,sync=svc) as app,ThreadPoolExecutor(1) as worker:
            threading.Thread(target=app.serve_forever,daemon=True).start()
            try:
                url='http://'+app.authority+'/'
                outgoing=[]
                p=make(browser)
                p.on('request',lambda req: outgoing.append(req.url) if req.url.startswith('http') else None)
                p.goto(url)
                panel=p.locator('#desktop20')
                panel.locator('.vaultLink').click()
                def count(n,timeout=7000):
                    expect(panel.locator('#vaultStats')).to_contain_text('Файлов · '+str(n)+' ·',timeout=timeout)
                def add(name,data):
                    panel.locator('#vPicker').set_input_files(dict(name=name,buffer=data,mimeType='text/plain'))
                def wait_queue():
                    for _ in range(100):
                        if svc.db.status()['pending']:
                            return
                        p.wait_for_timeout(100)
                    raise AssertionError('not queued')
                count(0)
                add('План.txt',b'first')
                count(1)
                assert not svc.db.inventory()
                panel.locator('#syncOn').click()
                wait_queue()
                worker.submit(tg.run,svc).result(timeout=10)
                assert tg.writes[0].body==b'first'
                assert tg.writes[0].file.name=='План.txt'
                print('PASS opted in, uploaded existing file',flush=True)
                tg.add('Фото с телефона.txt',b'phone')
                worker.submit(tg.run,svc).result(timeout=10)
                count(2,18000)
                panel.locator('[data-view]').first.click()
                expect(panel.locator('#reader')).to_contain_text('phone')
                panel.locator('#dismiss').click()
                assert not svc.db.status()['pending']
                add('План.txt',b'second')
                count(3)
                wait_queue()
                worker.submit(tg.run,svc).result(timeout=10)
                assert len(tg.writes)==2 and tg.writes[-1].body==b'second'
                tg.add('План.txt',b'third')
                worker.submit(tg.run,svc).result(timeout=10)
                count(4,18000)
                expect(panel.locator('#vList')).to_contain_text('План (3).txt')
                p.screenshot(path=out/'Telegram-sync-test.png',full_page=True)
                print('PASS background pull, push, conflict, no loops',flush=True)
                panel.locator('#syncOff').click()
                expect(panel.locator('#syncOn')).to_be_visible()
                add('Очередь.txt',b'offline')
                count(5)
                assert not svc.db.status()['enabled'] and not svc.db.status()['pending']
                panel.locator('#syncOn').click()
                wait_queue()
                worker.submit(tg.run,svc).result(timeout=10)
                assert len(tg.writes)==3
                panel.locator('#vFilter').fill('телефон')
                panel.locator('#vAll').click()
                panel.locator('#vDelete').click()
                count(4)
                p.reload()
                panel.locator('.vaultLink').click()
                count(4)
                expect(panel.locator('#syncOff')).to_be_visible()
                p.wait_for_timeout(700)
                count(4)
                assert len(tg.posts)==5
                assert all(u.startswith(url) for u in outgoing)
                p.close()
                other=make(browser)
                other.goto(url)
                desk=other.locator('#desktop20')
                desk.locator('.vaultLink').click()
                expect(desk.locator('#syncOn')).to_be_visible()
                expect(desk.locator('#vaultStats')).to_contain_text('Файлов · 0')
                desk.locator('#syncOn').click()
                expect(desk.locator('#vaultStats')).to_contain_text('Файлов · 5')
                assert not svc.db.status()['pending']
                other.close()
                print('PASS pause, restart, local delete, second profile opt-in and restore',flush=True)
            finally:
                app.shutdown()


if __name__=='__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path='/usr/bin/chromium')
        run(browser)
        browser.close()
    assert not errors,errors

