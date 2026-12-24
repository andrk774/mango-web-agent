"""Clean browser context, no live accounts, real external calls or video playback."""
import re
import tempfile
from urllib.parse import urlsplit, parse_qs
import base64
import daily94_ui as host
from playwright.sync_api import sync_playwright, expect
host.port=3078
base='http://127.0.0.1:3078/agent/'
pic=base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=')
with tempfile.TemporaryDirectory() as tmp,host.server(tmp),sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/chromium')
    p=b.new_page(viewport={'width':390,'height':880})
    p.set_default_timeout(10000)
    errors,history,embeds,received=[],[],[],[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('request',lambda r:history.append(r.url))
    p.on('dialog',lambda d:d.accept())
    def frame(route):
        embeds.append(route.request.url)
        route.fulfill(status=200,content_type="text/html",body="<p>Fixture</p>")
    p.route('https://www.youtube.com/**',frame)
    p.route('https://www.youtube-nocookie.com/**',frame)
    p.route('https://i.ytimg.com/**',lambda r:r.fulfill(content_type='image/png',body=pic))
    probes, videos, auth=[], [], []
    def blocked(route):
        probes.append(route.request.post_data_json)
        route.fulfill(json={'state':'proxy','code':403})
    def results(route):
        body=route.request.post_data_json
        assert body['site']=='youtube'
        videos.append((body['query'],body.get('page','')))
        row={'title':'Video <i>example</i>','url':'https://www.youtube.com/watch?v=AbCDef01234',
             'text':'Channel','when':'2026-10-02'}
        route.fulfill(json={'items':[row],'note':'YouTube','nextPage':'' if body.get('page') else 'next'})
    p.route('**/api/plugins/control/youtube-site',blocked)
    p.goto(base+'#browser')
    p.fill('#br-omni','youtube.com')
    p.press('#br-omni','Enter')
    expect(p.locator('#md-route')).to_be_visible()
    expect(p.locator('#md-state')).to_contain_text('Войдите через Google')
    expect(p.locator('#md-method')).to_have_value('google')
    expect(p.locator('#br-omni')).to_have_value('https://youtube.com/')
    assert probes==[{}] and not any(u.endswith('/api/jobs') for u in history)
    p.fill('#br-omni','https://youtu.be/AbCDef01234?t=55')
    p.press('#br-omni','Enter')
    expect(p.frame_locator('#md-player iframe').locator('p')).to_have_text('Fixture')
    assert len(embeds)==1
    api=urlsplit(embeds[0])
    assert api.hostname=='www.youtube-nocookie.com' and api.path=='/embed/AbCDef01234'
    params=parse_qs(api.query)
    assert params['start']==['55'] and params['enablejsapi']==['1'] and params['origin']==[base[:-7]]
    frame_ui=p.locator('#md-player iframe').element_handle().content_frame()
    def event(page, t, state=1):
        page.evaluate('''([t,state])=>parent.postMessage(JSON.stringify({event:'infoDelivery',
            info:{currentTime:t,playerState:state}}),'*')''',[t,state])
    for t in (0,2,4):event(p,t)
    expect(p.locator('#md-status')).not_to_contain_text('Идёт воспроизведение')
    for t in (0,50,80):event(frame_ui,t)
    expect(p.locator('#md-status')).not_to_contain_text('Идёт воспроизведение')
    event(frame_ui,80,3)
    expect(p.locator('#md-status')).to_contain_text('Буферизация')
    for t in (80,80.8,81.6,82.4):
        event(frame_ui,t)
        p.wait_for_timeout(715)
    expect(p.locator('#md-status')).to_contain_text('Идёт воспроизведение')
    event(frame_ui,82.5,2)
    expect(p.locator('#md-status')).to_contain_text('Пауза')
    p.click('#md-switch')
    expect(p.locator('#md-player iframe')).to_have_attribute('src',re.compile('^https://www[.]youtube[.]com/embed/AbCDef01234[?]'))
    assert 'start=82' in p.locator('#md-player iframe').get_attribute('src')
    p.click('#md-close')
    p.click('#md-check')
    expect(p.locator('#md-player iframe')).to_have_attribute('src',re.compile('/embed/jNQXAC9IVRw[?]'))
    p.click('#md-close')
    assert not p.locator('#md-player iframe').count()
    p.click('#md-google')
    expect(p.locator('#cn-modal')).to_be_visible()
    assert p.locator('[name=cn-scope]:checked').evaluate_all('xs=>xs.map(x=>x.value)')==['youtube']
    p.click('[data-ca=close]')
    p.goto(base+'#media/reddit')
    expect(p.locator('#media12 [aria-current]')).to_have_attribute('href','#media/reddit')
    def signed(route):
        data=route.request.post_data_json
        if route.request.url.endswith('/media-search'):
            assert data['token']=='EXAMPLE_DUMMY' and data['approved']
            received.append(data['query'])
            return route.fulfill(json=dict(items=[],note='Signed'))
        if data.get('view')=='select':
            return route.fulfill(json=dict(picker='https://photospicker.google.com/picker',interval=3,timeout=45))
        if data.get('view')=='pending':
            return route.fulfill(json=dict(view='photos',label='Google Фото',rows=[{'Файл':'Test photo','Тип':'image/png','Дата':'2026-10-01'}]))
        return route.fulfill(json={'accounts':{'google':{'label':'Demo','seconds':3600,'scopes':['photos']}}})
    p.route('**/api/integrations/connect/*',signed)
    p.select_option('#md-method','reddit')
    p.fill('#md-query','Mango')
    p.fill('#md-token','EXAMPLE_DUMMY')
    p.click('#md-find')
    expect(p.locator('#md-state')).to_contain_text('Signed')
    assert received==['Mango'] and p.input_value('#md-token')==''
    assert 'EXAMPLE_DUMMY' not in p.evaluate('JSON.stringify([localStorage,sessionStorage])')
    p.click('a[href="#media/bluesky"]')
    expect(p.locator('#md-method')).to_have_value('actors')
    def public(route):
        d=route.request.post_data_json
        r={'title':'Public','url':'https://bsky.app/profile/bsky.app','text':'<b>Fixture</b>'}
        if d['method']=='actors': r['handle']='bsky.app'
        else: assert d['method']=='feed' and d['query']=='bsky.app'
        route.fulfill(json=dict(note='Bluesky',items=[r]))
    p.route('**/api/media/search',public)
    p.fill('#md-query','Mango')
    p.click('#md-find')
    p.click('#md-results button')
    expect(p.locator('#md-results p')).to_have_text('<b>Fixture</b>')
    assert not p.locator('#md-results b').count()
    p.click('a[href="#media/photos"]')
    p.set_input_files('#md-files',dict(name='local-mango.png',mimeType='image/png',buffer=pic))
    expect(p.locator('#md-results img')).to_be_visible()
    assert p.locator('#md-results img').evaluate('img=>img.src.startsWith("blob:")')
    for w in (320,390,760,1330):
        p.set_viewport_size(dict(width=w,height=880))
        p.wait_for_timeout(350)
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),w
    p.click('#md-clear')
    assert not p.locator('#md-results img').count()
    p.click('#md-google')
    p.click('[data-ca=select]')
    expect(p.locator('#cn-output a')).to_have_attribute('href','https://photospicker.google.com/picker')
    expect(p.locator('#cn-list')).to_contain_text('Test photo',timeout=8500)
    assert not any('EXAMPLE_DUMMY' in u or 'local-mango' in u for u in history)
    p.click('[data-ca=close]')
    p.unroute('**/api/integrations/connect/*')
    granted=[]
    def google(route):
        data=route.request.post_data_json
        op=route.request.url.split('/')[-1]
        if op=='oauth':
            assert set(data)=={'tab','scopes','redirect'}
            assert data['redirect']==base+'google-return.html'
            auth.append(data['scopes'])
            return route.fulfill(json={'url':'https://accounts.google.com/o/oauth2/v2/auth?state=fixture'})
        if op=='return':
            assert data['state']=='fixture' and data['code']=='fixture'
            granted.append(True)
        route.fulfill(json={'mediaRedirect':base+'google-return.html','oauthConfigured':True,
            'accounts':{'google':{'label':'Demo','seconds':3300,'scopes':['photos','youtube']}} if granted else {}})
    p.route('**/api/integrations/connect/*',google)
    p.route('https://accounts.google.com/**',lambda r:r.fulfill(status=302,headers={'location':base+'google-return.html?code=fixture&state=fixture'}))
    p.route('**/api/integrations/connect/media-search',results)
    p.goto(base+'#google-media')
    expect(p.locator('#cn-google-media')).to_be_visible()
    expect(p.locator('#cn-google-media [name=cn-scope]:checked')).to_have_count(2)
    p.click('[data-ca=oauth]')
    expect(p.locator('[data-ca=yt-open]')).to_be_visible(timeout=13000)
    assert granted==[True] and 'fixture' not in p.url
    p.click('[data-ca=yt-open]')
    expect(p.locator('#md-method')).to_have_value('google')
    expect(p.locator('#md-results article')).to_have_count(1)
    assert videos==[('','')] and auth==[['photos','youtube']]
    p.click('#md-more')
    expect(p.locator('#md-results article')).to_have_count(2)
    expect(p.locator('#md-more')).to_be_hidden()
    assert videos[-1]==('','next')
    expect(p.locator('#md-results h3').first).to_have_text('Video <i>example</i>')
    assert not p.locator('#md-results i').count()
    p.click('#md-results article:first-child button')
    expect(p.frame_locator('#md-player iframe').locator('p')).to_have_text('Fixture')
    p.click('#md-close')
    for width in (320,390,760,1330):
        p.set_viewport_size(dict(width=width,height=880))
        p.wait_for_timeout(220)
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),width
    granted.clear()
    p.fill('#br-omni','https://m.youtube.com/results?search_query=mango+test')
    p.press('#br-omni','Enter')
    expect(p.locator('#md-query')).to_have_value('mango test')
    expect(p.locator('#md-state')).to_contain_text('Войдите через Google')
    p.click('#md-find')
    p.click('[data-ca=oauth]')
    expect(p.locator('#md-results article')).to_have_count(1,timeout=12000)
    assert auth[-1]==['youtube'] and videos[-1]==('mango test','')
    assert p.evaluate('sessionStorage.getItem("mango.youtube.resume")') is None
    assert probes==[{},{}] and not any(u.endswith('/api/jobs') for u in history)
    assert len(p.context.pages)==1
    p.fill('#br-omni','https://bsky.app/')
    sent=[]
    def opened(route):
        if route.request.method!='POST':return route.continue_()
        sent.extend(route.request.post_data_json['urls'])
        route.fulfill(status=400,json={'detail':'Fixture'})
    p.route('**/api/jobs',opened)
    with p.expect_response('**/api/jobs'):p.press('#br-omni','Enter')
    assert sent==['https://bsky.app/']
    p.goto(base+'#media/youtube/test')
    expect(p.locator('#md-player iframe')).to_have_attribute('src',re.compile('/embed/jNQXAC9IVRw[?]'))
    for width in (320,390,760,1330):
        p.set_viewport_size(dict(width=width,height=880))
        p.wait_for_timeout(260)
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),width
    assert not errors,errors
    b.close()
print('Media routes, embedded fixture, OAuth scopes, local photos, Picker and Bluesky passed')
