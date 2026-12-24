"""Run only against an isolated Mango server on port 3051."""
from playwright.sync_api import sync_playwright
import os,json,time
from pathlib import Path

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROME_PATH','/usr/bin/chromium'))
    p=browser.new_page(viewport=dict(width=1380,height=920))
    p.set_default_timeout(21000)
    errors=[];requests=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('request',lambda r:requests.append(r.url))
    def show(k):
        p.goto('about:blank')
        p.goto('http://127.0.0.1:3051/agent/#'+k)
    def shot(name):
        p.wait_for_timeout(160)
        p.screenshot(path='work/'+name+'.png',full_page=True)
        assert not errors,errors
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth"),name
    def see(s):p.locator(s).first.wait_for(state='visible')
    def click(s):p.locator(s).first.click()
    def video(s):click('[data-mv="'+s+'"]')
    def editor(s):click('[data-c5="'+s+'"]')
    def panel(k):click('#creator-menu [data-key="'+k+'"]')
    def collect(s):
        with p.expect_download(timeout=32000) as result:click(s)
        return result.value.path().read_bytes()
    try:
        show('video');see('#mv-drop')
        shot('video-home')
        p.set_viewport_size(dict(width=390,height=844));shot('video-phone')
        video('demo');see('#mv-meta:not(:empty)')
        p.select_option('[name=samples]','4')
        p.uncheck('[name=voice]')
        with p.expect_response('**/video/inspect',timeout=70000) as data:click('#mv-analyse')
        r=data.value
        assert r.ok,r.text()[:320]
        d=r.json()
        assert len(d['frames'])==4 and len(d['levels'])==16
        assert 'MANGO' in d['frames'][0]['text'] and d['frames'][0]['labels'] and d['frames'][2]['delta']>30
        see('.mv-frames');shot('video-result-phone')
        p.set_viewport_size(dict(width=1380,height=920));shot('video-result')
        click('.mv-frames button:nth-child(3)');assert p.evaluate('document.querySelector("video").currentTime')==2
        for op,head in [('frame',b'\xff\xd8'),('audio',b'ID3'),('clip',b'ftyp'),('json',b'{')]:
            assert head in collect('[data-mv='+op+']')[:20],op
        print('Local OCR, CLIP, sound, timeline and four exports passed')
        video('studio');see('#raw5')
        assert 'MANGO VIDEO' in p.input_value('#raw5')
        p.fill('#title5','Проверка Mango демо')
        p.fill('#out5','Локальный черновик')
        editor('draft');see('#plan5')
        with p.expect_response('**/creator/drafts') as res:click('#plan5 [type=submit]')
        assert res.value.ok
        see('[data-c5=edit]');editor('edit')
        assert p.input_value('#plan5 textarea')=='Локальный черновик'
        p.once('dialog',lambda d:d.accept())
        with p.expect_response(lambda r:r.request.method=='DELETE') as res:editor('delete')
        assert res.value.ok
        p.wait_for_timeout(350)
        panel('cover');see('#canvas5')
        p.select_option('#pick5','1');p.wait_for_timeout(500)
        assert collect('[data-c5=png]').startswith(b'\x89PNG')
        shot('video-cover')
        panel('stats');editor('example');see('#stats5 table')
        assert '32' in p.inner_text('.metric5')
        assert p.locator('.hot5').count()==2
        p.wait_for_selector('#toast',state='hidden')
        shot('video-stats')
        p.set_viewport_size(dict(width=390,height=844));shot('video-stats-phone')
        p.set_input_files('#csv5','public/video-example.csv')
        see('#stats5 h2:has-text("Свой отчёт")')
        report=json.loads(collect('[data-c5=report]'))
        assert report['count']==8 and report['views']==32170
        panel('compare')
        for key,value in zip(['shownA','clicksA','shownB','clicksB'],['1000','40','1000','70']):p.fill('[name='+key+']',value)
        click('#ab5 [type=submit]')
        assert '3 п. п.' in p.inner_text('#ab-result')
        panel('stats')
        editor('topic');see('#raw5')
        assert 'Тема' in p.input_value('#raw5')
        with p.expect_response('**/video/assist',timeout=190000) as res:click('[data-c5=ai][data-key=keywords]')
        assert res.value.ok and res.value.json()['text']
        assert not any('vidiq' in x.split('api/')[-1] for x in requests if '/api/' in x)
        assert not any(x.startswith('https://') for x in requests)
        print('Local plan, cover, stats, Qwen and no calls to vidIQ passed')
        show('vidiq');see('#vidiq-home');shot('video-vq-phone')
        assert p.locator('[data-vq=auth]').count()==1
        show('integrations');see('[data-svc=video]');click('[data-svc=video]');see('#mv-drop')
        print('Integrations and private vidIQ page passed')
    finally:
        print('Page errors',errors)
        print('Last status',p.locator('#mv-msg,#toast,#c5-status').all_text_contents()[:4])
        p.screenshot(path='work/video-last.png')
        browser.close()

