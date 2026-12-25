"""Disposable live browser checks. Set MANGO_FIXTURES to also check ZIM and PMTiles."""
import io,json,os,sys,time,subprocess,tempfile,shutil,zipfile
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
from PIL import Image
import fitz

repo=Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as temp:
    t=Path(temp).resolve()
    project=t/'demo'
    project.mkdir()
    shelf=t/'docs'
    shelf.mkdir()
    (shelf/'Навигация').mkdir()
    (shelf/'Памятка.md').write_text('Аккумулятор питает электронный компас.',encoding='utf8')
    (shelf/'Навигация/Инструкция.md').write_bytes((shelf/'Памятка.md').read_bytes())
    (shelf/'Маршрут.geojson').write_text(json.dumps(dict(type='FeatureCollection',features=[
       dict(type='Feature',properties=dict(name='Привал'),geometry=dict(type='Point',coordinates=[36,55])),
       dict(type='Feature',geometry=dict(type='LineString',coordinates=[[35,54],[36,55],[36.5,54.5]]))])))
    d=fitz.open()
    page=d.new_page()
    page.insert_text((100,100),'Compass manual excerpt')
    d.save(shelf/'Инструкция.pdf')
    d.close()
    Image.new('RGB',(40,40),'green').save(shelf/'Лес.png')
    fixtures=os.getenv('MANGO_FIXTURES')
    if fixtures:
        for name in ('guide.zim','atlas.pmtiles','vector.pmtiles'):
            shutil.copy(Path(fixtures)/name,shelf)
    env=dict(os.environ,MANGO_SHELF=str(shelf),MANGO36_HOME=str(t/'home'),MANGO_DEVICE_ONLY='1')
    out=Path(os.environ.get('MANGO_IMAGES',t))
    out.mkdir(exist_ok=True)
    proc=subprocess.Popen([sys.executable,'-I','-B','app/server.py','--hub','--no-browser','--project',str(project)],
                        cwd=repo,env=env,stdout=subprocess.PIPE)
    try:
        url=proc.stdout.readline().decode().strip()
        assert 'hub37.html#' in url
        origin=url.split('/hub37')[0]
        with sync_playwright() as pw:
            browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),
                                args=['--no-sandbox','--disable-background-networking','--disable-extensions'])
            pg=browser.new_page(viewport={'width':1360,'height':990},service_workers='block')
            pg.set_default_timeout(5000)
            errors=[]
            def route(r):
                if r.request.url.startswith((origin+'/','data:','blob:')):
                    return r.continue_()
                errors.append('outside request')
                r.abort()
            pg.route('**/*',route)
            pg.on('pageerror',lambda e:errors.append(str(e)))
            pg.on('response',lambda r:errors.append(str(r.status)+' '+r.url.split('?')[0]) if r.status>=400 else None)
            pg.on('dialog',lambda d:d.accept(d.default_value or 'Test') if d.type=='prompt' else d.accept())
            def select(group):
                pg.click('[data-filter="'+group+'"]')
                expect(pg.locator('[data-filter="'+group+'"]')).to_have_attribute("aria-pressed","true")
            def launch(name):
                pg.locator('.o-entry').filter(has_text=name).get_by_text('Открыть',exact=True).click()
            def snap(name):
                pg.screenshot(path=out/(name+'.png'))
            try:
                pg.goto(url)
                pg.wait_for_selector('.card')
                pg.click('[data-page=offline]')
                expect(pg.locator('#oCopies')).to_have_text('1')
                snap('Center')
                for w in [320,390,640,850,960,1280]:
                    pg.set_viewport_size(dict(width=w,height=960))
                    assert pg.evaluate('document.documentElement.scrollWidth')<=w,w
                    if w==390:snap('Mobile')
                pg.locator('.o-entry').filter(has_text='Памятка').locator('input').check()
                select('packages')
                with pg.expect_download() as dl:pg.click('#oBuild')
                target=t/'Test.mango-pack'
                dl.value.save_as(target)
                with zipfile.ZipFile(target) as z:assert 'Памятка.md' in z.namelist()
                pg.set_input_files('#oImport',str(target))
                pg.get_by_text('Установить',exact=True).click()
                expect(pg.locator('#oInstalled')).to_contain_text('1 файлов')
                print('Pack roundtrip OK',flush=True)
                select('books')
                launch('Инструкция.pdf')
                expect(pg.locator('#oContent')).to_contain_text('Текст доступен')
                pg.click('#oHide')
                pg.fill('#oTerm','Compass')
                pg.click('#oFind')
                expect(pg.locator('#oMatches')).to_contain_text('Compass manual')
                pg.click('#oClose')
                launch('Лес.png')
                expect(pg.locator("#oContent img")).to_have_js_property("naturalWidth",40)
                pg.click('#oHide')
                if fixtures:
                    launch('guide.zim')
                    pg.get_by_text('Озеро Байкал',exact=True).click()
                    expect(pg.locator('#oContent pre')).to_contain_text('Пресная вода')
                    pg.click('#oHide')
                select('atlas')
                launch('Маршрут.geojson')
                pg.click('#oContent canvas')
                expect(pg.locator('#oContent')).to_contain_text('Привал')
                pg.click('#oContent canvas',position={'x':50,'y':30})
                snap('Map')
                pg.click('#oHide')
                if fixtures:
                    for fn in ('atlas.pmtiles','vector.pmtiles'):
                        launch(fn)
                        expect(pg.locator('#oContent')).to_contain_text('блоков 1')
                        if fn.startswith('atlas'):assert pg.evaluate('document.querySelector("#oContent canvas").getContext("2d").getImageData(400,200,1,1).data[0]===29')
                        pg.click('#oHide')
                print('Local previews, maps, PDF index OK',flush=True)
                select('copies')
                expect(pg.locator('#oRows')).to_contain_text('Сохраняем')
                pg.get_by_text('В карантин',exact=True).click()
                expect(pg.locator('#oCopies')).to_have_text('0')
                select('journal')
                pg.get_by_text('Восстановить',exact=True).click()
                expect(pg.locator('#oCopies')).to_have_text('1')
                pg.locator('#oTools summary').click()
                for btn in ('oCsv','oXlsx'):
                    with pg.expect_download() as down:pg.click('#'+btn)
                    assert down.value.path().stat().st_size>100
                select('all')
                pg.fill('#oTerm','батарея')
                pg.click('#oFind')
                expect(pg.locator('#oMatches')).to_contain_text('Аккумулятор')
                pg.locator('#oMatches').get_by_text('В Mango Почту',exact=True).first.click()
                expect(pg.locator('#pWrite')).to_be_visible()
                assert 'Аккумулятор' in pg.input_value('#pBody')
                pg.click('#pCancel')
                pg.click('[data-page=lessons]')
                pg.click('#cNew')
                expect(pg.locator('#cAdd')).to_be_enabled()
                pg.set_input_files('#cFile',str(shelf/'Инструкция.pdf'))
                pg.wait_for_selector('#cPlayer canvas')
                pg.click('#cDone')
                expect(pg.locator('#cFinished')).to_contain_text('1 из 1')
                pg.click('#cNew')
                expect(pg.locator('#cFinished')).to_contain_text('0 из 0')
                pg.locator('details').filter(has_text='Из других курсов').locator('summary').click()
                pg.click('#cCopy')
                expect(pg.locator('#cList')).to_contain_text('Общий файл')
                expect(pg.locator('#cFinished')).to_contain_text('0 из 1')
                assert len(list((t/'home').rglob('*.media')))==1
                print('Course completion and shared file independent progress OK')
                assert not errors,errors
                print('Quarantine, recovery, Excel, CSV, local search, mail draft and 6 widths passed. No external requests.')
            except Exception:
                print(errors,pg.inner_text('#alert'),pg.inner_text('#offline')[:1000],flush=True)
                snap('Error')
                raise
            finally:browser.close()
    finally:
        proc.terminate()
        proc.wait(timeout=10)
