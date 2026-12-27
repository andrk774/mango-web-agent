"""Acceptance on a loopback-only server, with a disposable profile and synthetic records."""
import datetime as dt
import json,os,sys,tempfile,subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright,expect

root=Path(__file__).resolve().parents[1]

def exercise(p, t, url):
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
    p.set_default_timeout(6500)
    field=lambda k:p.locator('#bz'+k)
    click=lambda k:field(k).click()
    tab=lambda k:p.locator('[data-bz="'+k+'"]').click()
    def save(k,name):
        with p.expect_download(timeout=20000) as dl:click(k)
        dl.value.save_as(t/name)
        assert (t/name).stat().st_size>100
    def snap(name):
        if os.getenv('BIZ_SHOTS'):
            p.evaluate('window.scrollTo(0,0)')
            p.screenshot(path=str(Path(os.environ['BIZ_SHOTS'])/(name+'.png')))
    def size(width):
        p.set_viewport_size({'width':width,'height':960})
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),(width,p.evaluate('document.documentElement.scrollWidth'))
    try:
        p.goto(url)
        p.locator('button[data-page=business]').click()
        expect(field('Rows')).to_contain_text('первую заявку')
        tab('rules')
        click('AddRule')
        click('Try')
        expect(field('Trace')).to_contain_text('Перезвонить')
        click('RulesSave')
        expect(field('Message')).to_contain_text('Сценарий сохранён')
        snap('Rules')
        tab('crm')
        field('Name').fill('Мария')
        field('Service').fill('Мастер-класс')
        field('Amount').fill('1700')
        click('Save')
        expect(field('Rows')).to_contain_text('Нужен контакт')
        expect(field('Details')).to_contain_text('Перезвонить')
        field('Details').get_by_text('Выполнено',exact=True).click()
        expect(field('Details')).to_contain_text('Выполнено · Перезвонить')
        field('Contact').fill('maria@example.test')
        field('Start').fill(dt.date.today().isoformat()+'T00:00')
        field('Status').select_option('book')
        click('Save')
        expect(field('Reminders')).to_be_visible()
        with p.expect_download() as cal:
            field('Details').get_by_text('В календарь · ICS').click()
        cal.value.save_as(t/'appointment.ics')
        raw=(t/'appointment.ics').read_text()
        assert 'TRIGGER:-PT60M' in raw and 'Мария' not in raw and 'example.test' not in raw
        field('Reminders').get_by_text('Просмотрено').click()
        expect(field('Reminders')).to_be_hidden()
        click('Copy')
        field('Name').fill('Даниил')
        field('Start').fill(dt.date.today().isoformat()+'T00:05')
        field('Status').select_option('book')
        click('Save')
        expect(field('Message')).to_contain_text('Время занято')
        field('Status').select_option('wait')
        click('Save')
        expect(field('Rows')).to_contain_text('Лист ожидания')
        tab('calendar')
        expect(field('Wait')).to_contain_text('Даниил')
        expect(field('Plan')).to_contain_text('Мария')
        field('Plan').locator('button').first.click()
        field('Status').select_option('done')
        click('Save')
        expect(field('Rows')).to_contain_text('Выполнено')
        click('New')
        field('Name').fill('Алексей')
        field('Service').fill('Курс керамики')
        field('Status').select_option('book')
        field('Contact').fill('alex@example.test')
        field('Start').fill(dt.date.today().isoformat()+'T15:00')
        field('Amount').fill('3500')
        click('Save')
        expect(field('Rows')).to_contain_text('Алексей')
        p.reload()
        p.locator('button[data-page=business]').click()
        expect(field('Count')).to_have_text('3 из 3')
        snap('Business')
        tab('report')
        click('Report')
        expect(field('Top')).to_contain_text('Мастер-класс')
        path=t/'table.csv'
        path.write_text('дата;услуга;сумма\n2026-05-10;Роспись;100\n2026-06-10;Глина;1300\n2026-06-02;Роспись;101,50',encoding='utf-8')
        field('Month').fill('2026-06')
        field('CSV').set_input_files(path)
        click('Import')
        expect(field('Top')).to_contain_text('Глина')
        snap('Sales')
        save('Slides','slides.html')
        deck=(t/'slides.html').read_text()
        assert deck.count('<section ')==5 and 'Глина' in deck
        tab('agent')
        expect(field('Skill')).to_contain_text('Проверка заявки')
        p.evaluate("""hub('local',{request:{op:'note',path:'Прайс.md',body:'Студия «Север». Керамика стоит 980 рублей.'}})""")
        field('Question').fill('Керамика')
        click('Find')
        expect(field('Hits')).to_contain_text('Прайс.md')
        field('Hits').get_by_text('Использовать найденные фрагменты').click()
        expect(field('Material')).to_have_value(__import__('re').compile('980'))
        click('Learn')
        click('Compare')
        expect(field('Chat').locator('article')).to_have_count(2,timeout=15000)
        expect(field('Chat')).to_contain_text('750')
        tab('promo')
        snap('Campaign')
        save('Post','promo.png')
        assert (t/'promo.png').read_bytes().startswith(b'\x89PNG')
        field('Brand').fill('<script>alert(1)</script>')
        save('Site','site.html')
        site=(t/'site.html').read_text()
        assert '<script>' not in site and '&#60;script&#62;' in site
        export=p.context.browser.new_page(service_workers='block')
        attempts=[]
        export.route('**/*',lambda r:(attempts.append('network'), r.abort())[-1])
        export.on('dialog',lambda d:(attempts.append('script'),d.dismiss()))
        try:
            export.set_content(site)
            export.locator('#name').fill('Тест')
            export.locator('#contact').fill('request@example.test')
            export.locator('#start').fill('2032-04-02T10:00')
            with export.expect_download(timeout=7000) as dl:
                export.locator('form button').click()
            dl.value.save_as(t/'request.json')
            assert not attempts
        finally:export.close()
        tab('crm')
        field('RequestFile').set_input_files(t/'request.json')
        expect(field('Name')).to_have_value('Тест')
        click('Suggest')
        expect(field('Start')).to_have_value('2032-04-02T10:00')
        click('Save')
        expect(field('Rows')).to_contain_text('Тест')
        tab('promo')
        field('Brand').fill('Север')
        field('Avatar').set_input_files(t/'promo.png')
        p.wait_for_timeout(300)
        save('Movie','video.webm')
        v=subprocess.check_output(['ffprobe','-v','error','-select_streams','v:0','-count_frames','-show_entries','stream=width,height,nb_read_frames:format=duration','-of','json',str(t/'video.webm')])
        stream=json.loads(v)['streams'][0]
        print('WebM',stream)
        assert stream['width']==stream['height']==1080 and int(stream['nb_read_frames'])>=24
        if p.evaluate("async()=>Boolean(window.VideoEncoder && (await VideoEncoder.isConfigSupported({codec:'vp8',width:1080,height:1080,bitrate:3500000,framerate:25,latencyMode:'quality'})).supported)"):
            assert int(stream['nb_read_frames'])==150
            assert abs(float(json.loads(v)['format']['duration'])-6)<0.001
        click('Transfer')
        expect(p.locator('#creative')).to_be_visible()
        p.locator('button[data-page=business]').click()
        for width in [390,320,768,1280]:
            for name in ['crm','calendar','rules','agent','promo','report']:
                tab(name)
                size(width)
                if width==390 and name=='calendar':snap('Mobile')
        assert not errors,errors
        print('UI Business OK')
    except Exception:
        print('Notice',p.locator('#alert').inner_text(),field('Message').inner_text(),errors,flush=True)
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
