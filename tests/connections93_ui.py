"""Local integration tests. Never call providers or submit a real message."""
from pathlib import Path
import json, os
from playwright.sync_api import sync_playwright, expect

base=os.environ.get("MANGO_LINKS_URL","http://127.0.0.1:3051/agent/")
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROME_PATH','/usr/bin/chromium'),headless=True)
    for width in [360,1360]:
        p=browser.new_page(viewport=dict(width=width,height=880),accept_downloads=True,has_touch=width==360)
        p.set_default_timeout(12000)
        errors=[]
        p.on("pageerror",lambda e:errors.append(str(e)))
        p.goto(base+'#integrations')
        p.wait_for_selector('.cn-grid button')
        assert p.locator('.service4').count()==25
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
        if '127.0.0.1:3051' in base:p.screenshot(path=f'work/connections-{width}.png')
        def fit():
            assert p.locator('#cn-modal').evaluate('m=>m.offsetWidth<=innerWidth && m.scrollWidth<=m.clientWidth+1')
            assert not errors, errors
        p.click('[data-open-cn="telegram"]')
        p.locator('#cn-modal summary').first.click()
        sample={'name':'Канал','messages':[{'type':'message','date':'2026-11-02','id':1,'text':['Тест ',{'text':'<b>архив</b>'}]},
                {'type':'message','date':'2026-09-06','id':2,'text':'Второй'}, {'type':'service'}]}
        p.set_input_files('#cn-archive',dict(name='result.json',mimeType='application/json',buffer=json.dumps(sample).encode()))
        expect(p.locator('#cn-list article')).to_have_count(2)
        p.fill('#cn-search','архив')
        expect(p.locator('#cn-list article')).to_have_count(1)
        assert '<b>архив</b>' in p.inner_text('#cn-list')
        with p.expect_download() as dl:
            p.click('[data-ca="download"]')
        assert len(json.loads(dl.value.path().read_text()))==2
        fit()
        p.click('[data-ca="close"]')
        p.click('[data-open-cn="google"]')
        p.wait_for_selector('[data-ca=oauth]')
        assert p.locator('[name=cn-scope]').count()==7
        assert not p.locator('[name=cn-scope][value=youtube]').is_checked()
        fit()
        p.click('[data-ca="close"]')
        p.click('[data-svc=github]')
        p.click('#dialog4 [data-open-cn=github]')
        p.fill('#cn-repo','../bad')
        p.click('[data-ca="issues"]')
        expect(p.locator('#cn-feedback')).to_contain_text("owner/repository")
        fit()
        p.click('[data-ca="close"]')
        if '127.0.0.1:3051' in base:
            calls=[]
            def handle(route):
                name=route.request.url.split('/')[-1]
                calls.append(name)
                req=route.request.post_data_json
                if name=='connect':
                    result={'accounts':{'telegram':{'label':'Demo','seconds':3500,'chat':'123','scopes':[]}}}
                elif name=='preview':
                    result=dict(kind='telegram',body=req['text'],ticket='sample',title='',destination='123',account='Demo')
                elif name=='send':
                    assert req['approved'] is True
                    result={'receipt':'Принято'}
                else:
                    result={'accounts':{}}
                route.fulfill(json=result)
            p.route('**/integrations/connect/*',handle)
            p.click('[data-open-cn=telegram]')
            p.fill('#cn-token','SAMPLE_DUMMY_VALUE')
            p.fill('#cn-chat','123')
            p.click('[data-ca=connect]')
            p.fill('#cn-text','Тестовый черновик')
            p.click('[data-ca=preview]')
            expect(p.locator('#cn-check')).to_contain_text('Тестовый черновик')
            assert 'send' not in calls
            p.click('[data-ca=cancel]')
            expect(p.locator('#cn-feedback')).to_contain_text('отменена')
            p.click('[data-ca=preview]')
            p.click('[data-ca=send]')
            expect(p.locator('#cn-feedback')).to_contain_text('Принято')
            assert calls.count('send')==1
            assert not p.evaluate('JSON.stringify([localStorage,sessionStorage]).includes("SAMPLE_DUMMY_VALUE")')
            fit()
            p.click('[data-ca=disconnect]')
            p.wait_for_selector('#cn-token')
            p.click('[data-ca=close]')
            p.unroute('**/integrations/connect/*',handle)
            def google(route):
                req=route.request.post_data_json
                view=req.get('view')
                if view=='list':
                    result={'view':'photos','rows':[{'Файл':'Demo','Тип':'image/png','Дата':'2026-10-01','imageKey':'sample'}]+[{'Файл':'Video '+str(i),'Тип':'video/mp4','Дата':'2025-08-02'} for i in range(60)]}
                elif view=='liked':
                    result={'view':'liked','rows':[{'Название':'Test '+req.get('page','1')}],'page':'2' if 'page' not in req else ''}
                else:
                    result={'accounts':{'google':{'label':'Demo','seconds':3500,'scopes':['photos','youtube']}}}
                route.fulfill(json=result)
            p.route('**/integrations/connect/*',google)
            p.click('[data-open-cn=google]')
            p.click('[data-ca=list]')
            expect(p.locator('#cn-list article')).to_have_count(50)
            p.click('#cn-next')
            expect(p.locator('#cn-list article')).to_have_count(11)
            p.select_option('#cn-media','image/')
            expect(p.locator('#cn-list article')).to_have_count(1)
            expect(p.locator('[data-ca=layout]')).to_have_count(1)
            p.fill('#cn-month','2025-08')
            expect(p.locator('#cn-list article')).to_have_count(0)
            p.click('[data-ca=liked]')
            expect(p.locator('#cn-list')).to_contain_text('Test 1')
            expect(p.locator('[data-ca=download]')).to_have_count(0)
            p.click('[data-ca=yt-next]')
            expect(p.locator('#cn-list')).to_contain_text('Test 2')
            fit()
        p.goto('about:blank')
        p.goto(base+'#browser')
        expect(p.locator('#send')).to_contain_text('Найти')
        # Use a synthetic history. Never visit the external login page during this test.
        saved_url='https://drive.google.com/'
        def recent_state(route):
            response=route.fetch()
            state=response.json()
            state['jobs']=[dict(id='a'*20,mode='browser',state='done',title='Drive',
                                config=dict(urls=[saved_url]))]
            route.fulfill(response=response,json=state)
        opened=[]
        def browser_request(route):
            opened.append(route.request.post_data_json)
            route.fulfill(status=422,json={'detail':f'Тестовый ответ Mango {len(opened)}'})
        p.route('**/api/state',recent_state)
        p.route('**/api/jobs',browser_request)
        p.reload()
        recent=p.locator('#br-recent [data-br=open]')
        expect(recent).to_contain_text('drive.google.com')
        p.evaluate('window.open=(url)=>window.unexpectedPopup=url')
        p.click('#br-recent .br-star')
        assert not opened
        for count,row in enumerate((recent,p.locator('#br-stars [data-br=open]')),1):
            if width==360:row.tap()
            else:row.click()
            assert not p.evaluate('window.unexpectedPopup'), 'A saved site opened on the device'
            expect(p.locator('#toast')).to_have_text(f'Тестовый ответ Mango {count}')
            assert len(opened)==count and opened[-1]['mode']=='browser' and opened[-1]['urls']==[saved_url]
            assert len(p.context.pages)==1
        assert not p.evaluate('window.unexpectedPopup')
        p.click('#br-stars .br-star')
        p.unroute('**/api/state',recent_state)
        p.unroute('**/api/jobs',browser_request)
        p.reload()
        expect(p.locator('#send')).to_contain_text('Найти')
        def browser_fit():
            assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
            assert not errors,errors
        browser_fit()
        if '127.0.0.1:3051' in base:p.screenshot(path=f'work/landing{width}.png',full_page=True)
        expect(p.locator('#br-source')).to_have_value('yandex')
        expect(p.locator('#urls')).to_have_attribute('placeholder','Поиск Яндекса')
        p.fill('#urls','telegram')
        expect(p.locator('#br-telegram')).to_be_visible()
        expect(p.locator('#br-telegram')).to_have_attribute('href','#personal-telegram')
        browser_fit()
        if '127.0.0.1:3051' in base:p.screenshot(path=f'work/ya{width}.png',full_page=True)
        if '127.0.0.1:3051' in base:
            # Inspect target URLs without contacting external services.
            p.evaluate("window.open=(url,target,features)=>window.testOpen=[url,target,features]")
            def check_popup(action,url):
                p.evaluate("window.testOpen=null")
                action()
                assert p.evaluate("window.testOpen")==[url,'_blank','noopener,noreferrer']
            check_popup(lambda:p.press('#urls','Enter'),'https://yandex.ru/search/?text=telegram')
            check_popup(lambda:p.click('[data-br=section][data-value=images]'),'https://yandex.ru/images/search?text=telegram')
            expect(p.locator('#urls')).to_have_value('telegram')
            p.fill('#urls','drive.google.com/')
            check_popup(lambda:p.press('#urls','Enter'),'https://drive.google.com/')
            p.fill('#urls','как найти Telegram & чат')
            p.select_option('#br-source','google')
            from urllib.parse import quote
            check_popup(lambda:p.click('#send'),'https://www.google.com/search?q='+quote('как найти Telegram & чат'))
        p.fill('#urls','example.org')
        expect(p.locator('#send')).to_contain_text('Открыть')
        p.click('[data-br=bookmark]')
        p.reload()
        expect(p.locator('#br-stars')).to_contain_text('example.org')
        p.click('#br-stars .br-star')
        p.select_option('#br-source','wiki')
        p.reload()
        expect(p.locator('#br-source')).to_have_value('wiki')
        p.click('.br-more summary')
        p.click('[data-a=options]')
        expect(p.locator('#opts')).to_be_visible()
        browser_fit()
        p.click('.br-more summary')
        if '127.0.0.1:3051' in base:
            requests=[]
            def results(route):
                req=route.request.post_data_json
                if req.get('mode')!='search':
                    return route.continue_()
                requests.append(req)
                route.fulfill(json=dict(id='9'*20,config=req,state='done',result=dict(sources=[
                    dict(url='https://demo.mango.example/',title='Открыть демо',source='Wikipedia',summary='Пример выдачи')])))
            p.route('**/api/jobs',results)
            p.fill('#urls','тест Mango')
            p.press('#urls','Enter')
            p.wait_for_selector('.br-hit')
            assert len(requests)==1 and requests[0]['channel']=='wiki' and requests[0]['q']=='тест Mango'
            browser_fit()
            p.click('.br-hit button[data-br=open]')
            try:
                p.wait_for_selector('#screen',timeout=30000)
            except Exception:
                print('Demo error:',errors,p.locator('#toast').text_content(),p.locator('main').inner_text()[:400])
                raise
            p.screenshot(path=f'work/view{width}.png',full_page=True)
            def hit(label):
                frame=p.locator('#screen')
                frame.scroll_into_view_if_needed()
                rect=frame.bounding_box()
                item=p.evaluate("t=>current.screen.controls.find(c=>c.label===t)",label)
                assert item,label
                vp=p.evaluate("current.screen.viewport")
                return (rect['x']+(item['x']+item['w']/2)*rect['width']/vp['width'],
                        rect['y']+(item['y']+item['h']/2)*rect['height']/vp['height'])

            def pointer(op,fn):
                with p.expect_response(lambda r:r.url.endswith('/pointer') and r.request.post_data_json['op']==op) as res:
                    fn()
                assert res.value.status==200,(res.value.status,res.value.text()[:120])
                reply=res.value.json()
                if 'screen' in reply and 'controls' in reply['screen']:
                    p.wait_for_function("cs=>JSON.stringify(current.screen.controls)===JSON.stringify(cs)",arg=reply['screen']['controls'])
                return reply
            x,y=hit('Поиск материалов')
            pointer('move',lambda:p.mouse.move(x,y))
            pointer('wheel',lambda:p.mouse.wheel(0,40))
            if width==360:
                pointer('click',lambda:p.touchscreen.tap(int(x),int(y)))
                p.wait_for_selector('.br-overlay input')
                p.press('.br-overlay input','Escape')
            pointer('click',lambda:p.mouse.click(x,y))
            p.fill('.br-overlay input','Forma')
            pointer('field',lambda:p.press('.br-overlay input','Enter'))
            expect(p.locator('.br-overlay')).to_have_count(0)
            x,y=hit('Найти')
            pointer('click',lambda:p.mouse.click(x,y))
            x,y=hit('Показать форматы')
            pointer('click',lambda:p.mouse.click(x,y))
            url=p.evaluate("'api/jobs/'+current.id")
            getjob=lambda:p.request.get(base+url,headers={'X-Mango':'1'}).json()
            report=getjob()['result']['docs'][0]['text']
            assert 'GLB' in report and 'Steel Warden' not in report,report[:300]
            # Drag over the demo heading. Fixed CSS offsets can land in the search box on phones.
            rect=p.locator('#screen').bounding_box()
            x=rect['x']+rect['width']*.24
            y=rect['y']+rect['height']*.27
            p.mouse.move(x,y)
            p.mouse.down()
            p.mouse.move(x+rect['width']*.18,y,steps=3)
            pointer('drag',lambda:p.mouse.up())
            pointer('reload',lambda:p.click('[data-pointer=reload]'))
            assert 'Steel Warden' in getjob()['result']['docs'][0]['text']
            pointer('back',lambda:p.click('[data-pointer=back]'))
            pointer('forward',lambda:p.click('[data-pointer=forward]'))
            bad=p.request.post(base+url+'/pointer',headers={'X-Mango':'1'},data={'op':'click','page':'https://demo.mango.example/','x':2,'y':0})
            assert bad.status==422
            p.click('[data-br=zoom]')
            expect(p.locator('.br-stage.zoom93')).to_be_visible()
            browser_fit()
            p.once('dialog',lambda dialog:dialog.dismiss())
            p.click('[data-id=finish]')
            expect(p.locator('#screen')).to_be_visible()
            p.click('.br-tab.current [data-br=minimize]')
            p.wait_for_selector('.br-tab.folded')
            p.click('.br-tab.folded [data-a=job]')
            p.wait_for_selector('#screen')
            p.once('dialog',lambda dialog:dialog.accept())
            p.click('[data-id=finish]')
            p.wait_for_selector('#screen',state='detached')
            p.wait_for_selector('.br-hit')
            p.click('[data-br=clear]')
            expect(p.locator('#br-results')).to_be_hidden()
        browser_fit()
        p.click('[data-a="telegram-archive"]')
        p.wait_for_selector('#cn-archive')
        fit()
        p.goto('about:blank')
        p.goto(base+'#integrations/telegram')
        p.wait_for_selector('#cn-archive')
        fit()
        assert not errors,errors
        print(width,'layout, integrations, Telegram JSON and browser OK')
        p.close()
    browser.close()
