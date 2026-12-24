"""A private in-process channel model. Never opens a Telegram connection."""
import unittest,tempfile,hashlib,sys,asyncio,json
from pathlib import Path
from types import SimpleNamespace as Item
from unittest.mock import AsyncMock
from urllib.parse import quote
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from desk20 import sync21 as s, telegram_link as link


def sha(data):
    return hashlib.sha256(data).hexdigest()


def configured(home):
    link.write_config(home,dict(owner=100,channel=1234,link='a'*32))
    return s.Sync(home,background=False)


class Channel:
    def __init__(self):
        self.posts=[]
        self.writes=[]
        self.fail=False
        self.shared=False

    def add(self,name,body,caption='',size=None):
        post=Item(id=len(self.posts)+1,document=True,raw_text=caption,body=body,
                  file=Item(name=name,size=len(body) if size is None else size,ext='.txt'))
        self.posts.append(post)
        return post

    async def iter_messages(self,peer,limit,min_id,reverse):
        assert reverse and peer==1234
        for post in self.posts[min_id:min_id+limit]:
            yield post

    async def download_media(self,post,file):
        file.write(post.body)

    async def send_file(self,peer,stream,**kwargs):
        assert peer==1234 and kwargs['force_document'] and not kwargs['parse_mode']
        post=self.add(stream.name,stream.read(),kwargs['caption'])
        self.writes.append(post)
        if self.fail:
            raise OSError('lost ack')
        return post

    async def check(self,conn,peer):
        assert conn is self and peer==1234
        if self.shared:
            raise link.UnsafeChannel('shared')

    def run(self,service):
        return asyncio.run(s.exchange(service.db,self,1234,lambda:bool(service.db.status()['enabled']),self.check))


class Check(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.home=Path(tmp.name)
        self.server=configured(self.home)
        self.db=self.server.db
        self.db.enable(True)
        self.ch=Channel()

    def test_roundtrip(self):
        ch=self.ch
        ch.add('phone.txt',b'phone')
        self.db.add('папка/pc.txt',b'PC',sha(b'PC'))
        self.assertFalse(ch.run(self.server))
        self.assertEqual(len(ch.writes),1)
        self.assertEqual(ch.writes[0].body,b'PC')
        self.assertEqual(self.db.read(s.data_key('phone.txt',sha(b'phone'))),b'phone')
        new=s.Sync(self.home,background=False)
        ch.run(new)
        self.assertEqual(len(ch.writes),1)
        self.assertEqual(new.db.status()['pending'],0)
        self.assertEqual(len(new.db.inventory()),2)
        with tempfile.TemporaryDirectory() as d:
            other=configured(Path(d))
            other.db.enable(True)
            ch.run(other)
            self.assertEqual({f['path'] for f in other.db.inventory()},{'phone.txt','папка/pc.txt'})
            self.assertEqual(len(ch.writes),1)

    def test_connection_lost_after_upload(self):
        self.db.add('a.txt',b'1',sha(b'1'))
        self.ch.fail=True
        with self.assertRaises(OSError):
            self.ch.run(self.server)
        self.assertEqual(self.db.status()['pending'],1)
        self.ch.fail=False
        self.ch.run(self.server)
        self.assertEqual(len(self.ch.writes),1)
        self.assertEqual(self.db.status()['pending'],0)

    def test_reject_and_resume(self):
        msg=self.ch.add('a.txt',b'12',size=3)
        with self.assertRaises(OSError):
            self.ch.run(self.server)
        self.assertEqual(self.db.cursor(),0)
        msg.body=b'123'
        self.ch.add('bad.txt',b'x',s.PREFIX+json.dumps(['test.txt',sha(b'y')]))
        self.ch.add('huge',b'1',size=s.LIMIT+1)
        self.ch.add('a.txt',b'456')
        self.ch.run(self.server)
        self.assertEqual(len(self.db.inventory()),2)
        self.assertEqual(self.db.status()['skipped'],2)
        self.assertEqual(self.db.cursor(),4)

    def test_backfill(self):
        for i in range(41):
            self.ch.add('a',str(i).encode())
        self.db.add('pc.txt',b'PC',sha(b'PC'))
        self.assertTrue(self.ch.run(self.server))
        self.assertFalse(self.ch.writes)
        self.ch.run(self.server)
        self.assertEqual(len(self.db.inventory()),42)
        self.assertEqual(len(self.ch.writes),1)

    def test_wrong_channel_and_permissions(self):
        self.db.add('pc.txt',b'PC',sha(b'PC'))
        self.ch.shared=True
        with self.assertRaises(link.UnsafeChannel):
            self.ch.run(self.server)
        self.assertEqual(len(self.ch.writes),0)
        tg=link.modules()
        peer=tg.types.InputPeerChannel(1234,12)
        channel=tg.types.Channel(id=1234,title='Private',photo=tg.types.ChatPhotoEmpty(),date=None,
                                 creator=True,broadcast=True)
        full=Item(participants_count=1)
        conn=AsyncMock(return_value=Item(full_chat=full,chats=[channel]))
        self.assertEqual(asyncio.run(link.private_channel(conn,peer)).id,1234)
        for obj,field,value in ((full,'participants_count',2),(full,'linked_chat_id',2),(full,'ttl_period',90),
                                (channel,'username','public'),(channel,'creator',False),(channel,'noforwards',True)):
            old=getattr(obj,field,None)
            setattr(obj,field,value)
            with self.assertRaises(link.UnsafeChannel):
                asyncio.run(link.private_channel(conn,peer))
            setattr(obj,field,old)

    def test_worker_with_real_telegram_types(self):
        import time
        from unittest.mock import patch
        tg=link.modules()
        channel=tg.types.Channel(id=1234,title='Archive',photo=tg.types.ChatPhotoEmpty(),date=None,creator=True,broadcast=True)
        private=Item(participants_count=1)
        ch=self.ch
        class LocalAdapter:
            async def connect(self):
                pass
            async def disconnect(self):
                pass
            async def get_me(self):
                return Item(id=100)
            async def get_input_entity(self,peer):
                return tg.types.InputPeerChannel(peer.channel_id,1)
            async def __call__(self,request):
                assert isinstance(request,tg.functions.channels.GetFullChannelRequest)
                return Item(full_chat=private,chats=[channel])
            def iter_messages(self,peer,**kwargs):
                return ch.iter_messages(peer.channel_id,**kwargs)
            async def send_file(self,peer,*args,**kwargs):
                return await ch.send_file(peer.channel_id,*args,**kwargs)
            download_media=ch.download_media
        ch.add('phone.txt',b'phone')
        self.db.add('pc.txt',b'PC',sha(b'PC'))
        def until(ok):
            for _ in range(200):
                if ok():return
                time.sleep(.025)
            self.fail('worker timed out')
        with patch.object(link,'client',return_value=LocalAdapter()):
            runner=s.Sync(self.home)
            try:
                until(lambda:runner.db.status()['synced'])
                self.assertEqual(len(runner.db.inventory()),2)
                self.assertEqual(len(ch.writes),1)
                private.participants_count=2
                self.db.add('new.txt',b'2',sha(b'2'))
                runner.wake.set()
                until(lambda:not runner.db.status()['enabled'])
                self.assertEqual(len(ch.writes),1)
                self.assertEqual(self.db.status()['pending'],1)
                self.assertIn('канал',runner.error)
            finally:
                runner.close()

    def test_packaged_client_offline(self):
        # Use a new, empty test session. No connect, no login or messages.
        async def use():
            c=link.client(self.home,dict(api_id=1,api_hash='0'*32),True)
            try:
                self.assertFalse(c.is_connected())
                import segno
                import io
                target=io.StringIO()
                segno.make('local-check').terminal(out=target,compact=True)
                self.assertGreater(len(target.getvalue()),100)
            finally:
                await c.disconnect()
        asyncio.run(use())


    def test_scope(self):
        h={'host':'127.0.0.1:37820','origin':'http://127.0.0.1:37820','x-mango':'1',
           'content-type':'application/octet-stream','x-mango-link':'a'*32}
        self.assertTrue(s.permit(h,'127.0.0.1'))
        self.assertFalse(s.permit(h,'10.0.0.1'))
        for k,v in [('origin','https://example.org'),('x-forwarded-for','127.0.0.1'),('x-mango','')]:
            self.assertFalse(s.permit({**h,k:v},'127.0.0.1'))
        for path in ['../f','C:\\a','folder//a','/root','x:','__proto__','', 'a'*800]:
            self.assertFalse(s.valid(path))
        def post(op,**opts):
            return s.respond(self.server,{**h,'x-mango-op':op,'x-mango-file':sha(b'a'),'x-mango-path':quote('файл.txt'),**opts},b'a')
        self.assertEqual(post('put',**{'x-mango-link':'b'*32})[0],400)
        self.assertEqual(post('put')[0],200)
        self.assertEqual(post('pause')[0],200)
        self.assertEqual(post('put')[0],400)
        self.assertEqual(post('list')[0],400)
        self.assertFalse(s.Sync(self.home,background=False).db.status()['enabled'])
        self.assertEqual(post('enable')[0],200)
        self.assertEqual(json.loads(post('list')[1])['files'][0]['path'],'файл.txt')
        self.assertNotIn('api_hash',post('status')[1].decode())


if __name__=='__main__':
    unittest.main(verbosity=2)

