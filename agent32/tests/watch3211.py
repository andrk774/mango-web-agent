"""Offline monitoring regression tests, isolated SQLite file and intercepted tab requests."""
import asyncio
from pathlib import Path
import sys
import tempfile

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import app
from browser import Browser
from net import Problem
import webtools33 as tools


async def state_and_prices(folder):
    app.DB=Path(folder)/'watch.sqlite'
    app.init_db()
    try:
        m=dict(id='watch',name='Price',running=True,active=False,next=app.now()+600,
               status='Без изменений',job='interrupted',watch33={'mode':'prices'},changes=0)
        app.save('monitor',m,{'baseline':'980 ₽\n1 200,50 €','history':[]})
        app.save('job',dict(id=m['job'],monitor=m['id'],state='running',mode='fetch'))
        app.db.close()
        app.init_db()
        restored=(await app.state())['monitors'][0]
        assert 'прервана' in restored['status'] and not restored['running']
        assert not restored['active'] and restored['next']==m['next']
        assert (await app.watch_history(m['id']))['status']==restored['status']
        # A result older than the 100 most recent jobs is still available.
        for i in range(110):
            app.save('job',dict(id=f'extra-{i}',state='done'))
        assert (await app.state())['monitors'][0]['job']=='interrupted'
        await app.drop_job(m['job'])
        assert not (await app.state())['monitors'][0].get('job')
        assert (await app.watch_history(m['id']))['baseline'].startswith('980 ₽')

        def compare(text,status):
            result={'docs':[{'text':text}]}
            app.diff_monitor(m['id'],result)
            assert result['comparison']==status, result
            return result['difference']
        assert not compare('980,00 RUB\n€1,200.50','Без изменений')
        first=await app.watch_history(m['id'])
        assert first['checked'] and not first['history'] and '€1,200.50' in first['baseline']
        diff=compare('980₽\n1.200,51 EUR','Есть изменения')
        assert 'строке 2.' in diff and '1.200,51' in diff
        compare('980 ₸\n1.200,51 EUR','Есть изменения')
        compare('1.200,51 EUR\n980 ₸','Есть изменения')
        assert len((await app.watch_history(m['id']))['history'])==3
        print('PASS restart, pause, old result, deleted job, history, prices and currency')
    finally:
        app.db.close()


class LocalSite:
    def __init__(self):
        self.reader=self
        self.redirect=''

    async def read(self,url,*args,**kwargs):
        assert url=='https://example.org/item'
        body='<p class="price">980 RUB</p>'
        if self.redirect=='history':
            body+="<script>history.replaceState(null,'','/other-product')</script>"
        if self.redirect=='network':
            url='https://example.org/other-product'
        return {'url':url,'status':200,'headers':{'content-type':'text/html; charset=utf-8'},'body':body.encode()}


async def redirects():
    site=LocalSite()
    browser=Browser(site)
    cmd=app.Command(mode='fetch',urls=['https://example.org/item'],include='.price')
    try:
        result=await tools.collect(browser,cmd,{'mode':'prices'})
        assert result['docs'][0]['text']=='980 RUB'
        for site.redirect in ('network','history'):
            try:
                await tools.collect(browser,cmd,{'mode':'prices'})
            except Problem as exc:
                assert 'Переадресация' in str(exc), exc
            else:
                raise AssertionError('Accepted a different product after '+site.redirect)
        print('PASS regular page, network redirect and history.replaceState')
    finally:
        await browser.close()


if __name__=='__main__':
    with tempfile.TemporaryDirectory() as folder:
        asyncio.run(state_and_prices(folder))
    asyncio.run(redirects())
