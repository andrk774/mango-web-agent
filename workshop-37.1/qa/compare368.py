"""UI logic with two distinct fixture files, simulated workers, and built-in analysis."""
from pathlib import Path
import sys,os,tempfile,threading,time,shutil
from playwright.sync_api import sync_playwright,expect
root=Path(__file__).resolve().parents[1]
sys.path[:0]=[str(root/'app'),str(root/'qa')]
from fixture368 import binary
from server import Workshop,serve,Project
with tempfile.TemporaryDirectory() as d,sync_playwright() as pw:
    tmp=Path(d);os.environ.update(MANGO_DEVICE_ONLY='1',MANGO36_HOME=d+'/accounts')
    a,b=[tmp/v for v in ('First.gguf','Second.gguf')]
    a.write_bytes(binary(1));b.write_bytes(binary(3))
    app=Workshop(Project(Path(shutil.copytree(root/'demo',tmp/'work'))),models=[a,b])
    app.gpu.engine={'ok':True,'detail':'CPU'}
    gate=threading.Lock();invocations=[]
    def mock(model,prompt,stop,**kw):
        assert gate.acquire(False)
        try:
            invocations.append((model.name,prompt,kw['ctx']))
            time.sleep(.1)
            return dict(body='Answer '+model.name,backend='fixture',peakMiB=1)
        finally:gate.release()
    app.gpu.route=mock
    h=serve(app);threading.Thread(target=h.serve_forever,daemon=True).start()
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox','--disable-dev-shm-usage'])
    try:
        p=browser.new_page(viewport=dict(width=390,height=800))
        p.set_default_timeout(9000);p.goto('http://'+h.host+'/lab367.html#'+app.key)
        expect(p.locator('#modelCount')).to_have_text('2')
        p.select_option('#ctx','4096')
        expect(p.locator('#submit')).to_be_enabled()
        p.select_option('#model','0');p.click('#example');p.check('#compare')
        p.select_option('#rival','0');p.click('#submit')
        expect(p.locator('#alert')).to_contain_text('разные модели')
        assert not invocations
        p.select_option('#rival','1');p.select_option('#third','-1');p.click('#submit')
        expect(p.locator('#answers pre')).to_have_count(3)
        assert len(invocations)==2 and invocations[0][1:]==invocations[1][1:] and invocations[0][2]==4096
        assert [x[0] for x in invocations]==[a.name,b.name]
        assert p.locator('#answers pre').all_text_contents()[:2]==['Answer First.gguf','Answer Second.gguf']
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
        print('Two fixtures plus built-in, same question, sequential order, no duplication, 390px OK')
    finally:browser.close();h.shutdown();h.server_close()

