"""Network faults with the offline channel fixture and a disposable browser."""
from collections import Counter
import json
from pathlib import Path
import tempfile
from playwright.sync_api import expect, sync_playwright

import channel93_test as fixture
from personal93_test import ROOT, base, close_view, server

def main():
    with tempfile.TemporaryDirectory(dir=ROOT/'work') as temp, server(Path(temp),fixture.__file__), sync_playwright() as pw:
        browser=pw.chromium.launch(headless=True,executable_path='/usr/bin/chromium')
        p=browser.new_page(viewport={'width':360,'height':780})
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        seen=Counter()
        faults={'challenge':['503'],'open':['401','cf'],'frame':['empty','broken'],'studyCheck':['badhtml'],'studyStep':['429']}
        def intercept(route):
            op='challenge' if route.request.url.endswith('/challenge') else json.loads(route.request.post_data_json['request'])[1]
            seen[op]+=1
            f=faults.get(op)
            if not f:
                return route.continue_()
            kind=f.pop(0)
            if kind=='cf':
                return route.fulfill(status=502,json={"detail":"The origin web server returned an invalid or incomplete response to Cloudflare."})
            if kind=='drop':
                # Complete the action at the server, but lose its reply.
                upstream=route.fetch()
                assert upstream.ok,(op,upstream.status)
                return route.abort('connectionreset')
            if kind=='broken':
                return route.fulfill(status=200,content_type='application/json',body='{"frame":"')
            if kind=='empty':
                return route.fulfill(status=204,body='')
            return route.fulfill(status=200 if kind=='badhtml' else int(kind),content_type='text/html',
                                 headers={'Retry-After':'1'},body='<html>Gateway page not to display</html>')
        p.route('**/api/personal/telegram/*',intercept)
        p.goto(base+'#personal-telegram')
        expect(p.locator('#pt-retry')).to_be_visible(timeout=15000)
        expect(p.locator('#pt-status')).to_contain_text('401')
        expect(p.locator('#pt-status')).to_contain_text('ChatGPT')
        expect(p.locator('#pt-cloud')).to_be_visible()
        assert seen['open']==1
        p.click('#pt-retry')
        expect(p.locator('#pt-retry')).to_be_visible(timeout=9000)
        expect(p.locator('#pt-status')).to_contain_text('502')
        expect(p.locator('#pt-status')).not_to_contain_text('origin web server')
        expect(p.locator('#pt-cloud')).to_be_hidden()
        assert seen['open']==2
        p.click('#pt-reload')
        expect(p.locator('#pt-frame')).to_be_visible(timeout=30000)
        assert seen['open']==3 and seen['frame']>=3
        print('503 challenge, empty and broken frame recovered',flush=True)
        faults['tap']=['drop']
        p.click('#pt-frame')
        expect(p.locator('#pt-retry')).to_be_visible(timeout=9000)
        assert seen['tap']==1
        p.click('#pt-retry')
        expect(p.locator('#pt-frame')).to_be_visible(timeout=9000)
        assert seen['tap']==1 and seen['open']==3
        print('Lost click reply does not repeat the click or reset the view',flush=True)
        p.click('#pt-read')
        expect(p.locator('#ch-allow')).to_be_visible(timeout=9000)
        faults['studyBegin']=['drop']
        p.click('#ch-allow')
        expect(p.locator('#ch-title')).to_contain_text('обе границы',timeout=21000)
        expect(p.locator('#ch-answer')).to_contain_text('Обзор канала',timeout=8500)
        assert seen['studyBegin']==1 and seen['studyCheck']==2
        print('HTML response, dropped confirmation and 429 recovered with one consent',flush=True)
        faults['studyPosts']=['401']
        p.fill('#ch-query','дуб')
        p.click('#ch-find')
        expect(p.locator('#ch-network')).to_contain_text('401')
        expect(p.locator('#ch-stats')).to_contain_text('Публикации 16')
        p.click('#ch-network button')
        expect(p.locator('#ch-posts')).to_contain_text('Дуб в парке')
        faults['studyDeep']=['drop']
        p.click('#ch-deep')
        expect(p.locator('#ch-detail')).to_contain_text('15 из 15',timeout=9000)
        assert seen['studyDeep']==1 and not seen['studyStop']
        print('Access page preserves report and approval. No duplicate inference',flush=True)
        p.click('#ch-clear')
        expect(p.locator('#pt-frame')).to_be_visible(timeout=9000)
        faults['studyCheck']=['401']
        p.click('#pt-read')
        expect(p.locator('#pt-retry')).to_be_visible(timeout=9000)
        assert p.inner_text('#pt-view').count('HTTP 401')==1
        assert 'Gateway page' not in p.inner_text('#pt-view')
        p.click('#pt-retry')
        expect(p.locator('#pt-frame')).to_be_visible(timeout=9000)
        assert seen['open']==3
        assert not errors,errors
        close_view(p)
        print('Single access notice, recovery on same device, clean close',flush=True)
        browser.close()

if __name__=='__main__':main()
