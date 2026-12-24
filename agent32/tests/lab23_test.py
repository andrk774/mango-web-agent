"""Local fixtures. No real Telegram, no live page, no private profile."""
import io,json,os,tempfile,unittest,sys,threading
from pathlib import Path
from unittest.mock import patch
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from desk20 import lab23,watch23,voice23


def make():
    return {'chats':{'list':[
        {'id':444,'name':'Канал','type':'public_channel','messages':[
          {'id':5,'from':'Автор','date':'2024-01-02T22:03:00','text':['Запись ',{'text':'Реклама'}],'file':'demo.pdf'},
          {'id':9,'from':'Редактор','date':'2025-01-02','text':'Вторая запись'}]},
        {'id':555,'name':'Private','type':'personal','messages':[{'id':1,'text':'НЕВИДИМО'}]}
    ]}}


def stream(data):
    return io.BytesIO(json.dumps(data,ensure_ascii=False).encode())


class Checks(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory()
        self.lab=lab23.Lab(self.temp.name,False)
    def tearDown(self):
        self.lab.close()
        self.temp.cleanup()
    def test_import_private(self):
        doc=make()
        rows=self.lab.scan(stream(doc))['chats']
        self.assertEqual(len(rows),2)
        self.assertEqual(self.lab.search({})['total'],0)
        key=rows[0]['key']
        self.assertEqual(self.lab.scan(stream(doc),key)['added'],2)
        self.assertEqual(self.lab.scan(stream(doc),key)['added'],0)
        for word in ('Реклам','demo','автор'):
            self.assertEqual(self.lab.search({'text':word})['items'][0]['mid'],'5')
        self.assertEqual(self.lab.search({'text':'Невидимо'})['total'],0)
        before=self.lab.search({'text':'ЗАПИСЬ','since':'2025-01-01'})
        self.assertEqual(before['total'],1)
        self.assertEqual(before['items'][0]['mid'],'9')
        first=doc['chats']['list'][0]['messages'][0]
        first.pop('file')
        first['text']='Изменённый текст'
        self.assertEqual(self.lab.scan(stream(doc),key)['updated'],1)
        self.assertEqual(self.lab.search({'text':'Реклама'})['total'],0)
        self.assertEqual(self.lab.search({'text':'demo'})['total'],1)
        self.assertEqual(self.lab.command(dict(op='forget',source=key,confirm=True))['removed'],2)
        self.assertEqual(self.lab.search({'text':'demo'})['total'],0)
    def test_rollback(self):
        doc=make()['chats']['list'][0]
        key=self.lab.scan(stream(doc))['chats'][0]['key']
        bad=io.BytesIO(stream(doc).getvalue()[:-1])
        code,_=lab23.respond(self.lab,'import',bad,key)
        self.assertEqual(code,400)
        self.assertEqual(self.lab.search({})['total'],0)
        self.assertRaises(ValueError,self.lab.scan,stream(doc),'b'*64)
    def test_folder(self):
        note=dict(title='Обзор',body='Заметка о груше')
        self.lab.remember(note);self.lab.remember(note)
        self.assertEqual(len(list(self.lab.vault.glob('*.md'))),1)
        second=lab23.Lab(self.temp.name,False)
        self.assertEqual(second.search({'text':'груш'})['total'],1)
        second.close()
    @unittest.skipUnless(lab23.qmd_program(),'QMD optional')
    def test_qmd(self):
        self.lab.remember(dict(title='Mango',body='Кедровый лес'))
        self.assertIn('Кедровый',self.lab.qmd({'text':'Кедровый'})['items'][0]['excerpt'])
        self.lab.remember(dict(title='Цвет',body='Берёзовая роща'))
        self.assertIn('рощ',self.lab.qmd({'text':'роща'})['items'][0]['excerpt'])
        self.assertRaises(ValueError,self.lab.qmd,{'text':'--help'})
    def test_monitor(self):
        def cmd(op,**kwargs):return self.lab.command(dict(op=op,confirm=True,**kwargs))
        cmd('watch',url='https://example.org/test',term='Цена',minutes=15)
        with patch.object(watch23,'fetch',side_effect=['Цена 200','Цена 208',OSError()]):
            self.assertTrue(self.lab.monitor.step())
            def recent():return cmd('watchlist')['items'][0]
            self.assertFalse(recent()['changed'])
            def due():
                with self.lab.monitor.db() as db:db.execute('UPDATE watches SET due=0')
            due();self.lab.monitor.step()
            self.assertEqual(recent()['old'],'Цена 200')
            self.assertTrue(recent()['changed'])
            due();self.lab.monitor.step()
            self.assertTrue(recent()['error'])
            self.assertEqual(recent()['sample'],'Цена 208')
            cmd('pause',id=1,enabled=False)
            self.assertFalse(self.lab.monitor.step())
            cmd('remove',id=1)
            self.assertEqual(cmd('watchlist')['items'],[])
    def test_guard(self):
        for u in ('file:///tmp/x','https://127.0.0.1','https://user:pass@site.com','http://localhost','https://site.example:4000'):
            self.assertRaises(ValueError,watch23.target,u)
        with patch.object(watch23.socket,'getaddrinfo',return_value=[(0,0,0,'',('192.168.1.2',443))]):
            self.assertRaises(ValueError,watch23.address,'anything.example')
        self.assertRaises(ValueError,self.lab.command,{'op':'forget'})
        self.assertRaises(ValueError,voice23.recognize,b'bad')
    def test_external(self):
        with patch.dict(os.environ,MANGO_CHANGEDETECTION_KEY='test'),patch.object(watch23,'address',return_value='93.184.216.34'),patch.object(watch23.http.client,'HTTPConnection') as conn:
            conn.return_value.getresponse.return_value.status=201
            self.lab.command(dict(op='external',url='https://example.org/news',confirm=True))
            self.assertEqual(conn.return_value.request.call_args.args[:2],('POST','/api/v1/watch'))
            self.assertEqual(conn.call_args.args[:2],('127.0.0.1',5000))
if __name__=='__main__':unittest.main(verbosity=2)
