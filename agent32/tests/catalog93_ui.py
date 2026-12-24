"""Open every built-in from a clean database with both large and small viewports."""
from pathlib import Path
import os, socket, subprocess, sys, tempfile, time, json
from playwright.sync_api import sync_playwright

with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
    port=3059
    with socket.socket() as s:
        assert s.connect_ex(('127.0.0.1',port))!=0
    url=f'http://127.0.0.1:{port}/agent/'
    proc=subprocess.Popen([sys.executable,'run.py'],env={**os.environ,'MANGO_DB':str(Path(tmp)/'test.sqlite'),
                           'MANGO_PORT':str(port),'MANGO_WORKERS':'[]'})
    try:
        for _ in range(180):
            assert proc.poll() is None
            with socket.socket() as s:
                if not s.connect_ex(('127.0.0.1',port)):break
            time.sleep(.2)
        browser=pw.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--enable-unsafe-swiftshader'])
        ctx=browser.new_context(accept_downloads=False)
        data=ctx.request.get(url+'api/plugins',headers={'X-Mango':'1'}).json()['items']
        assert len(data)==len({v['id'] for v in data})==36
        failures=[]
        for v in data:
            if sys.argv[1:] and v['id'] not in sys.argv[1:]:continue
            for w in (1366,360):
                errors=[]
                p=ctx.new_page()
                p.set_viewport_size({'width':w,'height':850})
                p.on('pageerror',lambda e:errors.append(str(e)[:100]))
                p.on('response',lambda r:errors.append(str(r.status)+' '+r.url[:120]) if r.status>=400 else None)
                p.set_default_timeout(12500)
                try:
                    p.goto(url+'#plugins/'+v['id'])
                    p.wait_for_function("""target => target ? mode===target && !!document.querySelector('#main button') :
                         !!document.querySelector('#p6tool > *')""",arg=v.get('shortcut'))
                    p.wait_for_timeout(350)
                    if not p.evaluate('document.documentElement.scrollWidth<=innerWidth+1'):
                        errors.append('overflow '+str(p.evaluate('document.documentElement.scrollWidth')))
                    if not p.inner_text('#main').strip():
                        errors.append('empty')
                except Exception as e:
                    errors.append(str(e)[:140])
                if errors:
                    failures.append([v['id'],w,errors])
                    p.screenshot(path='work/qa94/'+v['id']+'-'+str(w)+'.png')
                print(json.dumps([v['id'],v['name'],w,errors],ensure_ascii=False),flush=True)
                p.close()
        browser.close()
        assert not failures,failures
    finally:
        proc.terminate()
        proc.wait(25)
