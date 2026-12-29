"""Offline profile/clock regression for desktop and Android widget styles in Chromium."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

BASE=Path(__file__).resolve().parents[1]
APP=BASE/'app'
MOBILE=BASE/'Source/mango-mail/assets'

def run():
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),
                                   args=['--disable-background-networking'])
        errors=[]
        for mobile in (False,True):
            page=browser.new_page(viewport={'width':360 if mobile else 1080,'height':920},
                                  has_touch=mobile,is_mobile=mobile,service_workers='block',locale='ru',
                                  timezone_id='Europe/Moscow')
            page.set_default_timeout(5000)
            page.on('pageerror',lambda e:errors.append(str(e)))
            page.on('request',lambda req:errors.append(req.url))
            page.set_content('<meta name="viewport" content="width=device-width,initial-scale=1"><div id="root" style="width:300px;margin:10px"></div>')
            for css in ([MOBILE/'post.css',MOBILE/'mobile.css'] if mobile else [APP/'hub37.css'])+[APP/'widgets378.css']:
                page.add_style_tag(path=str(css))
            page.add_script_tag(path=str(APP/'widgets378.js'))
            page.evaluate("""() => {
              window.root=document.getElementById('root');
              window.db={};window.alerts=[];window.guardCalls=0;window.avCalls=0;
              window.delay=0;window.fail=false;window.statusFail=false;
              window.now=Date.parse('2028-02-29T09:10:00');
              const RealDate=Date;
              window.Date=class extends RealDate{
                constructor(...args){super(...(args.length?args:[now]))}
                static now(){return now}
              }
              window.MangoAV377={status:async()=>{
                avCalls++;
                if(statusFail)throw Error();
                return {ready:true,full:false,dailyAt:(now-10*86400000)/1000};
              }};
              window.show=(profile='a')=>{
                window.closeWidgets?.();
                window.closeWidgets=MangoWidgets378.mount(root,{
                 profile,mobile:!!navigator.maxTouchPoints,load:async()=>db[profile]||{},
                 save:async value=>{
                   if(delay)await new Promise(res=>setTimeout(res,delay));
                   if(fail)throw Error('disk quota');
                   db[profile]=value;
                 },notify:(s)=>alerts.push(s),openGuard:()=>guardCalls++});
              };
              window.advance=ms=>{now+=ms;document.dispatchEvent(new Event('visibilitychange'))};
              show();
            }""")
            sel=lambda key:page.locator('[data-w="'+key+'"]')
            click=lambda key:sel(key).click()
            fits=lambda width:page.evaluate("""width=>{
               const r=document.getElementById('root');
               r.style.width=width+'px';
               return r.scrollWidth<=width+1&&
                 [...r.querySelectorAll('button,input')].filter(x=>x.offsetWidth)
                 .every(x=>x.getBoundingClientRect().right<=r.getBoundingClientRect().right+1);
            }""",width)
            expect(page.locator('.w378-time')).to_have_text('09:10')
            expect(page.locator('.w378-grade')).to_contain_text('10 дн.')
            expect(page.locator('[data-widget=weather]')).to_be_hidden()
            for w in (244,260,300):assert fits(w),w
            if os.environ.get('MANGO_SHOTS'):
                page.locator('#root').screenshot(path=Path(os.environ['MANGO_SHOTS'])/('WidgetsMobile.png' if mobile else 'Widgets.png'))
            click('openGuard')
            assert page.evaluate('guardCalls===1')
            page.evaluate('statusFail=true')
            click('checkGuard')
            expect(page.locator('.w378-grade')).to_contain_text('недоступен')
            page.evaluate('statusFail=false')
            click('checkGuard')
            click('settings')
            click('show-weather')
            click('show-calendar')
            for w in (244,260,300):assert fits(w),w
            expect(sel('2028-02-29')).to_have_attribute('aria-current','date')
            click('next');expect(sel('2028-03-01')).to_have_attribute('aria-pressed','true')
            click('today')
            sel('event').fill('Проверка архива')
            sel('time').fill('09:09');click('add')
            expect(sel('event')).to_have_value('Проверка архива')
            assert page.evaluate('alerts.at(-1).includes("будущее")')
            sel('time').fill('09:11');click('add')
            sel('place').fill('Казань')
            sel('summary').fill('Мокрый снег, −3 °C')
            click('saveWeather')
            expect(page.locator('[data-widget=weather]')).to_contain_text('29 февраля 2028')
            if os.environ.get('MANGO_SHOTS'):
                page.locator('[data-widget=calendar]').screenshot(path=Path(os.environ['MANGO_SHOTS'])/('CalendarMobile.png' if mobile else 'Calendar.png'))
            sel('duration').select_option('5')
            click('start')
            page.evaluate('advance(61000)')
            expect(page.locator('.w378-counter')).to_have_text('03:59')
            click('start')
            page.evaluate('advance(60000)')
            expect(page.locator('.w378-counter')).to_have_text('03:59')
            assert page.evaluate('alerts.filter(v=>v.includes("Проверка архива")).length===1')
            click('start')
            sel('note').fill('<b>Личная заметка</b>')
            page.evaluate('show("b")')
            expect(sel('note')).to_have_value('')
            expect(sel('place')).to_have_value('')
            expect(page.locator('.w378-counter')).to_have_text('25:00')
            expect(page.locator('[data-widget=calendar]')).to_be_hidden()
            page.evaluate("advance(300000);show('a')")
            expect(sel('note')).to_have_value('<b>Личная заметка</b>')
            expect(page.locator('.w378-counter')).to_have_text('00:00')
            expect(page.locator('[data-widget=weather]')).to_contain_text('Казань')
            assert page.evaluate('alerts.filter(v=>v.includes("фокусировки")).length===1')
            click('reset');expect(page.locator('.w378-counter')).to_have_text('05:00')
            click('delete');click('delete')
            assert page.evaluate('db.a.events.length===0')
            click('clearWeather')
            assert page.evaluate('db.a.weather.place==="Казань"')
            click('clearWeather')
            assert page.evaluate('db.a.weather===null')
            page.evaluate('fail=true')
            sel('note').fill('Проверка записи')
            click('settings')
            expect(sel('retry')).to_be_visible()
            page.evaluate('fail=false;delay=50')
            click('retry')
            click('show-guard')
            click('show-weather')
            page.wait_for_function('db.a.note==="Проверка записи"&&!db.a.shown.includes("guard")&&!db.a.shown.includes("weather")')
            page.evaluate('window.before=avCalls;show("a")')
            expect(sel('note')).to_have_value('Проверка записи')
            assert page.evaluate('before===avCalls')
            page.evaluate('db.invalid={v:2};show("invalid")')
            expect(sel('reload')).to_be_visible()
            assert page.evaluate('db.invalid.v===2')
            page.evaluate('closeWidgets()')
            expect(page.locator('.w378')).to_have_count(0)
            page.close()
        browser.close()
        assert not errors,errors
        print('PASS offline widgets, 244–300 px layout, leap day, reminders, focus, note, weather, ClamAV status, retry, isolation')
if __name__=='__main__':run()
