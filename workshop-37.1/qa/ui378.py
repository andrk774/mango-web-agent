"""Run the real hub and optionally the signed mail WebView assets with a test SAF bridge."""
import os, sys, tempfile
from contextlib import nullcontext
from pathlib import Path
from zipfile import ZipFile

from playwright.sync_api import sync_playwright, expect
from ui373 import server

MOBILE = 'https://post.mango.invalid/'
BRIDGE = """
window.MangoPost={
 request(i,raw){
  const m=JSON.parse(raw), a=m.request?.action, id='d'.repeat(32), file='f'.repeat(32);
  let reply={};
  if(m.op==='load')reply={version:8,data:{last:id,nodes:[{id,label:'Дом'}],acks:[],rows:[]}};
  else if(m.op==='pick378') localStorage.folder='1';
  else if(m.op==='desk378'){
   if(a==='detach')delete localStorage.folder;
   const has=!!localStorage.folder;
   if(a==='list'||a==='detach')reply={
    files:has?[{name:'Из папки.txt',id:file,folder:id,size:4,path:'Из папки.txt'}]:[],
    folders:has?[{name:'Мои файлы',id,available:true}]:[]};
   else if(a==='read'&&m.request.id===file)reply={data:btoa('ab'),done:false};
   else if(a==='more'&&m.request.id===file)reply={data:btoa('cd'),done:true};
   else throw Error('Unexpected desk call '+a);
  }else if(m.op==='vault378')reply={error:'Тест без системного ключа.'};
  else if(m.op==='capture378'){window.captured=true;setTimeout(()=>finishExport373(1),15)}
  else throw Error('Unexpected call '+m.op);
  setTimeout(()=>receive(i,reply),5)
 }
};
"""

def exercise(browser, url, shots, apk=None):
    mobile=bool(apk)
    p=browser.new_page(viewport={'width':390,'height':844} if mobile else {'width':1420,'height':1010},
                       has_touch=mobile, is_mobile=mobile, service_workers='block',locale='ru-RU')
    p.set_default_timeout(9000)
    errors=[]
    p.on('dialog',lambda d:d.accept())
    p.on('pageerror',lambda e: errors.append(str(e)))
    base=MOBILE if mobile else url.split('/hub37')[0]+'/'
    def route(r):
        if r.request.url.startswith(('blob:','data:')):return r.continue_()
        if not r.request.url.startswith(base):
            errors.append('External request');return r.abort()
        if not mobile:return r.continue_()
        name=r.request.url[len(base):]
        mime={'js':'text/javascript','html':'text/html','css':'text/css'}[name.rsplit('.',1)[1]]
        r.fulfill(body=apk.read('assets/'+name),content_type=mime+'; charset=utf-8')
    p.route('**/*',route)
    if mobile:p.add_init_script(BRIDGE)
    panel=p.locator('#desk378')
    def elem(key):return panel.locator('[data-d="'+key+'"]')
    def idle():p.wait_for_selector('#desk378:not([aria-busy]) [data-d=files]')
    def enter():
        p.goto("about:blank")
        p.goto(url)
        p.wait_for_function('()=>!!window.MangoDesk378 && !!'+('state' if mobile else 'state37'))
        p.click('#areas [data-area=desk378]' if mobile else "#tabs [data-page=desk378]")
        idle()
    def click(k):
        elem(k).first.click()
        idle()
    def fits():
        assert panel.evaluate('e=>e.scrollWidth<=e.clientWidth+1'), 'Horizontal scroll in desk'
        if mobile:assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
    def shot(name):
        fits()
        p.evaluate("document.getElementById('desk378').scrollTop=0;window.scrollTo(0,0)")
        p.wait_for_timeout(240)
        p.screenshot(path=shots/(('android-' if mobile else 'pc-')+name+'.png'))
    def check(name):
        elem('scan').first.click()
        expect(p.locator('#guard376')).to_contain_text(name,timeout=90000)
        expect(p.locator('[data-g=isolate]').first).to_be_visible(timeout=90000)
        if not mobile and os.getenv('MANGO_TEST_URL_FILE'):
            expect(p.locator('#guard376')).to_contain_text('ClamAV не обнаружил совпадений')
            p.screenshot(path=shots/'pc-scan.png')
        p.click('[data-g=close]')
        idle()
    try:
        enter()
        elem('single').set_input_files([dict(name=n,mimeType='application/octet-stream',buffer=b'local test')
                                      for n in ('План на неделю.pdf','Презентация.zip','Море.jpg','Заметки.md')])
        idle()
        expect(panel).to_contain_text('Предпросмотр · 3')
        click('cancel')
        expect(panel.locator('[data-group=downloads] .d-count')).to_have_text('4')
        click('sort');click('apply')
        expect(panel.locator('[data-group=work] .d-count')).to_have_text('2')
        shot('desk')
        elem('search').fill('плаН');expect(elem('move')).to_have_count(1)
        elem('type').select_option('md');expect(panel).to_contain_text('Совпадений нет')
        elem('type').select_option('pdf')
        check('План на неделю.pdf')
        elem('search').fill('');elem('type').select_option('')
        click('assistant');click('archives');expect(elem('move')).to_have_count(1)
        click('layout');click('snapshot');click('addGroup')
        panel.get_by_label('Название группы').fill('Фотографии')
        panel.get_by_label('Расширения через пробел').fill('jpg png')
        click('saveGroup');expect(panel).to_contain_text('Фотографии')
        click('files');click('sort');click('apply')
        expect(panel.locator('.d-group').last).to_contain_text('Море.jpg')
        click('layout');shot('layout');click('restore')
        expect(panel).not_to_contain_text('Фотографии')
        click('style');panel.locator('[data-color=dusk]').click();idle()
        if elem('economy').get_attribute('aria-pressed')!='true':click('economy')
        shot('style')
        click('vault');expect(elem('capture')).to_have_count(0)
        if not mobile and os.getenv('MANGO_TEST_URL_FILE'):
            field=lambda action:panel.locator('[data-vault="'+action+'"]')
            expect(field('password')).to_be_visible()
            shot('vault')
            password='Test only 37.8'
            field('password').fill(password)
            if field('repeat').count():field('repeat').fill(password)
            field('unlock').click()
            expect(field('add')).to_be_visible()
            sample=b'proof-of-roundtrip'+bytes(range(256))
            field('file').set_input_files(dict(name='Договор.txt',mimeType='text/plain',buffer=sample))
            expect(panel.locator('.v378-file').last).to_contain_text('Договор.txt')
            field('lock').click()
            expect(panel).not_to_contain_text('Договор.txt')
            field('password').fill(password);field('unlock').click()
            with p.expect_download() as result:field('export').first.click()
            assert result.value.path().read_bytes()==sample
            field('remove').first.click();field('lock').click()
            print('PASS Windows ClamAV scan and vault roundtrip through the hub')
        click('files')
        if mobile:
            p.set_viewport_size({'width':320,'height':740})
            click('capture');assert p.evaluate('!!window.captured');expect(panel).to_contain_text('Снимок сохранён.')
            click('attach');click('apply');fits()
            elem('search').fill('Из папки');check('Из папки.txt')
        enter()
        expect(panel).not_to_contain_text('План на неделю.pdf')
        click('style');expect(elem('economy')).to_have_attribute('aria-pressed','true')
        if mobile:
            click('files');expect(panel.locator('[data-group=work]')).to_contain_text('Из папки.txt')
            click('sources');click('detach');click('files')
            expect(panel).not_to_contain_text('Из папки.txt')
            assert p.evaluate('back373()')
            expect(panel).to_be_hidden()
        else:
            p.click('#tabs [data-page=home]');expect(panel).to_be_hidden()
        assert not errors,errors
        print('PASS','APK with simulated Android bridge' if mobile else 'Windows UI',
              'preview, filters, scan, groups, restore, style, persistence, navigation')
    except Exception:
        print(errors, panel.inner_text()[:680])
        p.screenshot(path=shots/'error.png')
        raise
    finally:p.close()

if __name__=='__main__':
    with tempfile.TemporaryDirectory() as temp, sync_playwright() as pw:
        root=Path(temp)
        shots=Path(os.getenv('MANGO_SHOTS',temp))
        shots.mkdir(exist_ok=True,parents=True)
        browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),
                                   args=['--disable-background-networking'])
        project=root/'Проект'
        project.mkdir()
        file=os.getenv('MANGO_TEST_URL_FILE')
        if not os.getenv('MANGO_MOBILE_ONLY'):
            with (nullcontext(Path(file).read_text().strip()) if file else server(project,root/'Профиль')) as url:
                exercise(browser,url,shots)
        if len(sys.argv)>1:
            with ZipFile(sys.argv[1]) as apk:exercise(browser,MOBILE+'index.html',shots,apk)
        browser.close()
