import tempfile
from daily94_ui import base,server,sync_playwright,expect,ROOT

with tempfile.TemporaryDirectory() as tmp,server(tmp),sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium')
    p=browser.new_page(viewport=dict(width=1400,height=940))
    p.set_default_timeout(12000)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('dialog',lambda d:d.accept())
    p.goto(base+'#browser')
    try:
        # Requests declined at the API boundary get the same privacy headers as pages.
        for response,code in [(p.request.get(base+'api/vpn'),403),
                              (p.request.get(base),200),
                              (p.request.get(base+'start102.css'),200)]:
            assert response.status==code, response.status
            assert response.headers['x-content-type-options']=='nosniff'
            assert response.headers['referrer-policy']=='no-referrer'
            assert response.headers.get('content-security-policy')
            assert response.headers['cache-control']==('private, no-cache' if response.url.endswith('.css') else 'no-store')
        for width in (320,390,768):
            p.set_viewport_size(dict(width=width,height=844))
            expect(p.locator('.br-saved .br-yt-shortcut').first).to_be_visible()
            for selector in ['.br-saved','#br-sections','#br-top']:
                assert p.locator(selector).first.evaluate('e=>e.scrollWidth<=e.clientWidth+1'), (width,selector)
            assert p.locator('#br-omni').bounding_box()['width']>=155, width
            expect(p.get_by_role('button',name='',exact=True)).to_have_count(0)
        p.set_viewport_size(dict(width=1400,height=940))
        p.click('[data-br=vpn]')
        expect(p.locator('.br-vpn11 strong')).not_to_contain_text('Проверяем сеть')
        p.click('.br-vpn11 summary')
        expect(p.locator('.br-vpn11 [data-options]')).to_contain_text('OpenConnect')
        p.screenshot(path=str(ROOT/'work/vpn11.png'))
        p.keyboard.press('Escape')
        p.click('[data-br=demo]')
        screen=p.locator('#screen')
        expect(screen).to_be_visible(timeout=35000)
        p.keyboard.press('Alt+d')
        expect(p.locator('#br-address')).to_be_focused()
        screen.focus()
        p.keyboard.press("Tab")
        expect(p.locator('.br-focus11')).to_be_visible()
        p.keyboard.press("Enter")
        text=p.locator('.br-overlay input')
        text.fill('Forma')
        text.press('Enter')
        p.wait_for_timeout(800)
        screen.focus()
        p.keyboard.press('Control+f')
        p.fill('.br-findrow11 input','Mango')
        p.press('.br-findrow11 input','Enter')
        expect(p.locator('.br-findrow11 output')).to_contain_text('1 /')
        p.press('.br-findrow11 input','Enter')
        expect(p.locator('.br-findrow11 output')).to_contain_text('2 /')
        p.press('.br-findrow11 input','Escape')
        expect(p.locator('.br-findrow11')).to_be_hidden()
        p.click('.br-agent11')
        expect(p.locator('#ta-task')).to_be_focused()
        p.click('.br-agent11')
        expect(p.locator('.tab-agent')).to_be_hidden()
        p.click('.br-wide11')
        expect(p.locator('#rail')).to_be_hidden()
        p.screenshot(path=str(ROOT/'work/browser11-wide.png'))
        screen.focus()
        p.keyboard.press('Tab')
        p.keyboard.type('Hi')
        expect(text).to_have_value('Hi')
        text.press('Escape')
        p.keyboard.press('Alt+n')
        expect(p.locator('#br-omni')).to_be_visible()
        expect(p.locator('.br-wide11')).to_have_attribute('aria-pressed','true')
        p.click('.br-wide11')
        p.click('[data-br=demo]')
        expect(p.locator('.br-tab[data-mx-tab]')).to_have_count(2,timeout=25000)
        ids=p.locator('[data-mx-tab]').evaluate_all('(els)=>els.map(el=>el.dataset.mxTab)')
        p.keyboard.press('Alt+1')
        expect(p.locator('.br-tab.current')).to_have_attribute('data-mx-tab',ids[0])
        assert p.locator('[data-mx-tab]').evaluate_all('(els)=>els.map(el=>el.dataset.mxTab)')==ids
        p.locator('[data-mx-tab]').first.drag_to(p.locator('[data-mx-tab]').last)
        expect(p.locator('[data-mx-tab]').first).to_have_attribute('data-mx-tab',ids[1])
        for width in [1400,390]:
            p.set_viewport_size(dict(width=width,height=920))
            p.wait_for_timeout(500)
            p.screenshot(path=str(ROOT/'work'/f'browser11-{width}.png'))
            assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
        p.keyboard.press('Alt+w')
        expect(p.locator('[data-mx-tab]')).to_have_count(1)
        p.keyboard.press('Alt+Shift+t')
        expect(p.locator('[data-mx-tab]')).to_have_count(2,timeout=25000)
        assert p.evaluate('current.screen.viewport.width')==390
        screen=p.locator('#screen')
        await_point=screen.evaluate('''el=>{
          const item=current.screen.controls.find(x=>x.kind==='fill'),v=current.screen.viewport;
          return {x:(item.x+item.w/2)*el.clientWidth/v.width,y:(item.y+item.h/2)*el.clientHeight/v.height}
        }''')
        screen.click(position=await_point)
        expect(text).to_be_focused()
        text.press('Escape')
        expect(p.locator("#toast")).to_be_hidden(timeout=7000)
        p.screenshot(path=str(ROOT/'work/browser11-phone.png'))
        def search(route):
            assert route.request.post_data_json['channel']=='web'
            route.fulfill(json={'id':'test','config':{'q':'пример','channel':'web'},'state':'done','result':{'sources':[]}})
        p.route('**/api/jobs',search)
        p.fill('#br-address','пример')
        p.press('#br-address','Enter')
        expect(p.locator('#br-results')).to_contain_text('пример')
        assert len(p.context.pages)==1
        assert not errors,errors
        print('PASS browser stable tab order, reorder, shortcuts, search field and closing',flush=True)
    except Exception:
        print(errors,p.locator('body').inner_text()[-720:],flush=True)
        p.screenshot(path=str(ROOT/'work/browser-fail.png'))
        raise
    finally:
        browser.close()
