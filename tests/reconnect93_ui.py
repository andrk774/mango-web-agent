"""Local outage + return to Telegram using only the offline colour test profile."""
import json, tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from personal93_test import ROOT, server, base, close_view, check_color


def main():
    with tempfile.TemporaryDirectory(dir=ROOT/'work') as temp, server(Path(temp)), sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path='/usr/bin/chromium',headless=True)
        p=browser.new_page(viewport={'width':360,'height':795})
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.goto(base+'#browser')
        p.wait_for_selector('#br-omni')
        p.evaluate("navigator.serviceWorker.ready.then(()=>true)")
        p.wait_for_function('!!navigator.serviceWorker.controller')
        p.context.set_offline(True)
        p.goto('about:blank')
        p.goto(base+'#personal-telegram')
        expect(p.locator('#reconnect-title')).to_contain_text('Личный Telegram')
        assert not p.locator('#rt-try').count()
        p.reload()
        expect(p.locator('#reconnect-title')).to_be_visible()
        p.context.set_offline(False)
        check_color(p,False)
        assert p.url.endswith('#personal-telegram')
        with p.expect_response(lambda r:r.url.endswith('/personal/telegram/view') and
            json.loads(r.request.post_data_json['request'])[1]=='frame' and
            'known' in json.loads(r.request.post_data_json['request'])[2],timeout=10000) as reply:
            pass
        data=reply.value.json()
        assert data.get('unchanged') and 'frame' not in data, data.keys()
        print('Unchanged frame response:',len(reply.value.body()),'bytes',flush=True)
        p.click('#pt-frame')
        check_color(p,True)
        close_view(p)
        p.goto('about:blank')
        p.goto(base+'#personal-telegram')
        check_color(p,True)
        close_view(p)
        print('Offline to Telegram, resume, changed frame and saved profile OK',flush=True)
        p.context.set_offline(True)
        p.goto('about:blank')
        p.goto(base+'#browser')
        expect(p.locator('#reconnect-title')).to_contain_text('Браузер')
        p.click('#offline-tools')
        expect(p.locator('#rt-try')).to_be_visible()
        p.context.set_offline(False)
        assert 'router-offline.html' in p.url
        p.goto(base+'#browser')
        p.wait_for_selector('#br-omni')
        p.evaluate('window.open=(url)=>window.popup=url')
        for width in [360,1300]:
            p.set_viewport_size({'width':width,'height':810})
            p.locator('#yt-links summary').click()
            assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
            links=p.locator('#yt-links a').evaluate_all('nodes=>nodes.map(a=>a.href)')
            assert any('product/youtube' in s for s in links)
            assert any('page=youtube_likes' in s for s in links)
            assert any('page=youtube_subscriptions' in s for s in links)
            p.locator('#yt-links summary').click()
            for field,url in [('#br-omni','https://www.youtube.com/feed/history'),('#urls','https://one.google.com/storage?g1_landing_page=6')]:
                p.fill(field,url)
                p.press(field,'Enter')
                p.wait_for_function('url=>window.popup===url',arg=url,timeout=3000)
                p.evaluate('window.popup=null')
        # Site appears accessible, then the actual browser job fails.
        p.route('**/api/plugins/control/youtube-site',lambda r:r.fulfill(json=dict(state='ok',code=200)))
        p.fill('#urls','https://www.youtube.com/')
        p.click('[data-br=bookmark]')
        requests=[]
        def deny(route):
            if route.request.method!='POST':return route.continue_()
            requests.extend(route.request.post_data_json['urls'])
            route.fulfill(json={'id':'7'*20})
        p.route('**/api/jobs',deny)
        p.route('**/api/jobs/'+'7'*20,lambda r:r.fulfill(json=dict(id='7'*20,mode='browser',state='error',title='YouTube',
            created=1750000000,config={'urls':requests,'mode':'browser'},message='Сетевой прокси · HTTP 403')))
        p.click('#br-stars [data-br=open]')
        expect(p.locator('.br-recover')).to_be_visible()
        expect(p.locator('#br-omni')).to_have_value('https://www.youtube.com/')
        assert requests==['https://www.youtube.com/'] and not p.evaluate('window.popup')
        p.click('[data-recover=media]')
        expect(p.locator('#md-form')).to_be_visible()
        assert p.url.endswith('#media/youtube') and not p.evaluate('window.popup')
        assert not errors, errors
        print('Offline tools, direct Google links, mobile/desktop and bookmarks OK')
        browser.close()


if __name__=='__main__': main()
