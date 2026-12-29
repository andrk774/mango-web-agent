"""Offline regression checks for the reader, watches and persistent change history."""
import asyncio
import os
from pathlib import Path
import shutil
import sys
import tempfile
from types import SimpleNamespace
from unittest.mock import patch

from playwright.async_api import async_playwright

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import webtools33 as tools
from net import Problem


async def expect_error(task, fragment):
    try:
        await task
    except Problem as exc:
        assert fragment in str(exc), str(exc)
    else:
        raise AssertionError('Expected error '+fragment)


async def check_page():
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(executable_path=os.getenv('CHROME_PATH') or shutil.which('chromium'))
        page = await browser.new_page(service_workers='block')
        requests = []
        page.on('request', lambda req: requests.append(req.url))
        await page.route('**/*', lambda r: r.abort())
        try:
            para = 'В декабре в саду закрыли теплицы. Молодые саженцы пересадили, проверили влажность и обрезали старые ветки. '
            await page.set_content(
                '<html lang="ru"><head><title>Работы в саду зимой</title><meta name="author" content="Садовник"></head>'
                '<body><main><article><h1>Работы в саду зимой</h1>'+('<p>'+para*3+'</p>')*4+
                '<textarea>private</textarea><input value="private"><div contenteditable>private</div>'
                '<p hidden>private</p><form><input type="password" value="private"></form>'
                '</article></main><div class="box"><span class="amount">1 250,90 ₽</span>'
                '<b hidden>5000 ₽</b><i style="display:none">999 ₽</i></div>'
                '<div class="box"><span>€ 88.50</span></div><p>Порог 37</p><p>₽ 18</p>'
                '<script>window.Readability = null; window.document.querySelectorAll=()=>[];</script></body></html>')
            article = await tools.read(page)
            assert article['reader'] and 'саженцы' in article['text'] and 'private' not in str(article)
            assert await tools.observe(page,'.box, .amount','prices')=='1 250,90 ₽\n€ 88.50'
            assert (await tools.observe(page,'body','prices')).endswith('₽ 18')
            assert 'private' not in await tools.observe(page,'body','text')
            await expect_error(tools.observe(page,'[','text'),'CSS')
            await expect_error(tools.observe(page,'h1','prices'),'валютой')
            await expect_error(tools.observe(page,'.absent','text'),'не найден')
            tab = SimpleNamespace(url='https://demo.mango.example/',p=page)
            saved = []
            def call(action, **kwargs):
                req=tools.Request(page=tab.url,action=action,mode='prices',selector='.amount',**kwargs)
                return tools.handle(req,tab,lambda: True,lambda *args:saved.append(args))
            preview=await call('preview')
            await page.evaluate("document.querySelector('.amount').textContent='890 ₽'")
            await expect_error(call('watch',revision=preview['revision']),'изменились')
            assert not saved
            await call('watch',revision=(await call('preview'))['revision'])
            assert saved[0][1:] == ('890 ₽','demo.mango.example')
            assert not requests, requests
            print('PASS Mozilla reader, isolated page, hidden fields, CSS, currency, stale preview')
        finally:
            await browser.close()


async def check_history(folder):
    import app
    app.DB=Path(folder)/'watch.sqlite'
    app.init_db()
    try:
        # Re-open with the selected display settings, but without the tab's cookie jar.
        tab=SimpleNamespace(lang='fr',layout='phone',profile={'zone':'Europe/Paris','name':'private'})
        req=tools.Request(action='watch',page=app.DEMO,mode='prices')
        with patch.object(app,'persist_job',return_value={'id':'sample'}):
            key=app.start_watch33(req,'980 ₽','demo.mango.example',tab)['id']
            try:
                app.start_watch33(req,'980 ₽','demo.mango.example',tab)
            except Problem as exc:
                assert 'уже есть' in str(exc)
            else:
                raise AssertionError('duplicate watch was accepted')
        record=app.get('monitor',key)
        cfg=app.Command(**record['config'])
        assert (cfg.lang,cfg.layout,cfg.profile,record['watch33']['display_zone'])==('fr','phone','','Europe/Paris')
        assert 'private' not in str(record)
        assert app.payload('monitor',key)=={'baseline':'980 ₽','history':[]}
        print('PASS phone layout, language, display zone, no profile, no duplicate')
        m={'id':'watch','name':'Watch','watch33':{'mode':'text'},'changes':0}
        def compare(value):
            out={'docs':[{'text':value}]}
            app.diff_monitor(m['id'],out)
            return out
        old='x'*6000+'old'
        app.save('monitor',m,{'baseline':old,'history':[]})
        assert compare(old)['comparison']=='Без изменений'
        diff=compare('x'*6000+'new')
        assert 'old' in diff['difference'] and 'new' in diff['difference']
        assert 'new' in (await app.watch_history('watch'))['history'][0]['diff']
        for i in range(15):
            assert compare(str(i))['comparison']=='Есть изменения'
        before=await app.watch_history('watch')
        assert len(before['history'])==12 and before['baseline']=='14'
        assert compare('14')['comparison']=='Без изменений'
        # A failed or interrupted check may change status but cannot reset stored values.
        entry=app.get('monitor','watch')
        entry.update(status='Нет сети',running=True)
        app.save('monitor',entry)
        app.db.close()
        app.init_db()
        after=await app.watch_history('watch')
        assert after['history']==before['history'] and after['baseline']=='14'
        recovered=app.get('monitor','watch')
        assert recovered['changes']==16 and not recovered['running']
        print('PASS first difference beyond 4k, 12 entries, no false change, failure and restart')
    finally:
        app.db.close()


if __name__=='__main__':
    asyncio.run(check_page())
    with tempfile.TemporaryDirectory() as folder:
        asyncio.run(check_history(folder))
