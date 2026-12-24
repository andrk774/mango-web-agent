"""Media regressions. Only temporary files, synthetic Telegram and stubbed responses."""
import asyncio
import io
import json
import os
import shutil
import subprocess
import tempfile
import threading
import unittest
import wave
from contextlib import closing
from datetime import datetime
from email.message import Message
from pathlib import Path
from types import SimpleNamespace as NS
from unittest.mock import patch
from desk20 import lab23,video25,channels24,feeds24,hub24,sync21,telegram_link,torrent25


class Fake:
    def __init__(self):
        self.channel=NS(id=23,broadcast=True,title='Example',left=False,noforwards=False,username='example')
        self.msg=NS(id=1,message='Текст',file=NS(name='book.pdf',size=4,ext='.pdf'),media=NS(),date=datetime.now())
    async def connect(self): pass
    async def disconnect(self): pass
    async def get_me(self): return NS(id=4)
    async def get_entity(self,name): return self.channel
    async def iter_dialogs(self):
        yield NS(is_channel=False,entity=NS(id=999))
        yield NS(is_channel=True,entity=NS(id=2,megagroup=True))
        yield NS(is_channel=True,entity=NS(id=3,broadcast=True,left=False,noforwards=True))
        yield NS(is_channel=True,entity=self.channel)
    async def iter_messages(self,channel,**kw):
        if self.msg.id>kw.get('min_id',0) and self.msg.id<kw.get('max_id',1000):
            yield self.msg
    async def get_messages(self,channel,ids): return self.msg
    async def iter_download(self,media,**kw):
        yield b'ab'
        yield b'cd'


class Media(unittest.TestCase):
    def setUp(self):
        d=tempfile.TemporaryDirectory()
        self.addCleanup(d.cleanup)
        self.root=Path(d.name)
        telegram_link.write_config(self.root,dict(owner=4,link='b'*32,channel=0,reader_only=True))
        self.sync=sync21.Sync(self.root,False)
        self.lab=lab23.Lab(self.root,False,self.sync)
        self.q=self.lab.hub.media
        self.fake=Fake()
        client=patch.object(telegram_link,'client',return_value=self.fake)
        client.start()
        self.addCleanup(client.stop)
        self.addCleanup(self.sync.close)
        self.addCleanup(self.lab.close)

    def cmd(self,op,**args):
        return self.lab.command(dict(op=op,confirm=True,**args))

    def test_channels(self):
        self.assertIsNone(self.sync.cfg)
        self.assertIsNone(self.sync.db)
        found=self.cmd('mediaChannels')['channels']
        self.assertEqual(found,[dict(name='Example',url='https://t.me/c/23')])
        sid=self.cmd('hubAdd',kind='telegram',address=found[0]['url'])['id']
        self.cmd('mediaAuto',id=sid,enabled=True)
        self.assertTrue(self.lab.hub.step())
        self.assertEqual(self.cmd('mediaList')['jobs'],[])
        event=self.cmd('hubEvents')['items'][0]
        self.cmd('mediaAdd',kind='telegram',event=event['id'])
        self.q.step()
        row=self.cmd('mediaList')['jobs'][0]
        self.assertEqual(row['state'],'done',row)
        token=row['files'][0]['token']
        path,mime=self.q.resolve(token)
        self.assertEqual(path.read_bytes(),b'abcd')
        self.assertEqual(mime,'application/octet-stream')
        self.assertIsNone(self.q.resolve('../'+token))
        self.cmd('mediaForget',id=row['id'])
        self.assertTrue(path.exists())
        self.assertIsNone(self.q.resolve(token))
        self.fake.msg.id=2
        with closing(self.lab.connect()) as db,db: db.execute('UPDATE sources24 SET due=0')
        self.lab.hub.step()
        self.assertEqual(len(self.cmd('mediaList')['jobs']),1)
        self.fake.msg.media.ttl_seconds=12
        self.q.step()
        self.assertEqual(self.cmd('mediaList')['jobs'][0]['state'],'error')
        self.fake.channel.noforwards=True
        self.assertEqual(self.cmd('mediaChannels')['channels'],[])

    def test_tg_security(self):
        self.cmd('hubAdd',kind='telegram',address='@example')
        self.lab.hub.step()
        event=self.cmd('hubEvents')['items'][0]
        self.cmd('mediaAdd',kind='telegram',event=event['id'])
        self.fake.channel.id=4
        self.q.step()
        self.assertEqual(self.cmd('mediaList')['jobs'][0]['state'],'error')
        self.assertFalse(list(self.q.root.rglob('*.pdf')))

    def test_public(self):
        html='<div data-post="Example/1"><div class="tgme_widget_message_text js-message_text">Проект <b>1</b><br>текст</div><time datetime="2025-01-01"></time></div>'
        with patch.object(feeds24,'fetch',return_value=html):
            self.cmd('hubAdd',kind='tgpublic',address='@example')
            self.lab.hub.step()
            item=self.cmd('hubEvents')['items'][0]
            self.assertEqual(item['link'],'https://t.me/example/1')
            self.assertIn('текст',item['body'])
        self.assertRaises(ValueError,feeds24.spec,dict(kind='tgpublic',address='c/234'))

    def test_control(self):
        self.assertRaises(ValueError,self.lab.command,{'op':'mediaAdd'})
        self.assertRaises(ValueError,self.cmd,'mediaAdd',kind='torrent',magnet='magnet:?xt=urn:btih:'+'a'*40)
        self.assertRaises(ValueError,self.cmd,'mediaAdd',kind='video',url='file:///tmp/test')
        uid=self.cmd('mediaAdd',kind='video',url='https://example.org/test.mp4')['id']
        self.cmd('mediaPause',id=uid)
        self.assertFalse(self.q.step())
        self.cmd('mediaResume',id=uid)
        self.lab.close()
        other=lab23.Lab(self.root,False)
        try:
            self.assertEqual(other.command(dict(op='mediaList'))['jobs'][0]['state'],'paused')
            hub24.snapshot(other,self.root/'copy')
            import sqlite3
            with closing(sqlite3.connect(self.root/'copy/memory.sqlite')) as db:
                self.assertEqual(db.execute('SELECT count(*) FROM jobs25').fetchone()[0],0)
        finally: other.close()

    def test_media(self):
        self.assertRaises(ValueError,video25.identify,'https://youtube.com/playlist?list=x','video')
        for url in ('youtu.be/aqz-KE-bpKQ?t=12','www.youtube.com/shorts/aqz-KE-bpKQ','youtube.com/watch?v=aqz-KE-bpKQ&list=123'):
            self.assertEqual(video25.identify('https://'+url,'video')['url'],'https://www.youtube.com/watch?v=aqz-KE-bpKQ')
        with patch.object(feeds24,'fetch',return_value='{"externalId":"UC'+'1'*22+'"}'):
            self.assertIn('UC'+'1'*22,feeds24.spec(dict(kind='youtube',address='@test'))[1])
        items=feeds24.parse_feed('<feed xmlns:m="urn:media"><entry><title>X</title><m:group><m:description>Y</m:description></m:group></entry></feed>','')
        self.assertEqual(items[0]['body'],'Y')
        self.assertRaises(ValueError,torrent25.magnet,'magnet:?dn=Name')
        self.assertNotIn('evil',torrent25.magnet('magnet:?xt=urn:btih:'+'9'*40+'&ws=https://evil.example/'))
        self.assertEqual(torrent25.selection([dict(id=2),dict(id=3)],[3]),[dict(id=3)])
        self.assertRaises(ValueError,torrent25.selection,[dict(id=2)],[])

    @unittest.skipUnless(shutil.which('ffmpeg'),'FFmpeg')
    def test_mp3(self):
        buf=io.BytesIO()
        with wave.open(buf,'wb') as w:
            w.setnchannels(1);w.setsampwidth(2);w.setframerate(16000);w.writeframes(b'\0'*32000)
        headers=Message()
        headers['Content-Type']='audio/wav'
        headers['Content-Length']=str(len(buf.getvalue()))
        resp=NS(headers=headers,getheader=headers.get,status=200,read=io.BytesIO(buf.getvalue()).read)
        conn=NS(request=lambda *a,**k:None,getresponse=lambda:resp,close=lambda:None)
        with patch.object(feeds24,'connection',return_value=(NS(path='/',query=''),conn)):
            self.cmd('mediaAdd',kind='video',url='https://example.org/test.wav',fmt='mp3')
            self.q.step()
        job=self.cmd('mediaList')['jobs'][0]
        self.assertEqual(job['state'],'done',job)
        path,mime=self.q.resolve(job['files'][0]['token'])
        self.assertEqual(mime,'audio/mpeg')
        subprocess.run(['ffmpeg','-v','error','-i',str(path),'-f','null','-'],check=True)

if __name__=='__main__':
    unittest.main()
