"""Interactive center in a clean browser. Measured software rendering and separately injected telemetry."""
import os,sys,threading,shutil,tempfile,secrets
from pathlib import Path
from playwright.sync_api import sync_playwright
q=Path(__file__).resolve().parents[1];sys.path.insert(0,str(q/'app'))
from server import *
with tempfile.TemporaryDirectory() as td,sync_playwright() as pw:
    os.environ['MANGO36_HOME']=td+'/profiles'
    app=Workshop(Project(Path(shutil.copytree(q/'demo',td+'/work'))))
    if os.getenv('W'):app.models=[Path(os.environ['W'])/'desktop/models/qwen.gguf']
    app.sync.command(dict(op='register',name='QA',password=secrets.token_hex(16),create=True))
    h=serve(app);threading.Thread(target=h.serve_forever,daemon=True).start()
    origin='http://'+h.host
    b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--use-angle=swiftshader'])
    try:
        p=b.new_page(locale='ru',viewport={'width':1360,'height':1180});p.set_default_timeout(13000)
        errors=[];requests=[]
        p.context.on('request',lambda r:requests.append(r.url[:35]) if r.url.startswith('http') and not r.url.startswith(origin+'/') else None)
        p.context.on('console',lambda c:print(c.text[:160]) if c.type=='error' else None)
        p.goto(origin+'/#'+app.key)
        with p.expect_popup() as nxt:p.get_by_role('button',name='GPU Center').click()
        w=nxt.value;w.set_default_timeout(17000);w.on('pageerror',lambda e:errors.append(str(e)))
        w.locator('#account').filter(has_text='Профиль').wait_for()
        w.locator('#diagnose').click();w.locator('#checks').filter(has_text='Mesa').wait_for()
        print('Native probe',w.locator('#checks').inner_text()[:230],flush=True)
        w.locator('#bench').click();w.locator('#result').filter(has_text='На проход').wait_for()
        w.locator('#last .entry').first.wait_for()
        print('Browser benchmark',w.locator('#rate').inner_text(),w.locator('#renderer').inner_text()[:148],flush=True)
        if os.getenv('GPU_CAPTURE'):w.screenshot(path=os.environ['GPU_CAPTURE']+'/native.png',full_page=True)
        assert w.locator('#task').is_disabled() and w.locator('#disktool').is_disabled()
        assert not w.evaluate('!!location.hash')
        w.get_by_role('button',name='Быстрый').click()
        w.locator('[data-mode=fast][aria-pressed=true]').wait_for()
        with w.expect_popup() as studio:w.locator('#forma').click()
        page=studio.value;page.set_default_timeout(30000)
        page.locator('#mangoDraft').filter(has_text='Версия').wait_for()
        assert page.locator('meta[name=mango-render]').get_attribute('content')=='fast'
        page.locator('#robotLab #storageBtn').wait_for()
        print('Accelerated profile applied to real Forma and Robotics Lab',flush=True)
        page.close();w.bring_to_front()
        app.gpu.data=dict(cards=gpu.smi_csv('0, Test GPU, 1, 68, 49, 136.2, 1400, 6300, 3048, 8192, 5144'),note='Тестовые данные',at=now())
        app.gpu.stamp=time.monotonic()+120
        w.locator('#name').filter(has_text='Test GPU').wait_for()
        w.locator('#record').click();w.locator('#record').filter(has_text='Остановить').wait_for()
        with w.expect_download() as e:w.locator('#csv').click()
        assert 'Test GPU' in Path(e.value.path()).read_text()
        w.locator('#record').click();w.locator('#record').filter(has_text='Начать').wait_for()
        if os.getenv('GPU_CAPTURE'):w.screenshot(path=os.environ['GPU_CAPTURE']+'/mock.png',full_page=True)
        w.set_viewport_size({'width':375,'height':850})
        assert w.evaluate("document.documentElement.scrollWidth<=innerWidth")
        w.locator('#pause').click()
        assert 'Продолжить' in w.locator('#pause').inner_text()
        assert not errors and not requests,(errors,requests)
        print('Synthetic metrics, isolated history, CSV, pause, mobile layout and zero external requests OK')
    finally:
        b.close();h.shutdown();h.server_close();app.sync.close_event.set();app.sync.stop(True)
