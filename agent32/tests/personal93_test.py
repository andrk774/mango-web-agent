"""Check real Chromium persistence with an offline color picker, never with accounts."""
import io, sys, os, subprocess, time, socket, tempfile
from pathlib import Path
from contextlib import contextmanager
from PIL import Image
from playwright.sync_api import sync_playwright,expect

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
port=3054
base=f'http://127.0.0.1:{port}/agent/'
if __name__=='__main__' and sys.argv[1:]==['serve']:
    import uvicorn,personal93
    async def local_fixture(route):
        if route.request.url==personal93.URL:
            return await route.fulfill(status=200,content_type='text/html',body="""<!doctype html>
            <style>body{margin:0}</style><body><script>
            const paint=()=>document.body.style.background=localStorage.getItem('color')||'rgb(230,45,39)';
            paint();onpointerup=()=>{localStorage.setItem('color','rgb(20,195,70)');paint()};
            </script></body>""")
        await route.abort()
    personal93.restrict=local_fixture
    os.umask(0o077)
    uvicorn.run('app:app',host='127.0.0.1',port=port,access_log=False,log_level='warning')
    raise SystemExit

@contextmanager
def server(folder, fixture=__file__):
    def ready():
        with socket.socket() as s:
            return s.connect_ex(('127.0.0.1',port))==0
    assert not ready()
    proc=subprocess.Popen([sys.executable,fixture,'serve'],cwd=ROOT,env={**os.environ,
        'MANGO_DB':str(folder/'demo.sqlite'),'MANGO_WORKERS':'[]','MANGO_PORT':str(port)})
    try:
        for _ in range(150):
            if ready() or proc.poll() is not None:break
            time.sleep(.2)
        assert ready() and proc.poll() is None
        yield
    finally:
        proc.terminate()
        proc.wait(timeout=30)

def check_color(p,green):
    frame=p.locator('#pt-frame')
    try: expect(frame).to_be_visible(timeout=20000)
    except Exception:
        print(p.inner_text('#pt-status'))
        raise
    for _ in range(45):
        raw=frame.screenshot()
        im=Image.open(io.BytesIO(raw)).convert('RGB')
        r,g,b=im.getpixel((im.width//2,im.height//2))
        if (green and g>150 and r<80) or (not green and r>185 and g<90):return
        p.wait_for_timeout(180)
    raise AssertionError((r,g,b))

def close_view(p):
    with p.expect_response(lambda r:r.url.endswith('/personal/telegram/view') and
                           '"close"' in r.request.post_data_json['request']) as result:
        p.click('#pt-close')
    assert result.value.ok
    expect(p.locator('#pt-view')).to_have_count(0)

def main():
    with tempfile.TemporaryDirectory(dir=ROOT/'work') as temp,sync_playwright() as pw:
        d=Path(temp)
        browser=pw.chromium.launch(headless=True,executable_path='/usr/bin/chromium')
        errors=[]
        p=browser.new_page(viewport={'width':1360,'height':900})
        p.on('pageerror',lambda e:errors.append(str(e)))
        with server(d):
            p.goto(base+'#browser')
            p.fill('#br-omni','web.telegram.org/a/')
            p.press('#br-omni','Enter')
            check_color(p,False)
            p.click('#pt-star')
            assert len(p.context.pages)==1
            p.locator('#pt-frame').click()
            check_color(p,True)
            close_view(p)
            p.click('#br-stars [data-br=open]')
            check_color(p,True)
            close_view(p)
            print('Changed a color, closed and reopened persistent Chromium. OK')
            t=browser.new_page(viewport={'width':360,'height':790},has_touch=True)
            t.on('pageerror',lambda e:errors.append(str(e)))
            t.goto(base+'#personal-telegram')
            check_color(t,False)
            assert t.locator('#pt-view').evaluate('el=>el.scrollWidth<=el.clientWidth+1')
            t.locator('#pt-frame').tap()
            check_color(t,True)
            close_view(t)
            print('Second device has independent state. Mobile and touch OK')
            p.goto('about:blank')
            p.goto(base+'#personal-telegram')
            check_color(p,True)
            p.reload()
            check_color(p,True)
            close_view(p)
            assert p.request.get(base+'api/state',headers={'X-Mango':'1'}).json()['jobs']==[]
            print('Reload, direct link and empty job history OK')
        with server(d):
            p.goto('about:blank')
            p.goto(base+'#personal-telegram')
            check_color(p,True)
            assert not errors,errors
            print('Server restart OK')
            p.once('dialog',lambda dialog:dialog.dismiss())
            p.click('#pt-remove')
            check_color(p,True)
            p.once('dialog',lambda dialog:dialog.accept())
            p.click('#pt-remove')
            expect(p.locator('#toast')).to_contain_text('удалены',timeout=12500)
            p.click('[data-br=personal]')
            check_color(p,False)
            close_view(p)
            t.goto('about:blank')
            t.goto(base+'#personal-telegram')
            check_color(t,True)
            close_view(t)
            assert not errors,errors
            print('Forget confirmation, reset and isolation OK')
        browser.close()

if __name__=='__main__':main()
