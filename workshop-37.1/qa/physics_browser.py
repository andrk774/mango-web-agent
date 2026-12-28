"""Local Chromium acceptance. No outside service or hardware GPU required."""
from pathlib import Path
import os, sys, threading, tempfile, secrets, shutil, re
from playwright.sync_api import sync_playwright

root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root/'app'))
from server import Workshop, Project, serve

def engine(p):
    values=p.evaluate("""async () => {
      const {Pool,scene,integrate,settings}=await import('/physics-kernel.js');
      const {Compute}=await import('/physics-webgl.js');
      const gl=new Compute(), pool=new Pool(3), metrics=[gl.label,gl.name];
      try {
        for(const kind of ['particles','cloth']) {
          const s=scene(kind,2);
          let ref=s.state, parallel=ref, web=ref, diff=0;
          for(let i=0;i<32;i++) {
            const opts=settings(s,i/120,4);
            ref=integrate(ref,opts); parallel=await pool.step(parallel,opts);
            web=gl.step(web,opts);
            for(let k=0;k<web.length;k++){
              if(ref[k]!==parallel[k])throw Error('Worker mismatch');
              diff=Math.max(diff,Math.abs(ref[k]-web[k]));
            }
          }
          metrics.push({kind,diff});
        }
      } finally { pool.close(); }
      return metrics;
    }""")
    print(values,flush=True)
    assert all(v['diff'] is not None and v['diff'] < 0.002 for v in values[2:])

def run():
    with tempfile.TemporaryDirectory() as td,sync_playwright() as pw:
        os.environ['MANGO36_HOME']=td+'/ids'
        app=Workshop(Project(Path(shutil.copytree(root/'demo',td+'/work'))))
        app.sync.command(dict(op='register',name='QA',password=secrets.token_hex(16),create=True))
        h=serve(app);threading.Thread(target=h.serve_forever,daemon=True).start()
        origin='http://'+h.host
        b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage'])
        try:
            ctx=b.new_context(viewport=dict(width=1440,height=960),locale='ru')
            errors=[];external=[]
            def route(r):
                url=r.request.url
                if url.startswith(origin+'/') or not url.startswith('http'):r.continue_()
                else:external.append(url);r.abort()
            ctx.route('**/*',route)
            ctx.on('response',lambda r:errors.append((r.status,r.url.split('#')[0])) if r.status>=400 else None)
            ctx.on('weberror',lambda e:errors.append(str(e.error)))
            ctx.on('console',lambda m:print('console',m.text[:220],flush=True) if m.type=='error' else None)
            p=ctx.new_page();p.set_default_timeout(20000)
            p.goto(origin+'/gpu.html#'+app.key)
            if '--ui' not in sys.argv:engine(p)
            if '--engine' not in sys.argv:ui(ctx,p,origin,td,app)
            assert not errors and not external,(errors,external)
            print('PASS · no external requests',flush=True)
        finally:
            b.close();h.shutdown();h.server_close();app.sync.close_event.set();app.sync.stop(True)

def ui(ctx,p,origin,td,app):
    import struct
    p.locator('#cores meter:visible').first.wait_for()
    for width in (320,375,540,768,1000,1440):
        p.set_viewport_size(dict(width=width,height=960))
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
    p.get_by_role('link',name='Открыть стенд →').click()
    p.locator('#fps').filter(has_text='FPS').wait_for()
    p.locator('#cores meter:visible').first.wait_for()
    if os.getenv('CAPTURE'):
        p.screenshot(path=os.environ['CAPTURE']+'/preview.png',full_page=True)
    p.locator('#pause').click()
    p.locator('#level').select_option('2')
    p.locator('#scene').press('ArrowRight')
    def capture(name):
        if os.getenv('CAPTURE'):p.screenshot(path=os.environ['CAPTURE']+'/'+name+'.png',full_page=True)
    capture('lab')
    for scene,count in [('cloth',2000),('particles',65536)]:
        p.locator('#'+scene).click()
        with p.expect_download() as f:p.locator('#save').click()
        b=Path(f.value.path()).read_bytes()
        assert len(b)==84+count*50 and struct.unpack_from('<I',b,80)[0]==count
    p.locator('#engine').select_option('gl')
    p.locator('#pause').click()
    p.locator('#fps').filter(has_text='FPS').wait_for()
    p.locator('#pause').click()
    p.locator('#engine').select_option('cpu')
    p.locator('#threads').select_option('3')
    p.locator('#run').click()
    p.locator('#run').click()
    p.locator('#progress').filter(has_text='остановлен').wait_for()
    p.locator('#run').click()
    p.locator('#progress').filter(has_text='Проверено').wait_for(timeout=60000)
    print(p.locator('#results').inner_text(),flush=True)
    assert p.locator('.result meter').count()==6
    with p.expect_download() as report:p.locator('#csv').click()
    assert len(Path(report.value.path()).read_text().splitlines())==7
    capture('benchmark')
    p.set_viewport_size(dict(width=360,height=790))
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    capture('mobile')
    p.set_viewport_size(dict(width=1440,height=960))
    p.locator('#back').click()
    p.locator('#account').filter(has_text='Профиль').wait_for()
    with p.expect_popup() as opened:p.locator('#forma').click()
    editor=opened.value;editor.set_default_timeout(30000)
    if os.getenv('CAPTURE'):editor.screenshot(path=os.environ['CAPTURE']+'/robot.png')
    editor.locator('#mangoPhysics').click()
    lab=editor.frame_locator('#mangoPhysicsWindow iframe')
    lab.locator('#cores meter:visible').first.wait_for()
    lab.locator('#close').click()
    editor.locator('#mangoPhysicsWindow').wait_for(state='detached')
    editor.locator('#mangoSolid').click()
    lab.locator('#export:enabled').wait_for()
    editor.once('dialog',lambda d:d.dismiss())
    lab.locator('#motion').click()
    lab.locator('#back').click()
    editor.locator('#mangoPhysicsWindow').wait_for(state='detached')
    editor.on('dialog',lambda d:d.accept())
    if editor.locator('#robotLab #back').is_visible():
        editor.locator('#mangoPhysics').click()
        lab.locator('#level').select_option('1')
        lab.locator('#send').click()
        editor.locator('#mangoPhysicsWindow').wait_for(state='detached')
        for attempt in range(60):
            if editor.locator('#robotLab input').evaluate_all("xs=>xs.some(x=>x.value.startsWith('Mango-physics.stl'))"):break
            editor.wait_for_timeout(150)
        else:raise AssertionError('Imported part missing from assembly')
        print('Robotics Lab · new STL part OK',flush=True)
        editor.locator('#mangoSolid').click()
        lab.locator('#motion:enabled').click()
        editor.locator('#mangoPhysicsWindow').wait_for(state='detached')
        for attempt in range(60):
            if editor.locator('#robotLab input').evaluate_all("xs=>xs.some(x=>x.value.startsWith('Mango-Forma-Pro.stl'))"):break
            editor.wait_for_timeout(150)
        else:raise AssertionError('Forma Pro part missing from assembly')
        print('Robotics Lab · Forma Pro import OK',flush=True)
        editor.locator('#robotLab #back').click()
    editor.locator('#mangoPhysics').click()
    lab.locator('#level').select_option('1')
    editor.evaluate("""() => document.querySelector('#load').addEventListener('change',e=>window.uploaded=e.target.files[0].size,{capture:true})""")
    lab.locator('#send').click()
    editor.locator('#mangoPhysicsWindow').wait_for(state='detached')
    assert editor.evaluate('window.uploaded')==36084
    editor.locator('#metrics').first.filter(has_text='720 треугольников').wait_for()
    print('Forma import',editor.locator('#metrics').first.inner_text()[:180],flush=True)
    if os.getenv('CAPTURE'):
        editor.wait_for_timeout(1400)
        editor.screenshot(path=os.environ['CAPTURE']+'/import.png')
    editor.locator('#mangoSolid').click()
    lab.locator('#motion:enabled').click()
    editor.locator('#mangoPhysicsWindow').wait_for(state='detached')
    assert editor.evaluate('window.uploaded')>36084
    editor.locator('#metrics').first.filter(has_text=re.compile(r'1\s?112 треугольник')).wait_for()
    print('Forma Pro → Forma import OK',flush=True)
    editor.close()
    fallback=ctx.new_page()
    fallback.add_init_script("""const old=HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext=function(type,...a){return type==='webgl2'?null:old.call(this,type,...a)};""")
    fallback.goto(origin+'/hub37.html#'+app.key)
    fallback.get_by_role('link',name='Физика · Forma 3D').click()
    fallback.locator('#renderer').filter(has_text='Работает CPU').wait_for()
    fallback.locator('#run').click()
    fallback.locator('#progress').filter(has_text='Проверено').wait_for()
    assert fallback.locator('.result meter').count()==4
    fallback.close()
    print('PASS · GPU Center, STL, CSV, cancel, mobile, Forma, CPU fallback')

if __name__=='__main__':run()
