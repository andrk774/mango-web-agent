"""Offline launch and reset/save/restore checks for the five Mango modules. No live sites."""
from playwright.sync_api import sync_playwright,expect
from pathlib import Path
import tempfile,sys,json,os
out=Path(os.getenv('FORMA_OUT','out'))
path=out/'Forma.html'
def test(engine,flat=False,source='file'):
 with sync_playwright() as pw,tempfile.TemporaryDirectory() as tmp:
    opts={'headless':True}
    if engine=='chromium':opts.update(executable_path='/usr/bin/chromium',args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage'])
    if engine=='firefox':opts.update(firefox_user_prefs={'webgl.force-enabled':True,'webgl.disabled':False,'webgl.enable-webgl2':True})
    b=getattr(pw,engine).launch(**opts)
    ctx=b.new_context(viewport={'width':1366,'height':900},offline=engine!="webkit",accept_downloads=True)
    # WebKit's Playwright offline flag blocks file:// and File.text() too.
    # Intercept all HTTP(S) instead. Only the fixture document is ever supplied.
    ctx.route('http://**',lambda r:r.abort())
    ctx.route('https://**',lambda r:r.abort())
    p=ctx.new_page();p.set_default_timeout(12000)
    p.emulate_media(color_scheme='dark')
    errors=[];requests=[];tag=engine+('-flat' if flat else '')
    p.on('pageerror',lambda e:(errors.append(e.message),print('ERROR',e.message[:150])))
    p.on('console',lambda e:print('CONSOLE',e.text[:120]) if e.type=='error' else None)
    p.on('dialog',lambda d:(print(d.message[:100]),d.dismiss()))
    address='https://forma.invalid/'
    p.on('request',lambda r:requests.append(r.url[:70]) if r.url.startswith('http') and r.url!=address else None)
    anchor='#flat' if flat else ''
    try:
        if source=='origin':
            p.route(address,lambda r:r.fulfill(content_type="text/html",path=str(path)))
            p.goto(address+anchor,timeout=70000)
        elif source=='file':p.goto(path.resolve().as_uri()+anchor,timeout=70000)
        else:p.set_content(path.read_text(),timeout=70000)
        q=lambda n:p.locator('#robotLab').locator('#'+n)
        click=lambda n:q(n).click()
        def save(n):
            with p.expect_download(timeout=12000) as a:click(n)
            d=a.value;f=Path(tmp)/d.suggested_filename;d.save_as(f);return f
        def put(x):q('json').set_input_files(dict(name='x.json',mimeType='application/json',buffer=json.dumps(x).encode()))
        expect(q('benchCount')).to_have_text('33 дет.',timeout=22000)
        mode='2D' if q('flatScene').count() else '3D'
        print(engine,b.version,mode,'source',source)
        if flat:assert mode=='2D'
        click('rewind');q('factor0').fill('3');expect(q('benchCount')).to_have_text('35 дет.')
        q('factor1').fill('60');expect(q('span')).to_have_text('230 мм')
        q('factor2').fill('3');q('factor3').fill('40');q('factor4').fill('10')
        expect(q('arc')).to_have_text('10.8°');q('benchTime').fill('1.5')
        expect(q('meter')).to_contain_text('1.50')
        click('pin');click('experiments');q('exA').fill('8');q('exB').fill('50')
        q('caseName').fill('Контроль');click('remember');expect(q('cases')).to_contain_text('Контроль')
        expect(q('opticalRead')).to_contain_text('54.0°')
        click('fromTrace');assert len(q('samples').input_value().split())==16
        click('optimise');expect(q('fitResult')).to_contain_text('Итерация 100')
        p.keyboard.press('Escape');expect(q('experiment')).not_to_be_visible()
        before=json.loads(save('save').read_bytes())
        assert before['exposures']==[8,50] and before['refTime']==1.5 and before['refDamping']==.33
        lines=save('record').read_text('utf-8-sig').splitlines();assert len(lines)==4 and lines[1].endswith(';0.33;1.5'),lines
        click('restore');expect(q('difference')).to_contain_text('Сохраните замер')
        put(before);expect(q('span')).to_have_text('230 мм')
        click('experiments');expect(q('exA')).to_have_value('8');p.keyboard.press('Escape')
        click('selfTest');expect(q('checkSummary')).to_contain_text('5 из 5')
        assert q('checkDialog').evaluate("el=>getComputedStyle(el).backgroundColor")== 'rgb(255, 255, 255)'
        assert q('checkTitle').evaluate("el=>getComputedStyle(el).color") in ('rgb(27, 39, 52)','rgb(29, 40, 53)')
        p.screenshot(path=str(out/(tag+'-check.png')))
        if Path('check/body.step').is_file() and p.evaluate('!!globalThis.crypto?.subtle'):
            q('checkDialog').locator('summary').first.click()
            q('checkFiles').set_input_files(['check/body.step','out/Components.csv'])
            expect(q('fileResults')).to_contain_text('совпадает с body.step')
            expect(q('fileResults')).to_contain_text('другая версия')
        q('versions').locator('summary').click()
        expect(q('cadInfo')).to_contain_text('v12')
        q('cadRevision').select_option('prop_v2.step')
        expect(q('cadInfo')).to_contain_text('prop_v2.f3d')
        for key,file in [('partsList','Components.csv'),('compatList','Compatibility.csv')]:
            assert save(key).read_bytes()==(out/file).read_bytes()
        q('versions').locator('summary').click()
        report=json.loads(save('sendCheck').read_text())
        assert all(c['pass'] for c in report['checks']) and report['positionsValid'] and report['standStateValid']
        click('closeCheck')
        expect(q('checkDialog')).not_to_be_visible()
        old={k:v for k,v in before.items() if k not in ('exposures','refTime','refDamping')}
        old['values'][0]=1;old['scenarios'][0].pop('exposures')
        put(old);expect(q('benchCount')).to_have_text('33 дет.')
        put(dict(old,refLength=-80,values=[3,0,0,0,1]))
        expect(q('flatNote' if mode=='2D' else 'toast')).to_contain_text('замер A')
        expect(q('benchCount')).to_have_text('33 дет.')
        p.screenshot(path=str(out/(tag+'-bench.png')))
        p.set_viewport_size({'width':390,'height':840})
        if mode=='3D':click('settingsTab')
        click('selfTest');expect(q('checkSummary')).to_contain_text('5 из 5')
        assert q('checkDialog').evaluate('e=>e.scrollWidth<=e.clientWidth+1')
        p.screenshot(path=str(out/(tag+'-mobile.png')))
        print('PASS',tag,mode,'no requests',requests,'errors',errors)
        assert not requests and not errors
        report.update(tablesVerified=True,networkIsolation='abort HTTP(S) via Playwright' if engine=='webkit' else 'offline + abort HTTP(S)',testedBrowser=engine,browserVersion=b.version,source=source,networkRequests=requests,errors=errors)
        (out/(tag+'-test.json')).write_text(json.dumps(report,ensure_ascii=False,indent=2))
    except Exception:
        p.screenshot(path=str(out/(tag+'-failure.png')),timeout=6000)
        raise
    finally:b.close()
if __name__=='__main__':test(sys.argv[1],'flat' in sys.argv,sys.argv[2])
