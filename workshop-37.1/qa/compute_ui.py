"""GPU Center acceptance with local Chromium. Optional real GGUF comparison."""
import json
import os
import sys
import tempfile
import threading
from pathlib import Path

from playwright.sync_api import sync_playwright, expect

root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root/'app'))
from server import Workshop, Project, serve


def check_ui(page, origin, app, benchmark):
    page.goto(origin+'/gpu.html#'+app.key)
    def el(s):return page.locator('#'+s)
    def capture(name):
        if os.getenv('COMPUTE_CAPTURE'):
            el('computePanel').screenshot(path=os.environ['COMPUTE_CAPTURE']+'/'+name+'.png')
    expect(el('applyCompute')).to_be_enabled(timeout=35000)
    expect(el('profileState')).to_contain_text('штатные настройки')
    if not app.models:
        assert el('compareModel').is_disabled()
    if not app.gpu.compute.probe()['devices']:
        assert el('benchTensor').is_disabled()
    assert not page.evaluate('location.hash')
    for width in [320,375,540,780,960,1280]:
        page.set_viewport_size(dict(width=width,height=1024))
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
        if width==375:capture('mobile')
    page.locator('[data-preset=quiet]').click()
    expect(el('profileState')).to_contain_text('Предпросмотр · Экономия')
    expect(el('tunedImage')).to_contain_text('512 × 512')
    el('applyCompute').click()
    expect(el('profileState')).to_contain_text('Применён профиль «Экономия»')
    assert app.gpu.render_mode()=='fast'
    capture('panel')
    el('workflow').locator('summary').click()
    el('checkpoint').fill('../invalid.safetensors')
    el('positive').fill('Узоры на ткани')
    el('imageGraph').click()
    expect(el('computeMessage')).to_contain_text('без пути')
    el('checkpoint').fill('model.safetensors')
    with page.expect_download() as saved:
        el('imageGraph').click()
    data=json.loads(Path(saved.value.path()).read_bytes())
    assert data['version']==.4 and len(data['nodes'])==7 and len(data['links'])==9
    assert data['nodes'][3]['widgets_values']==[512,512,1]
    assert data['nodes'][5]['type']=='VAEDecodeTiled'
    for i,a,b,x,y,t in data['links']:
        assert i in data['nodes'][a-1]['outputs'][b]['links']
        assert data['nodes'][x-1]['inputs'][y]['link']==i
        assert data['nodes'][x-1]['inputs'][y]['type']==t
    el('workflow').locator('summary').click()
    el('clearCompute').click()
    expect(el('profileState')).to_contain_text('штатные настройки')
    assert app.gpu.render_mode()=='normal'
    if benchmark:
        el('compareModel').click()
        expect(el('stopCompute')).to_be_visible()
        print('Running real model benchmark',flush=True)
        el('reportCompute').wait_for(timeout=640000)
        with page.expect_download() as saved:
            el('reportCompute').click()
        report=json.loads(Path(saved.value.path()).read_bytes())
        assert report['status']=='done' and report['result']['profile']=='quiet'
        assert report['result']['after']['metrics']['batch']==64
        assert app.gpu.compute.active is None
        print(el('computeResult').inner_text(),flush=True)
        capture('comparison')
    else:
        page.locator('[data-preset=speed]').click()
        expect(el('profileState')).to_contain_text('Предпросмотр · Скорость')
        el('refreshCompute').click()
        expect(el('applyCompute')).to_be_enabled(timeout=35000)
    print('PASS · profiles, rollback, JSON graph and six screen widths')


def run():
    args=sys.argv[1:]
    models=[Path(args[0]).resolve()] if args else []
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
        os.environ['MANGO36_HOME']=tmp+'/profiles'
        app=Workshop(Project(Path(tmp)),models=models)
        h=serve(app)
        threading.Thread(target=h.serve_forever,daemon=True).start()
        browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),
            args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage'])
        try:
            origin='http://'+h.host
            page=browser.new_page(locale='ru')
            errors=[]
            def allow(route):
                if route.request.url.startswith(origin+'/') or not route.request.url.startswith('http'):
                    route.continue_()
                else:
                    errors.append('external connection')
                    route.abort()
            page.route('**/*',allow)
            page.on('pageerror',lambda e:errors.append(str(e)))
            page.on('response',lambda r:errors.append((r.status,r.url.split('#')[0])) if r.status>=400 and '/api/gpu' not in r.url else None)
            check_ui(page,origin,app,'--benchmark' in args)
            assert not errors,errors
            print('PASS · no external HTTP requests')
        finally:
            app.gpu.compute.command({'op':'computeStop'})
            browser.close()
            h.shutdown()
            h.server_close()
            app.sync.close_event.set()
            app.sync.stop(True)


if __name__=='__main__':run()
