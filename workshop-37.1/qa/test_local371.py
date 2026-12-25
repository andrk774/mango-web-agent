"""Offline acceptance tests in disposable, independent user and project directories."""
from pathlib import Path
import os,sys,unittest,tempfile,threading,base64,io,http.client,zipfile,json,time
from email.message import EmailMessage
from unittest.mock import patch
sys.path.insert(0,str(Path.cwd()/'app'))
from server import Workshop,Project,dump,serve
from library371 import storage
def enc(b):return base64.b64encode(b).decode()
def wrap(name,b):return dict(name=name,payload=enc(b))
def archive(content):
    f=io.BytesIO()
    with zipfile.ZipFile(f,'w',compression=8) as z:
        for k,v in content.items():z.writestr(k,v)
    return f.getvalue()
class TestLocal(unittest.TestCase):
    def setUp(self):
        t=tempfile.TemporaryDirectory();self.addCleanup(t.cleanup);self.dir=Path(t.name).resolve()
        env=patch.dict(os.environ,{'MANGO36_HOME':str(self.dir/'user'),'MANGO_DEVICE_ONLY':'0'})
        env.start();self.addCleanup(env.stop)
        project=self.dir/'work';project.mkdir()
        self.app=Workshop(Project(project));self.addCleanup(self.app.sync.stop,True)
        self.init()
    def init(self):
        d=self.app.dispatch(self.app.key,'hub',dump(dict(op='init')))
        self.ctx=dict(user=d['user'],epoch=d['epoch'])
    def run_op(self,cmd,**d):
        return self.app.dispatch(self.app.key,'hub',dump(dict(op='local',request=dict(op=cmd,**d),**self.ctx)))
    def deny(self,cmd,**d):self.assertRaises(ValueError,self.run_op,cmd,**d)
    def test_vault(self):
        op=self.run_op;a=dict(path='Курс/Связи.md',body='## Заголовок\n[[Демо]] #база')
        for k in ('private/a','../a','NUL','/test','A/.config/secrets','X:\\a','приватное/1','a/секреты/2'):
            self.deny('vault',items=[a,dict(path=k,body='A')])
        self.assertFalse(op('state')['notes'])
        op('vault',items=[a]);rev=op('state')['notes'][0]['rev']
        self.assertFalse(op('note',path=a['path'],body='Здесь',base=rev)['conflict'])
        for i in range(2):self.assertTrue(op('note',path=a['path'],body='На телефоне',base=rev)['conflict'])
        self.assertEqual({n['body'] for n in op('state')['notes']},{'Здесь','На телефоне'})
        self.assertTrue(storage(self.app.hub37.root)['log'])
    def test_mail(self):
        op=self.run_op
        e=EmailMessage();e['Subject']='Проверка';e['From']='Вера <vera@example.test>'
        e.set_content('<p>Заказ</p><script>secret</script><img src="https://example.invalid">',subtype='html')
        e.add_attachment(b'hello',maintype='text',subtype='plain',filename='../hello.txt')
        d=wrap('x.eml',e.as_bytes());r=op('preview',**d)[0]
        self.assertEqual(r['body'],'Заказ');self.assertEqual(r['files'][0]['name'],'hello.txt')
        self.assertFalse(op('state')['mail']);self.deny('import',**d,selected=[-1])
        op('rule',word='заказ',cat='Согласование')
        self.assertEqual(op('import',**d,selected=[0,0])['count'],1)
        self.assertEqual(op('import',**d,selected=[0])['count'],0)
        m=op('state')['mail'][0];self.assertEqual(m['cat'],'Согласование')
        self.assertNotIn('data',m['files'][0]);self.assertEqual(op('attachment',id=m['id'],index=0)['data'],enc(b'hello'))
        op('mark',id=m['id'],seen=True);op('rule',word='Вера',cat='Проекты',existing=True)
        self.assertEqual(op('state')['mail'][0]['cat'],'Проекты')
        for v in ('a','b'):op('contact',name=v,address=m['address'])
        c=op('state')['contacts'];self.assertEqual([x['name'] for x in c],['b'])
        self.deny('remove',list='contacts',id=c[0]['id']);op('remove',list='contacts',id=c[0]['id'],confirm=True)
    def test_calendar(self):
        d=wrap('x.ics',('BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:123\r\nDTSTART;TZID=Europe/Moscow:20260102T123000\r\nSUMMARY:Про\r\n ект\r\nDESCRIPTION:а\\nб\r\nRRULE:FREQ=WEEKLY\r\nEND:VEVENT\r\nEND:VCALENDAR').encode())
        op=self.run_op
        for i in range(2):op('import',**d,selected=[0])
        e,=op('state')['calendar'];self.assertEqual(e['date'],'2026-01-02 12:30 Europe/Moscow')
        self.assertEqual((e['title'],e['body'],e['repeat']),('Проект','а\nб','FREQ=WEEKLY'))
        self.deny('preview',**wrap('x.ics',b'BEGIN:VEVENT\nEND:VEVENT'))
    def test_qwk(self):
        h=bytearray(b' '*128);h[116:122]=b'     2';h[122]=225;h[123:125]=(1).to_bytes(2,'little')
        h[71:96]='Идеи'.encode('cp866').ljust(25);raw=b' '*128+bytes(h)+b'Hello\xe3world'.ljust(128)
        q=dict({'MESSAGES.DAT':raw,'CONTROL.DAT':('a\r\n'*11+'0\r\n1\r\nLOCAL').encode(),'photo.txt':b'jpeg'})
        d=wrap('a.qwk',archive(q));m,f=self.run_op('preview',**d)
        self.assertEqual((m['title'],m['body'],m['room']),('Идеи','Hello\nworld','LOCAL'))
        self.assertEqual(f['files'][0]['size'],4)
        self.run_op('import',**d,selected=[0]);self.assertEqual(self.run_op('state')['rooms'],['LOCAL'])
        for q in ({'MESSAGES.DAT':raw[:-1]},{'MESSAGES.DAT':raw,'../a':b'x'},{'MESSAGES.DAT':raw,'messages.dat':raw}):
            self.deny('preview',**wrap('bad.zip',archive(q)))
    def test_atomic_submit(self):
        op=self.run_op
        args=dict(nonce=os.urandom(16).hex(),title='Один',body='Текст')
        first=op('submit',**args)
        self.assertEqual(first,op('submit',**args))
        self.deny('submit',**dict(args,body='Изменено'))
        self.assertEqual([r['state'] for r in op('state')['mail']],['out','draft'])
        self.deny('submit',**dict(args,nonce=os.urandom(16).hex(),requireConnected='x',device='y'))
        with patch('library371.atomic',side_effect=OSError('test')):
            self.assertRaises(OSError,op,'submit',**dict(args,nonce=os.urandom(16).hex()))
        self.assertEqual(len(op('state')['mail']),2)
    def test_reauth(self):
        sync=self.app.sync
        params=dict(op='register',name='QA',password=os.urandom(32).hex(),create=True)
        sync.command(params);self.init();op=self.run_op
        op('draft',title='1',body='Секрет');sync.stop(True);self.deny('state')
        self.assertRaises(ValueError,sync.command,dict(params,password=os.urandom(32).hex()))
        self.assertFalse(sync.status()['active'])
        self.assertRaises(ValueError,sync.command,params)
        with patch('identity.time.monotonic',return_value=time.monotonic()+5):sync.command(params)
        self.deny('state');self.init()
        self.assertEqual(op('state')['mail'][0]['body'],'Секрет')
    def test_delivery(self):
        op=self.run_op
        v=op('draft',title='Вопрос',body='Вечером',room='A',file=dict(name='hello',data=enc(b'Hello')))
        self.deny('queue',id=v['id'],rev='bad')
        k=op('queue',**v)['id'];self.assertEqual(k,op('queue',**v)['id'])
        data=op('export',ids=[k]);self.assertIsInstance(data,bytes)
        d=wrap('a.mpost',data)
        for n in (1,0):self.assertEqual(op('import',**d,selected=[0])['count'],n)
        changed=json.loads(data);changed['items'][0]['title']='Другая тема'
        self.deny('import',**wrap('duplicate.mpost',dump(changed)),selected=[0])
        m,out,draft=op('state')['mail']
        self.assertEqual((m['state'],out['state'],draft['state']),('in','out','draft'))
        receipt=op('export',ids=[m['id']]);wrong=json.loads(receipt);wrong['items'][0]['proof']='0'*64
        self.deny('import',**wrap('a.mpost',dump(wrong)),selected=[0])
        for n in (1,0):self.assertEqual(op('import',**wrap('r.mpost',receipt),selected=[0])['count'],n)
        self.assertEqual(op('state')['mail'][1]['state'],'sent')
        self.deny('dropDraft',**v);op('dropDraft',**v,confirm=True);self.assertEqual(len(op('state')['mail']),2)
    def upload(self,raw,name):
        op=self.run_op;c=op('course',name='Введение')['id']
        k=op('mediaStart',course=c,name=name,size=len(raw))['id']
        self.deny('mediaBlock',id=k,data=enc(raw),offset=1)
        self.deny('mediaFinish',id=k)
        op('mediaBlock',id=k,data=enc(raw),offset=0);op('mediaFinish',id=k)
        return c,k
    def test_course(self):
        op=self.run_op;b=b'%PDF-1.6';c,k=self.upload(b,'one.pdf')
        self.assertEqual(op('mediaOpen',course=c,id=k),b)
        self.deny('position',course=c,lesson=k,position=0)
        p=dict(course=c,lesson=k,position=3);op('position',**p)
        op('chapter',**p,title='Глава 3');op('linkNote',**p,title='Задание',body='Текст')
        op('card',**p,q='Вопрос',answer='Ответ');v=op('state')
        l=v['courses'][0]['lessons'][0]
        self.assertEqual(l['position'],3);self.assertEqual(l['marks'][1]['note'],v['notes'][0]['id'])
        x=dict(**p,id=v['cards'][0]['id'],due=0,ok=True);op('review',**x);self.deny('review',**x)
        self.assertGreater(op('state')['cards'][0]['due'],time.time()+86000)
        self.deny('mediaStart',course=c,name='x.zip',size=10)
        f=op('mediaStart',course=c,name='x.mp4',size=2)['id']
        op('mediaBlock',id=f,data=enc(b'xx'),offset=0);self.deny('mediaFinish',id=f);op('mediaCancel',id=f)
        self.assertFalse(list(self.app.hub37.root.glob('*.part')))
    def test_profile_video(self):
        op=self.run_op;raw=b'\x1aE\xdf\xa3Hello';c,k=self.upload(raw,'clip.webm')
        u=op('mediaOpen',id=k,course=c)['url']
        h=serve(self.app);threading.Thread(target=h.serve_forever,daemon=True).start()
        self.addCleanup(h.server_close);self.addCleanup(h.shutdown)
        def get(r,site='same-origin'):
            conn=http.client.HTTPConnection(h.host,timeout=5)
            try:
                conn.request('GET',u,headers={'Range':r,'Sec-Fetch-Site':site});res=conn.getresponse()
                return res.status,res.read()
            finally:conn.close()
        self.assertEqual(get('bytes=4-6'),(206,b'Hel'));self.assertEqual(get('bytes=-2'),(206,b'lo'))
        self.assertEqual(get('bytes=100-')[0],416);self.assertEqual(get('bytes=4-','cross-site')[0],403)
        op('note',path='Тест',body='Скрыто');op('draft',title='QA',body='A')
        self.app.sync.command(dict(op='register',name='Test',password=os.urandom(20).hex(),create=True))
        self.deny('state');self.assertEqual(get('bytes=0-')[0],403);self.init()
        v=op('state');self.assertFalse(v['notes'] or v['courses'] or v['mail'])
if __name__=='__main__':unittest.main(verbosity=2)
