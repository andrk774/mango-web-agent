"""Offline Web A fixture and two Chromium processes. No account is used."""
import asyncio
import os
from pathlib import Path
import sys
import tempfile
from playwright.sync_api import sync_playwright, expect

from personal93_test import server, close_view, ROOT
import personal93_test as fixture
from channel93_test import FIXTURE, demo_infer
from attachments12 import Attachments
from channel93 import READ_PAGE, TITLE

fixture.port = 3063
sample = 'Только во вложении ' + 'м' * 1600 + ' конец испытания'
html = FIXTURE.replace('</script>', r"""
const testBlob=URL.createObjectURL(new Blob(['Только во вложении '+'м'.repeat(1600)+' конец испытания'],{type:'text/plain'}));
const hiddenBlob=URL.createObjectURL(new Blob(['ЗАПРЕЩЕНО'],{type:'text/plain'}));
const originalFetch=window.fetch; window.fetched=[];
window.fetch=async (url,options)=>{window.fetched.push(url);return originalFetch(url,options)};
const fill=()=>{
  const row=document.querySelector('[data-message-id="10"]');
  row.insertAdjacentHTML('beforeend','<a download href="'+testBlob+'">Файл</a>'+
    '<a download href="https://example.com/test">network</a><div class="spoiler"><a download href="'+hiddenBlob+'">secret</a></div>'+
    '<div class="MessageReply"><a download href="'+hiddenBlob+'">reply</a></div>');
  document.querySelector('[data-message-id="8"]').insertAdjacentHTML('beforeend','<a hidden download href="'+hiddenBlob+'">Hidden</a>');
};
const orig=render;
render=from=>{orig(from);fill()};
fill();
</script>""")

if __name__=='__main__' and sys.argv[1:]==['serve']:
    import uvicorn, app, personal93
    async def intercept(route):
        if route.request.url==personal93.URL:
            return await route.fulfill(status=200,content_type="text/html",body=html)
        await route.abort()
    personal93.restrict=intercept
    personal93.personal.infer=demo_infer
    os.umask(0o077)
    uvicorn.run(app.app,host="127.0.0.1",port=fixture.port,access_log=False,log_level="warning")
    raise SystemExit


def main():
    with tempfile.TemporaryDirectory(dir=ROOT/'work') as temp, sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path='/usr/bin/chromium')
        page=browser.new_page()
        page.route('**/*',lambda route:route.fulfill(content_type='text/html',body=html))
        page.goto('https://web.telegram.org/a/')
        args=dict(mode='history',seen=[],peer='-1005123456789',title=TITLE)
        assert not page.evaluate(READ_PAGE,args)['files']
        assert page.evaluate('fetched.length')==0
        media=Attachments()
        args['media']=media.allowance()
        result=page.evaluate(READ_PAGE,args)
        assert len(result['files'])==1 and 'encoded' in result['files'][0],result.get('files')
        assert page.evaluate('fetched.length===1 && fetched[0]===testBlob')
        page.evaluate('list.classList.add("is-protected")')
        assert page.evaluate(READ_PAGE,args)==dict(error='protected')
        page.evaluate('list.classList.remove("is-protected");document.querySelector(\'[data-message-id="10"]\').classList.remove("allow-selection")')
        assert not page.evaluate(READ_PAGE,dict(args,skipPending=True))['files']
        assert page.evaluate('fetched.length')==1
        page.evaluate('render(7);window.fetch=(...a)=>{location.hash="-1005123456788";return originalFetch(...a)}')
        assert page.evaluate(READ_PAGE,args)==dict(error='scope')
        page.close()
        print('Consent, scope, protection, spoiler, hidden, quote and external link checks passed')
        with server(Path(temp), __file__):
            p=browser.new_page(viewport={'width':412,'height':880})
            errors=[]
            p.on('pageerror',lambda e:errors.append(str(e)))
            p.goto('http://127.0.0.1:3063/agent/#personal-telegram')
            p.click('#pt-channels',timeout=22000)
            expect(p.locator('#ch-verified')).to_contain_text('подписок — 2')
            expect(p.locator('#ch-directory label')).to_have_count(2)
            expect(p.locator('#ch-auto-files')).to_have_count(0)
            p.locator('#ch-directory button').first.click()
            p.click('#pt-read')
            expect(p.locator('#ch-auto-files')).not_to_be_checked()
            p.check('#ch-auto-files')
            p.check('#ch-autosave')
            p.click('#ch-allow')
            expect(p.locator('#ch-file-count')).to_contain_text('Разобрано — 1',timeout=32000)
            expect(p.locator('#ch-file-items details')).to_have_count(1)
            p.click('#ch-file-items summary')
            expect(p.locator('#ch-file-items p')).to_contain_text('Только во вложении')
            assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
            with p.expect_download() as download:
                p.click('#ch-file-items button')
            assert download.value.path().read_text()==sample
            with p.expect_download() as report:
                p.click('#ch-save')
            text=report.value.path().read_text()
            assert sample[:90] in text and 'ЗАПРЕЩЕНО' not in text and 'конец испытания' not in text
            p.click('#ch-clear')
            expect(p.locator('#ch-file-items')).to_have_count(0)
            close_view(p)
            assert not errors,errors
        for path in Path(temp).glob('demo.sqlite*'):
            assert sample[:50].encode() not in path.read_bytes()
        browser.close()
    print('Mobile: subscription count, explicit grant, extraction, report, full download and clean DB OK')

if __name__=='__main__':
    main()
