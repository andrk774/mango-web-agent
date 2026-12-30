"""Chromium offline test for the local Sales module, no personal data or live Avito."""
import os
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright, expect

ASSETS=Path(__file__).resolve().parents[1]/'public/biz322'


def check():
    with TemporaryDirectory() as tmp, sync_playwright() as pw:
        shots=Path(os.environ.get("MANGO_SHOTS",tmp))
        shots.mkdir(exist_ok=True)
        browser=pw.chromium.launch(executable_path=os.getenv('CHROME_PATH','/usr/bin/chromium'),
                                   args=['--disable-background-networking'])
        p=browser.new_page(locale='ru-RU',viewport={'width':1260,'height':940})
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.on('dialog',lambda d:d.accept())
        p.on('request',lambda r:errors.append(r.url))
        p.set_default_timeout(3800)
        p.set_content('<!doctype html><html lang="ru"><body><main><div id="sales323"></div></main></body></html>')
        p.add_style_tag(path=str(ASSETS/'style.css'))
        p.add_style_tag(path=str(ASSETS/'sales323.css'))
        p.add_script_tag(path=str(ASSETS/'sales323.js'))
        p.evaluate("""()=>{window.state={};window.Suite323={
          toast:msg=>window.msg=msg,data:()=>JSON.parse(JSON.stringify(state)),dirty:v=>window.dirty=v,
          save:async(k,v)=>{if(window.denied)throw Error('Запись заблокирована');window.state=JSON.parse(JSON.stringify(v))},
          download:async(n,s)=>{window.out=[n,s]},open:(k,v)=>window.opened=[k,v]
        };window.MangoSales.render()}""")
        def field(k):return p.locator('[name="'+k+'"]')
        def fill(k,v):field(k).fill(v)
        def click(k):p.locator('[data-sale="'+k+'"]').first.click()
        def tab(k):p.locator('[data-sale="tab"][data-key="'+k+'"]').click()
        def page():
            for width in (320,360,390,640,842,1024,1260):
                p.set_viewport_size(dict(width=width,height=900))
                assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
        def snap(name):p.screenshot(path=shots/('sales323-'+name+'.png'))
        alert=p.locator('[role=alert]')
        try:
            click('sample')
            expect(field('description')).to_have_value('Кресло из массива бука\n\nВысота сиденья 46 см. Чехол снимается. На подлокотнике небольшая царапина.\n\nСостояние — Было в использовании\n\nГород — Тула\n\nПолучение — Самовывоз по договорённости')
            fill('price','-1');click('saveAd');expect(alert).to_contain_text('Цен')
            assert p.evaluate('dirty && !state.ads')
            fill('price','6 200,50');fill('spend','500,50');fill('views','120')
            field('status').select_option('listed');page();snap('ad')
            p.evaluate('window.denied=true');click('saveAd')
            expect(alert).to_contain_text('заблокирована')
            p.evaluate('window.denied=false');click('saveAd')
            assert p.evaluate('!dirty && state.ads.length===1')
            snap('overview')
            p.set_viewport_size(dict(width=390,height=844));snap('mobile')
            click('listing');click('txt');assert 'Тула' in p.evaluate('out[1]')
            click('studio');assert p.evaluate('opened[1].title')=='Кресло из массива бука'
            click('back');click('market')
            fill('source','Студия');fill('quote','5800')
            click('quote');fill('source','Студия');fill('quote','5800')
            click('quote');expect(alert).to_contain_text('уже записана')
            p.locator('summary').click()
            fill('batch','Студия;5800\nОшибка;-12')
            click('quoteBatch');expect(alert).to_contain_text('Строка 2')
            assert p.evaluate('state.ads[0].quotes.length')==1
            field('importPrices').set_input_files(dict(name="test.csv",mimeType="text/csv",buffer=(
                'Источник;Цена\nСтудия;5800\n"Мебель; мир";6130,00\nМастерская;7200').encode()))
            p.wait_for_function("""()=>document.querySelector('[name=batch]').value.includes('Мастерская')""")
            click('quoteBatch');assert p.evaluate('state.ads[0].quotes.length')==3
            assert p.evaluate('MangoSales.prices(state.ads[0].quotes).median')==613000
            page();snap('market');click('quoteExport');assert 'Мебель; мир' in p.evaluate('out[1]')
            tab('ads');click('addDeal')
            fill('buyer','Ирина');fill('fee','150');fill('contact','@пример')
            field('stage').select_option('won');page();click('saveDeal')
            click('reply');field('replyType').select_option('delivery')
            expect(field('output')).to_have_value('Здравствуйте, Ирина!\n\nОбсудим получение товара «Кресло из массива бука». Самовывоз по договорённости. Город — Тула.')
            click('back')
            tab('ads');click('editAd');fill('cost','0');fill('price','5800');click('saveAd')
            assert p.evaluate('MangoSales.stats(state).total.profit')==240000
            tab('report');page();snap('report')
            click('reportExport');assert '2400' in p.evaluate('out[1]')
            click('dealExport');assert "'@пример" in p.evaluate('out[1]')
            tab('ads');click('addAd');fill('title','КРЕСЛО ИЗ МАССИВА БУКА!')
            expect(p.locator('.s323-repeat')).to_be_visible()
            fill('price','1');click('saveAd')
            field('filter').select_option('repeat')
            expect(p.locator('.s323-item')).to_have_count(2)
            click('editAd')
            fill('title','<img src=x onerror=alert(1)>')
            click('saveAd')
            expect(p.locator('img')).to_have_count(0)
            page()
            p.evaluate('MangoSales.render()')
            tab('deals');click('editDeal');field('stage').select_option('lost');click('saveDeal')
            assert p.evaluate('MangoSales.stats(state).total.profit')==-50050
            assert not errors,errors
            print('PASS Sales creation, campaigns, inert content, duplicates, competitor import, CRM, local replies, CSV formula safety, profits and persistence')
        except Exception:
            print(errors,p.inner_text('body')[:730]);snap('failure')
            raise
        finally:browser.close()


if __name__=='__main__':
    check()
