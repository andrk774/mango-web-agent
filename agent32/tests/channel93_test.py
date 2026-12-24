"""Isolated Web A look-alike. No actual Telegram profiles, servers or messages."""
import asyncio
import os
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import AsyncMock

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from fastapi import HTTPException
from playwright.sync_api import expect, sync_playwright
import channel93 as ch
from personal93 import Viewer
from personal93_test import base, server, close_view

FIXTURE = """<!doctype html><meta charset="utf-8">
<style>body{margin:0}.MessageList{height:420px;overflow:auto}.Message{height:185px}.MessageMeta{color:#777}</style>
<div class="text-content">ЛИЧНЫЙ ЧАТ</div>
<div id="MiddleColumn">
<div class="MiddleHeader"><div class="ChatInfo"><h3 class="fullName">Последний Оплот Безопасности</h3>
<span class="status">12 500 подписчиков</span></div></div>
<div class="MessageList"><div class="messages-container"></div></div></div>
<div id="LeftColumn"><div id="LeftMainHeader"><input id="telegram-search-input" onfocus="document.querySelector('.LeftSearch').hidden=false"></div>
<div class="LeftSearch" hidden><div class="left-search-tab-list"><button onclick="document.querySelector('#mine').hidden=false">Каналы</button></div>
<div id="mine" class="search-island search-section" hidden>
<h3 class="section-heading"><a class="Link" onclick="document.getElementById('extra').hidden=false;this.remove()">Показать ещё</a>Мои каналы</h3>
<div class="search-result ListItem-button" data-testid="search-chat--1005123456789"><div class="ChatInfo"><b class="fullName">Последний Оплот Безопасности</b></div></div>
<div id="extra" hidden class="search-result ListItem-button" data-testid="search-chat--1005123456788"><div class="ChatInfo"><b class="fullName">Учебный канал</b></div></div>
</div>
<div class="search-island search-section"><h3 class="section-heading">Рекомендации</h3>
<div class="search-result ListItem-button" data-testid="search-chat--1005123456787"><div class="ChatInfo"><b class="fullName">Не подписан</b></div></div></div>
</div></div>
<script>
location.hash='-1005123456789';
const list=document.querySelector('.MessageList'), holder=list.firstChild;
function render(from){
 const items=Array.from({length:10},(_,i)=>from+i).map(n=>
   '<div class="Message message-list-item allow-selection" data-message-id="'+n+'">'+
   (n===8?'':'<div class="text-content">Текст № '+n+' Telegram и ИИ. '+
     (n===1?'Дуб в парке &lt;button id="bad"&gt;':'')+
     '<span class="MessageMeta"><span class="message-time" title="12.03.2026">ЛИШНЕЕ</span></span><span style="display:none">СКРЫТО</span><span class="spoiler">СКРЫТО</span></div>')+
   '</div>');
 holder.innerHTML=items.join('')+(from===7?'<div class="list-bottom-marker"></div>':'');
 list.scrollTop=from===7?520:250;
}
render(7);
document.querySelector('#mine').onclick=e=>{
 const row=e.target.closest('.search-result');if(!row)return;location.hash=row.dataset.testid.slice('search-chat-'.length);
 document.querySelector('#MiddleColumn .fullName').textContent=location.hash.endsWith('8')?'Учебный канал':'Последний Оплот Безопасности';
 render(7);
};
list.onscroll=()=>{if(list.scrollTop<3&&holder.firstChild.dataset.messageId==='7')render(1)};
</script>"""

async def demo_infer(prompt, evidence):
    assert not any(term in str(evidence) for term in ('ЛИЧНЫЙ ЧАТ','ЛИШНЕЕ','СКРЫТО'))
    await asyncio.sleep(.05)
    if isinstance(evidence,list):
        return 'Конспект '+str(evidence[0][0]), [len(body) for _,body in evidence]
    return 'Ответ на вопрос' if 'Дуб' in prompt else 'Обзор канала'

if __name__=='__main__' and sys.argv[1:]==['serve']:
    import uvicorn, app, personal93
    async def offline(route):
        if route.request.url==personal93.URL:
            return await route.fulfill(status=200,content_type='text/html',body=FIXTURE)
        await route.abort()
    personal93.restrict=offline
    personal93.personal.infer=demo_infer
    os.umask(0o077)
    uvicorn.run(app.app,host='127.0.0.1',port=3054,access_log=False,log_level='warning')
    raise SystemExit


class State(unittest.IsolatedAsyncioTestCase):
    async def test_consent_and_revoke(self):
        page=AsyncMock()
        page.evaluate.return_value=dict(peer='-10012345678',title=ch.TITLE)
        v=Viewer(None,page)
        with self.assertRaises(HTTPException):
            await v.perform('studyStep',{})
        check=await v.perform('studyCheck',{})
        self.assertEqual(page.evaluate.call_args.args[1]['mode'],'check')
        for bad in [dict(consent=False),dict(peer='-1008888888'),dict(title='Другой')]:
            with self.assertRaises(HTTPException):
                await v.perform('studyBegin',{**check,'consent':True,**bad})
            self.assertIsNone(v.study)
            check=await v.perform('studyCheck',{})
        await v.perform('studyBegin',{**check,'consent':True})
        page.evaluate.return_value=dict(error='scope')
        with self.assertRaises(HTTPException):
            await v.perform('studyStep',check)
        self.assertIsNone(v.study)
        page.evaluate.return_value=dict(peer='-10012345678',title=ch.TITLE)
        check=await v.perform('studyCheck',{})
        v.study.touched-=61
        with self.assertRaises(HTTPException):
            await v.perform('studyBegin',{**check,'consent':True})
        self.assertIsNone(v.study)

    async def test_consent_scope_and_cleanup(self):
        page=AsyncMock()
        page.evaluate.return_value=dict(peer='-10012345678',title=ch.TITLE)
        v=Viewer(None,page)
        check=await v.perform('studyCheck',{})
        await v.perform('studyBegin',{**check,'consent':True})
        study=v.study
        study.posts[1]=dict(text='test')
        await v.perform('studyStop',check)
        self.assertFalse(study.posts)
        with self.assertRaises(HTTPException):
            await v.perform('studyStep',check)
        another=await v.perform('studyCheck',{})
        with self.assertRaises(HTTPException):
            await v.perform('studyBegin',{**check,'consent':True})
        await v.perform('studyBegin',{**another,'consent':True})
        page.url='https://web.telegram.org/a/#-10012345678'
        await v.perform('press',dict(key='Escape'))
        self.assertIsNone(v.study)

    async def test_incomplete_and_overlap(self):
        def batch(n, first=False):
            return dict(ids=[n],edge=True,start=first,rows=[dict(id=n,text='new',date='')])
        s=ch.Study('test',None)
        s.phase='history'
        s.latest=True
        s.ingest(batch(14),0)
        s.ingest(batch(14),14)
        self.assertEqual(s.phase,'partial')
        self.assertEqual(len(s.posts),1)
        s=ch.Study('test',None)
        s.phase='history'
        s.latest=True
        s.ingest(batch(15),0)
        s.ingest(batch(1,True),1)
        s.ingest(batch(1,True),3)
        self.assertTrue(s.gap)
        self.assertEqual(s.phase,'partial')

    async def test_temporary_list_does_not_revoke(self):
        page=AsyncMock()
        page.evaluate.return_value=dict(peer='-10012345678',title=ch.TITLE)
        v=Viewer(None,page)
        check=await v.perform('studyCheck',{})
        await v.perform('studyBegin',{**check,'consent':True})
        v.study.phase='history'
        v.study.latest=True
        v.study.ingest(dict(ids=[2],edge=False,rows=[dict(id=2,text='ok',date='')]),0)
        page.evaluate.return_value=dict(error='list')
        try:
            status=await v.perform('studyStep',check)
        except HTTPException:
            self.fail('Transient channel redraw erased an active study')
        self.assertEqual(status['count'],1)
        self.assertTrue(status['waiting'])
        page.evaluate.return_value=dict(ids=[2,1],edge=True,start=True,skipped=[1],rows=[])
        status=await v.perform('studyStep',check)
        self.assertEqual(status['skipped'],1)
        self.assertFalse(status['waiting'])
        v.study.ingest(page.evaluate.return_value,v.study.still+2)
        self.assertEqual(v.study.phase,'partial')
        self.assertEqual(list(v.study.posts),[2])

    async def test_no_text_permission_timeout(self):
        s=ch.Study('test',None)
        s.phase='history'
        s.latest=True
        for t in (0,15):
            s.ingest(dict(waiting=True,unavailable=True),t)
        self.assertEqual(s.phase,'partial')
        self.assertIn('доступ',s.reason)
        self.assertEqual(len(s.posts),0)

    async def test_long_feed(self):
        study=ch.Study('test',None)
        study.phase='history'
        study.latest=True
        for i,low in enumerate(range(5981,0,-20)):
            ids=list(range(low,low+40))
            rows=[dict(id=n,text='Разработка и Telegram',date='') for n in ids]
            batch=dict(ids=ids,rows=rows,edge=low==1,start=low==1)
            study.ingest(batch,i)
        study.ingest(batch,i+2)
        self.assertEqual(len(study.posts),6020)
        self.assertEqual(study.phase,'bounded')
        self.assertEqual(study.counts['Telegram и мессенджеры'],6020)

    async def test_no_truncation(self):
        received=[]
        async def infer(q,items):
            chunk=items[0][1][:22]
            received.append(chunk)
            return 'часть',[len(chunk)]
        s=ch.Study('test',infer)
        s.phase='bounded'
        s.detail_ids=[4,7]
        s.posts={4:dict(text='а'*120),7:dict(text='конец')}
        await s.detailed()
        self.assertEqual(''.join(received),'а'*120+'конец')
        self.assertEqual((s.done,s.detail_state),(2,'done'))

    async def test_pause_and_revoke(self):
        async def slow(*_):
            await asyncio.sleep(10)
        s=ch.Study('test',slow)
        s.phase='partial'
        s.posts[1]={'text':'Пост'}
        await s.perform(None,'studyDeep',dict(ticket=s.ticket))
        await asyncio.sleep(0)
        await s.perform(None,'studyPause',dict(ticket=s.ticket))
        await asyncio.sleep(0)
        self.assertTrue(s.task.cancelled())
        self.assertFalse(s.notes)
        s.clear()
        self.assertFalse(s.posts)


class UI(unittest.TestCase):
    def test_chromium(self):
        with tempfile.TemporaryDirectory(dir=ROOT/'work') as temp, sync_playwright() as pw:
            browser=pw.chromium.launch(headless=True,executable_path='/usr/bin/chromium')
            errors=[]
            test=browser.new_page()
            test.route('**/*',lambda route:route.fulfill(status=200,content_type='text/html',body=FIXTURE))
            test.goto('https://web.telegram.org/a/')
            arg=dict(title=ch.TITLE,mode='check')
            r=test.evaluate(ch.READ_PAGE,arg)
            self.assertEqual(r,dict(peer='-1005123456789'))
            test.evaluate("document.querySelector('.fullName').textContent='Чужой чат'")
            self.assertEqual(test.evaluate(ch.READ_PAGE,arg),dict(error='scope'))
            test.evaluate("document.querySelector('.fullName').textContent='"+ch.TITLE+"'")
            test.evaluate("document.querySelector('.status').textContent='3 participants'")
            self.assertEqual(test.evaluate(ch.READ_PAGE,arg),dict(error='scope'))
            test.evaluate("document.querySelector('.status').textContent='3 subscribers'")
            test.evaluate("location.hash='-1001111111111'")
            self.assertEqual(test.evaluate(ch.READ_PAGE,dict(**r,title=ch.TITLE,mode='history')),dict(error='scope'))
            test.evaluate("document.querySelector('.MessageList').classList.add('hide-on-print')")
            self.assertEqual(test.evaluate(ch.READ_PAGE,arg),dict(error='protected'))
            test.evaluate("document.querySelector('.MessageList').classList.remove('hide-on-print')")
            test.evaluate("list.onscroll=null")
            test.evaluate("document.querySelector('.Message').classList.remove('allow-selection')")
            test.evaluate("location.hash='-1005123456789'")
            args=dict(**r,title=ch.TITLE,mode='history',seen=[])
            pending=test.evaluate(ch.READ_PAGE,args)
            self.assertTrue(pending.get('waiting'),pending)
            clean=test.evaluate(ch.READ_PAGE,dict(**args,skipPending=True))
            self.assertEqual(clean['skipped'],[7])
            self.assertEqual(len(clean['rows']),9)
            self.assertNotIn('Текст № 7',str(clean))
            test.evaluate("document.querySelectorAll('.Message').forEach(e=>e.classList.remove('allow-selection'))")
            self.assertTrue(test.evaluate(ch.READ_PAGE,dict(**args,skipPending=True))['unavailable'])
            test.evaluate("list.classList.add('is-protected')")
            self.assertEqual(test.evaluate(ch.READ_PAGE,dict(**args,skipPending=True)),dict(error='protected'))
            self.assertEqual(test.evaluate(ch.READ_PAGE,dict(mode="status")),dict(state="protected"))
            test.evaluate("list.classList.remove('is-protected')")
            test.evaluate("document.querySelector('.fullName').textContent='Ещё один канал'")
            self.assertEqual(test.evaluate(ch.READ_PAGE,dict(mode="check")),dict(peer=r['peer'],title="Ещё один канал"))
            self.assertEqual(test.evaluate(ch.READ_PAGE,arg),dict(error="scope"))
            test.evaluate("document.querySelector('.status').textContent='subscribers'")
            self.assertNotEqual(test.evaluate(ch.READ_PAGE,dict(mode='status')).get('state'),'channel')
            test.evaluate("document.body.innerHTML='<div class=Auth>Login</div>'")
            self.assertEqual(test.evaluate(ch.READ_PAGE,dict(mode="status")),dict(state="login"))
            test.close()
            with server(Path(temp), __file__):
                p=browser.new_page(viewport={'width':1280,'height':830})
                p.on('pageerror',lambda e:errors.append(str(e)))
                p.goto(base+'#personal-telegram')
                p.click('#pt-read',timeout=18000)
                expect(p.locator('#ch-cancel')).to_be_visible()
                p.click('#ch-cancel')
                expect(p.locator('#pt-frame')).to_be_visible()
                p.click('#pt-read')
                p.click('#ch-allow')
                expect(p.locator('#ch-title')).to_contain_text('обе границы',timeout=16000)
                expect(p.locator('#ch-stats')).to_contain_text('Публикации 16')
                expect(p.locator('#ch-stats')).to_contain_text('С текстом 15')
                expect(p.locator('#ch-answer')).to_contain_text('Обзор канала',timeout=8000)
                p.fill('#ch-query','Дуб')
                p.click('#ch-find')
                expect(p.locator('#ch-posts')).to_contain_text('Дуб в парке')
                assert p.locator('#bad').count()==0 and not any(term in p.inner_text('#pt-study') for term in ('ЛИШНЕЕ','ЛИЧНЫЙ ЧАТ'))
                p.fill('#ch-question','Дуб')
                p.click('#ch-ask')
                expect(p.locator('#ch-answer')).to_contain_text('Ответ на вопрос')
                p.click('#ch-deep')
                expect(p.locator('#ch-detail')).to_contain_text('15 из 15',timeout=10000)
                expect(p.locator('#ch-note')).to_contain_text('Конспект')
                with p.expect_download(timeout=4000) as save:
                    p.click('#ch-save',timeout=3000)
                text=save.value.path().read_text()
                self.assertIn(ch.TITLE,text)
                self.assertIn('Конспект',text)
                self.assertNotIn('ЛИЧНЫЙ ЧАТ',text)
                self.assertNotIn('Текст №',text)
                for w,h in [(1280,830),(360,780)]:
                    p.set_viewport_size(dict(width=w,height=h))
                    assert p.locator('#pt-study').evaluate('el=>el.scrollWidth<=el.clientWidth+1')
                    p.locator('#pt-study').evaluate('el=>el.scrollTop=0')
                    p.screenshot(path=str(ROOT/'work'/f'test-study-{w}.png'))
                p.click('#ch-clear')
                expect(p.locator('#pt-study')).to_be_empty()
                p.click('#pt-read')
                p.click('#ch-allow')
                p.click('#ch-finish')
                expect(p.locator('#ch-title')).to_contain_text('Частичный обзор')
                p.click('#ch-clear')
                p.click('#pt-channels')
                expect(p.locator('#ch-directory label')).to_have_count(2,timeout=10000)
                expect(p.locator('#ch-directory')).not_to_contain_text('Не подписан')
                p.click('#ch-oplot')
                expect(p.locator('#ch-directory label:visible')).to_have_count(1)
                p.fill('#ch-filter','')
                p.click('#ch-all')
                p.once('dialog',lambda dialog:dialog.accept())
                p.click('#ch-batch')
                expect(p.locator('#ch-results article')).to_have_count(2,timeout=43000)
                expect(p.locator('#ch-results')).to_contain_text('Учебный канал')
                expect(p.locator('#ch-results')).to_contain_text('Обзор канала')
                expect(p.locator('#ch-results')).not_to_contain_text('ЛИЧНЫЙ ЧАТ')
                with p.expect_download() as save:
                    p.click('#ch-export')
                text=save.value.path().read_text()
                self.assertIn('Учебный канал',text)
                self.assertIn(ch.TITLE,text)
                p.click('#ch-clear')
                close_view(p)
                assert not errors,errors
                assert p.request.get(base+'api/state',headers={'X-Mango':'1'}).json()['jobs']==[]
            browser.close()


if __name__=='__main__':
    unittest.main()
