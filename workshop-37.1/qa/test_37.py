import unittest,os,sys,json,io,zipfile,base64,secrets,threading,time,subprocess,tempfile,shutil,hashlib
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch
root=Path(__file__).resolve().parents[1];sys.path.insert(0,str(root/'app'))
from server import Workshop,Project,dump,uid
import hub37,work37,office37,windows31,voice23,speed37
def fixture(kind='docx'):
    b=io.BytesIO()
    with zipfile.ZipFile(b,'w') as z:
        z.writestr('[Content_Types].xml','<Types/>')
        z.writestr('word/header1.xml','header');z.writestr('word/media/image1.png',b'fakeimage')
        z.writestr('word/footer1.xml','footer')
        z.writestr('word/styles.xml','styles')
        z.writestr('ppt/charts/chart1.xml','chart')
        z.writestr('word/document.xml','<w:document xmlns:w="urn:word"><w:tbl><w:p><w:r><w:rPr><w:b/></w:rPr><w:t>Старый</w:t></w:r><w:r><w:t> текст</w:t></w:r></w:p></w:tbl></w:document>')
        z.writestr('ppt/slides/slide1.xml','<p:sld xmlns:p="urn:p" xmlns:a="urn:a"><a:p><a:r><a:t>Title</a:t></a:r></a:p></p:sld>')
        z.writestr('xl/sharedStrings.xml','<sst><si><t>a</t></si></sst>')
        z.writestr('xl/worksheets/sheet1.xml','<sheet><row><c t="s" r="A1"><v>0</v></c><c t="s" r="B1"><v>0</v></c><c r="C1"><f>SUM(D1:D4)</f><v>5</v></c><c r="D1"><v>2</v></c></row></sheet>')
    return b.getvalue()
class QA(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory();self.addCleanup(tmp.cleanup)
        self.tmp=t=Path(tmp.name).resolve();w=t/'sample';w.mkdir()
        p=patch.dict(os.environ,{'MANGO36_HOME':str(t/'user'),'MANGO_DEVICE_ONLY':'0'})
        p.start();self.addCleanup(p.stop)
        (w/'task.py').write_text('print(1)\n')
        self.app=a=Workshop(Project(w));self.root=w
        self.s=a.sync;self.addCleanup(a.sync.stop,True)
        self.data={};self.init()
    def init(self):
        v=self.h('init')
        self.data=dict(user=v['user'],epoch=v['epoch'])
    def h(self,op,**d):
        return self.app.dispatch(self.app.key,'hub',dump(dict(op=op,**self.data,**d)))
    def wait_for_queue(self):
        worker=self.app.hub37.worker
        if worker:worker.join(5)
        self.assertIsNone(self.app.hub37.worker)
    def test_git(self):
        def git(*a):subprocess.run(['git','-C',str(self.root),*a],stdout=subprocess.DEVNULL,check=True)
        git('init','-q');git('add','task.py');git('-c','user.email=test@example.invalid','-c','user.name=QA','commit','-qm','test')
        edits=[]
        for i in range(2):
            eid=self.h('fork',approved=True,title='test')['id'];name='task.py'
            self.assertIn(name,self.h('inspect',id=eid)['files'])
            v=self.h('view',id=eid,name=name)
            v=self.h('edit',id=eid,name=name,rev=v['rev'],value=f'print({i+2})\n')
            self.assertTrue(v['ready'])
            edits.append(dict(id=eid,name=name,ticket=v['ticket'],approved=True))
        self.assertTrue(Path(self.h('apply',**edits[0])['backup']).exists())
        self.assertRaises(ValueError,self.h,'apply',**edits[1])
        self.assertEqual((self.root/name).read_text(),'print(2)\n')
        self.assertEqual((Path(self.h('branches')['work'][0]['folder'])/name).read_text(),'print(3)\n')
        self.assertFalse(work37.verify('task.py','print(')[0])
    def test_backup(self):
        self.assertEqual(self.h('createBackup'),self.h('checkBackup'))
        self.assertTrue(self.h('getBackup').startswith(b'PK'))
    def test_roles(self):
        self.app.running=dict(action='busy',stop=threading.Event())
        ids=[self.h('add',kind='doc',query='текст',body='Текст.',roles=[-1]*3)['id'] for _ in range(3)]
        self.h('cancel',id=ids[1]);self.app.running=None
        self.wait_for_queue()
        jobs=self.h('state')['jobs']
        self.assertEqual([j['status'] for j in jobs],['готово','отменено','готово'])
        self.assertEqual(len(jobs[0]['steps']),3)
        self.assertIsNone(self.app.running)
        self.assertEqual(self.h('state')['events'][0]['message'].split()[1],ids[2][:8])
    def test_identity(self):
        self.h('template',name='one',text='текст')
        self.s.command(dict(op='register',name='Test',password=secrets.token_urlsafe(20),create=True))
        self.assertRaises(ValueError,self.h,'state')
        self.init();self.assertEqual(self.h('templates'),[])
        self.s.stop(True);self.assertRaises(ValueError,self.h,'state')
        self.init();self.assertEqual(len(self.h('templates')),1)
    def test_mobile(self):
        s=self.s;s.command(dict(op='register',name='Test',password=secrets.token_urlsafe(20),create=True));self.init()
        self.app.lan=True
        s.live=SimpleNamespace(ip='127.0.0.1',server_port=5500,pin='1'*64,shutdown=lambda:None,server_close=lambda:None)
        invite=s.deck.desktop(dict(action='invite',label='mobile'))
        j=s.exchange(s.live,invite['code'].split('/')[-1],dict(op='deckJoin'))
        dev=j['device']
        def phone(act,**d):return s.exchange(s.live,j['token'],dict(op='deck',device=dev,cap='clip',action=act,**d))
        def grant(on):return s.deck.desktop(dict(action='grant',cap='clip',device=dev,on=on))
        def add():return self.h('add',device=dev,roles=[-1]*3,kind='chat',query='код')
        self.assertRaises(ValueError,add)
        grant(True);add();item=phone('get');phone('ack',id=item['id'])
        code=item['value'].split('ДА ')[1].split()[0]
        phone('put',value='ДА '+code)
        self.wait_for_queue();self.assertEqual(self.h('state')['jobs'][0]['status'],'готово')
        add();grant(False);self.wait_for_queue()
        self.assertEqual(self.h('state')['jobs'][0]['status'],'отменено')
    def test_autosave(self):
        def op(cmd,**d):return self.h('office',request=dict(op=cmd,**d))
        doc=op('open',name='example.docx',body=base64.b64encode(fixture()).decode())
        v=op('save',**dict(doc,changes={'0':'Заголовок'}))
        self.assertRaises(ValueError,op,'save',**doc)
        copy=op('resume',id=doc['id']);self.assertEqual(copy['changes']['0'],'Заголовок')
        data=op('export',id=copy['id'],**v)
        self.assertEqual(office37.process(data,'docx',{})[0][0]['value'],'Заголовок')
    def test_office(self):
        b=fixture()
        for fmt,changes in [('docx',{'0':'Новый текст'}),('pptx',{'0':'Тема'}),('xlsx',{'0':'Новая','2':'=SUM(D1:D2)','3':'7'})]:
            rows,out=office37.process(b,fmt,changes)
            r,_=office37.process(out,fmt,{})
            for k,v in changes.items():self.assertEqual(r[int(k)]['value'],v)
            with zipfile.ZipFile(io.BytesIO(out)) as z:
                self.assertEqual(z.read('word/media/image1.png'),b'fakeimage')
                self.assertEqual(z.read('word/header1.xml'),b'header')
                self.assertEqual(z.read('ppt/charts/chart1.xml'),b'chart')
                if fmt=='docx':
                    for f in (b'w:tbl',b'w:b',b'w:rPr'):self.assertIn(f,z.read('word/document.xml'))
                if fmt=='xlsx':self.assertEqual(r[1]['value'],'a')
        self.assertRaises(ValueError,office37.process,b,'xlsx',{'2':'=WEBSERVICE("https://invalid")'})
        self.assertRaises(ValueError,office37.readxml,b'<!DOCTYPE a><a/>')
        r,out=office37.process(b,'xlsx',{'3':'19'});self.assertEqual(office37.process(out,'xlsx',{})[0][2]['value'],'=SUM(D1:D4)')
    def test_memory(self):
        import assist37
        item=self.h('remember',value='Макет\n<private>данные<private>секция</private>ещё</private>\npassword="example-for-test"\nВыбрали зелёный')[0]
        self.assertNotIn('данные',item['value'])
        self.assertNotIn('example-for-test',item['value'])
        self.assertEqual(assist37.mask('a<private>z'),'a[скрыто]')
        self.assertEqual(self.h('memory',q='макет')[0]['id'],item['id'])
        self.assertEqual(self.h('memory',q='данные'),[])
        job=self.h('add',kind='doc',memo=item['id'],keep=True,roles=[-1]*3,query='Выбрать тон',body='Решение\n<private>не включать</private>')
        worker=self.app.hub37.worker
        if worker:worker.join(3)
        self.assertNotIn('не включать',self.h('rerun',**job)['body'])
        self.assertEqual(len(self.h('memory')),2)
        self.h('forget',id=item['id'],approved=True);self.h('forgetJob',**job,approved=True)
        self.assertEqual(len(self.h('memory')),1)
        self.assertEqual(self.h('state')['jobs'],[])
    def test_audit(self):
        (self.root/'x.html').write_text('<html><img src="a">')
        (self.root/'x.json').write_text('{"not":1,}')
        (self.root/'x.py').write_text('password = "test-value-only"\n')
        (self.root/'x.txt').write_text('hello\n<private>example234</private>')
        (self.root/'secret.txt').write_text('example234')
        r=self.h('audit')
        self.assertEqual(len(r['issues']),2)
        self.assertNotIn('test-value-only',str(r))
        self.assertIn('accessibility-engineering',r['skills'])
        self.assertIn('systematic-debugging',r['skills'])
        self.assertTrue(any('alt' in x for x in r['pages'][0]['notes']))
        self.assertNotIn('test-value-only',str(self.h('audit',q='password')))
        self.assertEqual(self.h('audit',q='example234')['hits'],[])
        self.assertEqual(self.h('audit',q='hello')['hits'][0]['file'],'x.txt')
    def test_expired_profile(self):
        self.app.running=dict(action='busy',stop=threading.Event())
        self.h('add',query='test',kind='doc',roles=[-1]*3)
        self.s.stop(True)
        self.wait_for_queue()
        self.app.running=None;self.init()
        self.assertEqual(self.h('state')['jobs'][0]['status'],'прервано')
    def test_mobile_expiry(self):
        self.assertRaises(ValueError,self.app.dispatch,'not-an-owner','hub',dump(dict(op='init')))
        self.app.lan=True;self.app.offline=True
        self.assertRaises(ValueError,self.h,'startSpeed',approved=True,ip='192.168.0.1')
    def test_uia(self):
        win=windows31.Windows()
        def run(op,*args):return dict(items=[{'label':'Next'},{'label':'Delete'}])
        win.run=run
        def go(op,**args):return win.handle(dict(op='win-'+op,approved=True,**args))['items']
        id=go('list')[0]['id'];items=go('controls',window=id)
        d=dict(op='win-act',window=id,approved=True,button=items[1]['id'])
        self.assertRaises(ValueError,win.handle,d)
        d['button']=items[0]['id'];win.handle(d);self.assertRaises(ValueError,win.handle,d)
        d['button']=go('controls',window=id)[0]['id'];go('list');self.assertRaises(ValueError,win.handle,d)
    def test_offline(self):
        self.assertRaises(ValueError,self.h,'startSpeed',approved=True,ip='192.168.0.7')
        self.assertRaises(ValueError,speed37.Test,'8.8.8.8',lambda:True)
        self.assertRaises(ValueError,self.h,'add',kind='chat',roles=[-1,1,-1],query='test')
    @unittest.skipUnless(voice23.installed(),'Vosk optional')
    def test_audio(self):self.assertEqual(voice23.recognize(bytes(32000))['text'],'')
if __name__=='__main__':unittest.main()
