"""Owner UI, loopback only, generated sample data."""
import re,os,sys,tempfile,subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
root=Path(__file__).resolve().parents[1]

def exercise(p,t,url):
    origin=url.split('/hub37')[0]
    errors=[]
    def route(r):
        if r.request.url.startswith((origin+'/','data:','blob:')):
            r.continue_()
        else:
            errors.append('external connection')
            r.abort()
    p.route('**/*',route)
    p.on('dialog',lambda d:d.accept())
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.set_default_timeout(9000)
    el=lambda k:p.locator('#ax'+k)
    click=lambda k:el(k).click()
    tab=lambda name:p.locator('[data-ax="'+name+'"]').click()
    go=lambda page:p.locator('button[data-page="'+page+'"]').click()
    def snap(name):
        if os.getenv('AX_SHOTS'):
            p.evaluate('window.scrollTo(0,0)')
            p.screenshot(path=str(Path(os.environ['AX_SHOTS'])/(name+'.png')),full_page=True)
    def sizes():
        for w in [320,390,768,1024,1440]:
            p.set_viewport_size({'width':w,'height':1030})
            assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),w
    try:
        p.goto(url)
        go('automation')
        expect(el('Steps').locator('.ax-step')).to_have_count(3)
        sizes()
        click('Test')
        expect(el('Out')).to_contain_text('Тест пройден')
        tab('past')
        expect(el('History')).to_contain_text('Здесь появятся')
        tab('make')
        click('Save')
        expect(el('Note')).to_contain_text('Сохранены')
        click('Run')
        expect(el('Out')).to_contain_text('Скачать TXT')
        expect(el('Out')).to_contain_text('Передать отчёт')
        snap('Automation')
        with p.expect_download() as dl:el('Out').get_by_text('Скачать TXT').click()
        dl.value.save_as(t/'test.txt')
        assert (t/'test.txt').read_text().count('макет')==1
        el('Out').get_by_text('В Фабрику агентов').click()
        expect(p.locator('#fBody')).to_have_value(re.compile('макет'))
        p.locator('#fToFlow').click()
        expect(p.locator('#automation')).to_be_visible()
        el('Examples').get_by_text('Проверка прайса').click()
        click('Run')
        expect(el('Out')).to_contain_text('Скачать JSON')
        tab('past')
        expect(el('History').locator('.ax-entry')).to_have_count(2)
        sizes()
        el('History').get_by_text('Восстановить').last.click()
        expect(el('Out')).to_contain_text('Скачать TXT')
        expect(el('Note')).to_contain_text('Сохранена новая версия')
        tab('safe')
        click('Probe')
        expect(el('Events')).to_contain_text('изменение тестового')
        sizes()
        snap('Protection')
        tab('make')
        p.set_viewport_size({'width':390,'height':850})
        snap('Mobile')
        el('Steps').locator('button').last.click()
        el('Pick').select_option('count')
        click('Add')
        click('Test')
        expect(el('Out')).to_contain_text('Знаков')
        tab('past')
        expect(el('History').locator('.ax-entry')).to_have_count(3)
        tab('write')
        click('WriteDemo')
        click('Review')
        expect(el('Stats')).to_contain_text('замен · 2')
        assert 'Сейчас приложение' in el('Revision').input_value()
        el('Diff').locator('input').first.uncheck()
        assert 'Отличный вопрос' in el('Revision').input_value()
        el('Mode').select_option('voice')
        el('Sample').fill('Открыли файл. Проверили. Исправили недочёты.')
        click('Review')
        expect(el('Stats')).to_contain_text('образце')
        assert 'To review' in el('Revision').input_value()
        sizes()
        snap('Writing')
        click('Apply')
        expect(el('Body')).to_have_value(re.compile('To review'))
        assert not errors,errors
        print('UI automation OK · 5 sizes · offline')
    except Exception:
        print('Errors',errors,p.locator('#alert').inner_text(),el('Note').inner_text(),flush=True)
        snap('Error')
        raise

def main():
    with tempfile.TemporaryDirectory() as temp:
        t=Path(temp).resolve()
        (t/'project').mkdir()
        cmd=[sys.executable,'-I','-B','app/server.py','--hub','--no-browser','--device-only','--project',str(t/'project')]
        env=dict(os.environ,MANGO36_HOME=str(t/'home'),MANGO_DEVICE_ONLY='1')
        env.pop('MANGO_SHELF',None)
        proc=subprocess.Popen(cmd,cwd=root,env=env,stdout=subprocess.PIPE)
        try:
            url=proc.stdout.readline().decode().strip()
            assert 'hub37.html#' in url
            with sync_playwright() as pw:
                browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),args=['--disable-background-networking','--disable-extensions'])
                try:exercise(browser.new_page(viewport={'width':1440,'height':960},service_workers='block'),t,url)
                finally:browser.close()
        finally:
            proc.terminate()
            proc.wait(timeout=8)
if __name__=='__main__':main()

