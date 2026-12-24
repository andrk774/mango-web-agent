"""Deterministic checks with temporary storage, stubbed channels and in-memory network responses."""
import asyncio, hashlib, io, json, os, sqlite3, tempfile, time, unittest, sys
from contextlib import closing
from pathlib import Path
from types import SimpleNamespace as NS
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from desk20 import lab23, hub24, feeds24 as feeds, channels24, downloads24 as dl

class Checks(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.lab=lab23.Lab(self.tmp.name,False)
        self.hub=self.lab.hub
    def tearDown(self):
        self.lab.close()
        self.tmp.cleanup()
    def cmd(self,op,**params):
        return self.lab.command(dict(op=op,confirm=True,**params))
    def due(self):
        with closing(self.lab.connect()) as db,db:
            db.execute('UPDATE sources24 SET due=0')
    def test_ingest(self):
        values=dict(kind='local',address='Разное',format='json',content=json.dumps([{'id':n,'title':'Заметка '+str(n),'body':('Ромашка' if n==90 else 'Ветер')} for n in range(101)]))
        self.assertEqual(self.cmd('hubAdd',**values)['added'],101)
        self.assertEqual(self.cmd('hubAdd',**values)['added'],0)
        self.assertEqual(self.lab.search(dict(text='ромашк'))['total'],1)
        first=self.cmd('hubEvents')
        self.assertTrue(first['more'])
        self.assertEqual(len(first['items']),50)
        self.assertEqual(self.cmd('hubEvents',before=first['items'][-1]['id'])['items'][0]['id'],51)
        self.cmd('hubRead',latest=101)
        result=self.cmd('hubAdd',kind='local',address='Разное',format='csv',content='id,title,body\n90,Заметка,Дождь')
        self.assertEqual(result['edited'],1)
        self.assertEqual(self.lab.search(dict(text='Ромашка'))['total'],0)
        history=self.cmd('hubEvents',unread=True)['items']
        self.assertEqual(len(history),1)
        self.assertEqual(history[0]['previous'],'Ромашка')
        self.cmd('hubDrop',id=1)
        self.assertEqual(self.lab.search({})['total'],0)
    def test_atomic(self):
        def fail(src):
            return [feeds.entry('1','A'),dict(mid='2',body='b')]
        self.cmd('hubAdd',kind='rss',address='https://example.com/feed')
        with patch.object(feeds,'collect',fail):
            self.hub.step()
        self.assertTrue(self.cmd('hubState')['sources'][0]['error'])
        self.assertEqual(self.lab.search({})['total'],0)
        self.assertEqual(self.cmd('hubEvents')['items'],[])
        self.due()
        self.lab.close()
        self.lab=lab23.Lab(self.tmp.name,False)
        with patch.object(feeds,'fetch',return_value='<rss><channel><item><title>Новый</title></item></channel></rss>'):
            self.lab.hub.step()
        self.assertEqual(self.lab.search({})['total'],1)
    def test_pause(self):
        self.cmd('hubAdd',kind='page',address='https://example.org',rule='.price',field='price')
        def simulated(url):
            self.cmd('hubPause',id=1,enabled=False)
            return '<p class="price">200 ₽</p>'
        with patch.object(feeds,'fetch',simulated):
            self.hub.step()
        self.assertEqual(self.lab.search({})['total'],0)
        self.cmd('hubPause',id=1,enabled=True)
        with patch.object(feeds,'fetch',side_effect=feeds.Delayed(429,3000)):
            self.hub.step()
        self.cmd('hubCheck',id=1)
        self.assertGreater(self.cmd('hubState')['sources'][0]['due'],time.time()+2950)
        self.assertFalse(self.hub.step())
    def test_daily(self):
        self.cmd('hubAdd',kind='local',content='Новая строка')
        self.cmd('hubSettings',digest=True,backup=True)
        date=hub24.datetime.now().replace(hour=10)
        with patch.object(hub24,'now',return_value=int(time.time())+3),patch.object(hub24,'datetime') as clock:
            clock.now.return_value=date
            self.hub.daily()
            self.hub.daily()
        self.assertEqual(len(list(self.lab.root.glob('AutoBackup-*'))),1)
        daily=list(self.lab.vault.glob('Mango-Daily-*.md'))
        self.assertEqual(len(daily),1)
        self.assertIn('Новая строка',daily[0].read_text(encoding='utf8'))
    def test_sample(self):
        with patch.object(feeds,'fetch',return_value='<script>hidden</script><p id="tag">v1.2.0</p>'):
            options=dict(kind='page',field='version',address='https://example.org/')
            self.assertEqual(self.cmd('hubSamples',**options)['samples'],[('#tag','v1.2.0')])
            self.assertEqual(self.cmd('hubPreview',rule='#tag',**options)['sample'],'v1.2.0')
        self.assertEqual(self.cmd('hubState')['sources'],[])
    def test_xml(self):
        rss='<rss><channel><item><guid>x</guid><link>https://example.org/q</link><description><![CDATA[<script>x</script> Текст]]></description></item></channel></rss>'
        self.assertEqual(feeds.parse_feed(rss,'')[0]['body'],'Текст')
        atom='<feed xmlns="foo"><entry><title>Ок</title><link rel="alternate" href="/a"/></entry></feed>'
        self.assertEqual(feeds.parse_feed(atom,'https://example.org/')[0]['link'],'https://example.org/a')
        for bad in ['<rss>', '<!DOCTYPE root><rss/>','<rss>\x00</rss>']:
            self.assertRaises(ValueError,feeds.parse_feed,bad,'')
        self.assertEqual(feeds.extract('<div id="val">Цена <b>14 000 ₽</b></div>','#val','price'),'14 000 ₽')
        self.assertRaises(ValueError,feeds.extract,'<html>нет</html>','.missing','text')
        self.assertRaises(ValueError,feeds.extract,'<i>Нет в продаже</i>','i','price')
    def test_dates(self):
        docs=[dict(id=2,date='2026-12-20T11:40:33Z',title='1.4.2'),
              dict(id=1,date='Mon, 14 Dec 2026 16:43:46 GMT',title='1.3.4')]
        self.cmd('hubAdd',kind='local',content=json.dumps(docs),format='json')
        self.assertEqual([x['title'] for x in self.cmd('hubEvents')['items']],['1.4.2','1.3.4'])
    def test_gh(self):
        s={'kind':'github','url':'https://api.github.com/repos/a/b/releases?per_page=5','cursor':feeds.sha('6')}
        response=lambda url:json.dumps([{'id':i,'tag_name':'v1','html_url':'https://github.com/'} for i in (range(5) if 'page=2' not in url else range(5,9))])
        with patch.object(feeds,'fetch',response):
            items,c=feeds.releases(s)
        self.assertEqual(len(items),9)
        self.assertEqual(c['cursor'],feeds.sha('0'))
    def test_private(self):
        for url in ('file:///etc/local','http://example.org/','https://u:p@www.example.org','https://127.0.0.1','https://x.local'):
            self.assertRaises(ValueError,self.cmd,'hubAdd',kind='rss',address=url)
            self.assertRaises(ValueError,self.cmd,'dlAdd',url=url)
        with patch.object(feeds.socket,'getaddrinfo',return_value=[(0,0,0,0,('127.0.0.1',443))]):
            self.assertRaises(ValueError,feeds.connection,'https://example.org')
        self.assertRaises(ValueError,self.lab.command,dict(op='hubAdd',kind='local',content='a'))
        self.assertRaises(ValueError,self.cmd,'hubAdd',kind='telegram',address='@example')
    def test_budget(self):
        with patch.object(hub24.shutil,'disk_usage',return_value=NS(free=20)):
            self.assertRaises(ValueError,self.cmd,'hubAdd',kind='local',content='a')
        self.assertEqual(self.cmd('hubState')['sources'],[])
    def test_markdown(self):
        self.cmd('hubAdd',kind='local',content='Первая',key='k')
        first=Path(self.cmd('hubMD',id=1)['path'])
        first.write_text('Мои мысли')
        self.cmd('hubAdd',kind='local',content='Вторая',key='k')
        result=self.cmd('hubMD',id=2)
        self.assertTrue(result['conflict'])
        self.assertEqual(first.read_text(),'Мои мысли')
        self.assertIn('Вторая',Path(result['path']).read_text())
    def test_backup(self):
        self.cmd('hubAdd',kind='local',content='Лимонад')
        self.cmd('hubAdd',kind='rss',address='https://example.org')
        folder=self.cmd('hubBackup')['path']
        recovered=lab23.Lab(folder,False)
        try:
            self.assertFalse(recovered.hub.step())
            self.assertEqual(recovered.search({'text':'лимонад'})['total'],1)
        finally:
            recovered.close()
    def test_telegram(self):
        class Mock:
            async def get_me(self):return NS(id=22)
            async def get_entity(self,name):return NS(id=5,username='example',title='Канал',broadcast=True,left=False,noforwards=False)
            async def iter_messages(self,c,**opts):
                for n in ([12,13] if opts.get('min_id') else [10,11]):
                    yield NS(id=n,message='Запись '+str(n),date=hub24.datetime.now())
        s=dict(url='https://t.me/example',peer='5',cursor='11',account='abc')
        c=dict(owner=22,link='abc',channel=55)
        rows,meta=asyncio.run(channels24.read(Mock(),s,c))
        self.assertEqual(meta['cursor'],'13')
        self.assertEqual(len(rows),4)
        s['peer']='6'
        self.assertRaises(ValueError,asyncio.run,channels24.read(Mock(),s,c))
    def test_threads(self):
        self.lab.close()
        with patch.object(feeds,'fetch',return_value='<rss><item><title>Груша</title></item></rss>'):
            self.lab=lab23.Lab(self.tmp.name,True)
            self.cmd('hubAdd',kind='rss',address='https://example.com/news')
            for _ in range(60):
                if self.cmd('hubState')['fresh']:break
                time.sleep(.05)
            self.assertEqual(self.cmd('hubState')['fresh'],1)
            self.lab.close()

class Transfers(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.root=Path(self.tmp.name)
        self.queue=dl.Queue(self.root,False)
        self.body=b'M'*dl.BLOCK+b'N'*dl.BLOCK+'Конец'.encode()
        self.tag='"v1"'
        self.calls=[]
    def tearDown(self):
        self.queue.close()
        self.tmp.cleanup()
    def run_job(self,**kw):
        return self.queue.command(dict(op='dlAdd',url='https://example.org/f.zip',confirm=True,**kw))
    def state(self):
        return self.queue.command(dict(op='dlList'))['items'][0]
    def req(self,url,a,b,tag=''):
        self.calls.append((a,b))
        data=self.body[a:b+1]
        h={'Content-Range':f'bytes {a}-{b}/{len(self.body)}','ETag':self.tag,'Content-Length':str(len(data))}
        return io.BytesIO(),NS(status=206,getheader=h.get,read=io.BytesIO(data).read)
    def interrupted(self):
        self.run_job(threads=1)
        def fail(url,a,b,tag=''):
            if a>0:raise OSError()
            return self.req(url,a,b,tag)
        with patch.object(dl,'request',fail):
            self.queue.step()
        self.assertEqual(self.state()['status'],'error')
        self.assertEqual(self.state()['done'],dl.BLOCK)
        self.queue.close()
        self.queue=dl.Queue(self.root,False)
        self.queue.command(dict(op='dlResume',id=1,confirm=True))
        self.calls.clear()
    def test_resume(self):
        self.interrupted()
        with patch.object(dl,'request',self.req):self.queue.step()
        self.assertEqual(self.state()['status'],'done')
        self.assertNotIn((0,dl.BLOCK-1),self.calls)
        self.assertEqual((self.queue.root/'1-f.zip').read_bytes(),self.body)
    def test_changed(self):
        self.interrupted()
        self.tag='"v2"'
        with patch.object(dl,'request',self.req):self.queue.step()
        self.assertEqual(self.state()['status'],'error')
        self.assertFalse((self.queue.root/'1-f.zip').exists())
    def test_hash(self):
        self.run_job(threads=4,sha='0'*64)
        with patch.object(dl,'request',self.req):self.queue.step()
        self.assertEqual(self.state()['status'],'error')
        self.assertIn('сумма',self.state()['error'])
        self.assertFalse((self.queue.root/'1-f.zip').exists())
    def test_fallback(self):
        self.run_job()
        h={'Content-Length':str(len(self.body))}
        with patch.object(dl,'request',return_value=(io.BytesIO(),NS(status=200,getheader=h.get,read=io.BytesIO(self.body).read))):
            self.queue.step()
        self.assertEqual(self.state()['digest'],hashlib.sha256(self.body).hexdigest())
        self.assertFalse(self.state()['resume'])

if __name__=='__main__':
    unittest.main()

