import sys,os,tempfile,unittest,threading,subprocess,base64,shutil
from pathlib import Path
from unittest.mock import patch
q=Path(__file__).resolve().parents[1];sys.path.insert(0,str(q/'app'))
from server import *
class Changes(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup)
        self.root=Path(self.tmp.name)/'project';shutil.copytree(q/'demo',self.root)
        self.p=Project(self.root);self.app=Workshop(self.p,12345)
        self.ref=self.go('create',title='Проект Солнце')
        self.save(plan='До',files=['index.html','list.csv'],criteria='Прокрутка')
    def go(self,op,**kw):return self.app.dispatch(self.app.key,op,dump({**getattr(self,'ref',{}),**kw}))
    def task(self):return self.go('state')['tasks'][self.ref['id']]
    def save(self,**kw):self.go('save',token=self.task()['token'],**kw)
    def test_focus_and_runs(self):
        self.go('focus');self.go('run',nonce=self.go('prepare',action='test')['nonce'])
        self.app=Workshop(Project(self.root))
        self.assertEqual(self.go('state')['recent'],self.ref['id'])
        self.assertEqual([i['state'] for i in self.task()['runs'][-1]['steps']],['done']*2)
    def test_mode(self):
        self.assertFalse(self.go('state')['agent'])
        self.assertRaises(ValueError,self.go,'pair',op2='new')
        n=self.go('prepare',action='test')['nonce']
        self.assertTrue(self.go('mode',lan=True)['lan'])
        self.assertRaises(ValueError,self.go,'run',nonce=n)
        self.assertFalse(self.go('mode',lan=False)['lan'])
    def test_search(self):
        self.save(ocr='данные\nСиний ёж\nНочь')
        f=self.root/'test.md';f.write_text('Карта\nсиний Ёж\nстрока\npassword: QZX123\n')
        items=self.go('lookup',q='где синий еж')
        self.assertEqual(len(items),2)
        for item in items:self.assertEqual(self.go('cite',**item)['line'],2)
        self.assertFalse(self.go('lookup',q='QZX123'))
        self.assertFalse(self.go('lookup',q='Невидимая планета'))
        f.write_text('другая версия');bad=next(x for x in items if x['path']=='test.md')
        self.assertRaises(ValueError,self.go,'cite',**bad)
        f.unlink();self.assertEqual(len(self.go('lookup',q='синий еж')),1)
        self.assertNotIn('test.md',self.app.index.cache)
    def test_transfer(self):
        def att(x):self.go('attach',token=self.task()['token'],name='object.stl',body=base64.b64encode(x).decode())
        att(b'A');att(b'A')
        a=json.loads(self.go('share'))
        opts=dict(token=self.task()['token'],data=a)
        a['fields']['plan']='После'
        self.assertRaises(ValueError,self.go,'combine',**opts)
        a.pop('integrity');a['attachments'][0].update(body='Qg==',hash=sha(b'B'))
        a['integrity']=sha(dump(a))
        for _ in range(2):v=self.go('combine',token=self.task()['token'],data=a)
        self.assertEqual(len(v),1)
        versions=self.task()['attachments']['object.stl'];self.assertEqual(len(versions),2)
        self.assertEqual([self.go('binary',name='object.stl',hash=i['hash']) for i in versions],[b'A',b'B'])
        self.go('resolve',token=self.task()['token'],conflict=next(iter(v)),take='other')
        self.assertEqual(self.task()['plan'],'После');self.assertEqual(self.task()['fieldHistory'][0]['local'],'До')
        self.assertFalse(self.go('combine',token=self.task()['token'],data=a))
    def test_share_revoke(self):
        k=self.go('invite',role='read',minutes=5)['key']
        def read(op):return self.app.dispatch(k,op,dump(self.ref))
        self.assertFalse(read('state')['audit'])
        for op in ['share','resolve','binary','grant','mode','listen','save','lookup']:self.assertRaises(ValueError,read,op)
        self.go('revoke',key=k[-10:]);self.assertRaises(ValueError,read,'state')
    def test_limits(self):
        class Huge:
            def stat(self):return type('SZ',(),dict(st_size=6*1024**3))
        self.assertRaises(ValueError,fx.preflight,Huge(),2048)
        self.app.models=[Huge()]
        self.assertRaises(ValueError,self.go,'inline',path='index.html',src='test')
    def test_secrets(self):
        for v in ('"password": "topsecret"','Bearer topsecret','OTP 123456','4111 1111 1111 1111','код подтверждения: 7943','cvv=666'):
            self.assertEqual(redact(v).strip('"'),'[скрыто]')
        self.assertRaises(ValueError,self.save,steps=[dict(op='fill',role='textbox',name='Test',value='719325')])
    def test_citation_and_quality(self):
        self.assertEqual(self.go('lookup',q='EUR')[0]['cell'],'C2')
        self.assertTrue(fx.score('Код','return x * x'))
        self.assertFalse(fx.score('Код','x ** 2'))
        self.assertTrue(fx.score('Объяснение','Двоичный поиск'))
        self.assertFalse(fx.score('Объяснение','Быстрая сортировка'))
        self.assertRaises(ValueError,self.go,'clip',title='t',origin='http://127.0.0.1',note='bad')
        new=self.go('clip',title='t',origin='https://example.org',note='password: ABC')
        self.assertNotIn('ABC',self.go('state')['tasks'][new['id']]['plan'])
    def test_checks(self):
        stop=threading.Event()
        for x in [('a.json','{"x":1,"x":2}'),('a.html','<b id="g"></b><i id="g">'),('a.md','~~~\nTest'),('a.py','return 3')]:
            self.assertFalse(fx.isolated(x,stop)['ok'],x)
        self.assertTrue(fx.isolated(('a.py','raise RuntimeError("must not execute")'),stop)['ok'])
    def test_plan_change(self):
        entered=threading.Event()
        def delay(item,stop):entered.set();stop.wait(3);alive(stop)
        n=self.go('prepare',action='test')['nonce']
        with patch.object(fx,'isolated',delay),concurrent.futures.ThreadPoolExecutor() as pool:
            job=pool.submit(self.go,'run',nonce=n)
            self.assertTrue(entered.wait(2))
            self.save(plan='Только таблица',files=['list.csv'])
            self.assertRaises(Stopped,job.result)
        t=self.task();self.assertEqual(t['runs'][-1]['status'],'cancelled')
        self.assertEqual(self.go('prepare',action='test')['names'],['list.csv'])
        self.assertIn('Только таблица',t['events'][-1]['detail'])
    def test_repair_offline(self):
        for name,original,expected in [('data.json','{"t":",}", "items":[17,],}', '{"t":",}", "items":[17]}'),('fix.py','if True\n    pass\n','if True:\n    pass\n')]:
            f=self.root/name;f.write_text(original)
            self.save(files=[name])
            r=self.go('run',nonce=self.go('prepare',action='punctuation',file=name)['nonce'])
            self.assertEqual(r['body'],expected)
            self.assertEqual(f.read_text(),original)
            self.assertEqual(self.go('run',nonce=self.go('prepare',action='patch',files={name:{'from':r['original']['sha'],'body':expected}})['nonce'])['changed'],1)
            self.assertEqual(f.read_text(),expected)
        self.assertRaises(ValueError,fx.local_fix,'a.json','{"x":",}"}')
        self.assertRaises(ValueError,fx.local_fix,'a.json','{,}')
    def test_repair(self):
        f=self.root/'broken.py';f.write_text('if True')
        self.save(files=[f.name]);self.app.models=[f]
        for body in ['if :','if True: pass']:
            n=self.go('prepare',action='repair',file=f.name)['nonce']
            with patch('server.call_model',side_effect=[dict(body='if'),dict(body=body)]) as call:
                r=self.go('run',nonce=n)
            self.assertEqual(call.call_count,2)
            self.assertEqual(bool(r['body']),body.endswith('pass'))
            self.assertTrue(r['attempts'][1]['diff']);self.assertEqual(f.read_text(),'if True')
    def test_skill(self):
        src='\ufeff---\r\nname: "Мастер"\r\nlicense: MIT\r\nversion: 2\r\nsource: local\r\n---\r\n# Заголовок\nПроверка'
        a=self.go('skill',raw=src);self.assertEqual(a['meta']['license'],'MIT')
        self.assertFalse(self.go('state')['skills'])
        self.go('skill',raw=src,accept=a['accept']);b=self.go('skill',raw=src+'!')
        self.assertEqual(b['previous'],a['meta']);self.assertIn('Проверка!',b['diff'])
        self.assertEqual(self.go('state')['skills']['Мастер']['body'],a['body'])
        self.assertRaises(ValueError,self.go,'skill',raw='# T\n'+'Я'*16000)
        if os.environ.get('I') and os.environ.get('W'):
            for path in [Path(os.getenv('I'))/'skills14.js',Path(os.getenv('W'))/'public/skills14.js']:
                other=json.loads(subprocess.check_output(['node','-e',"console.log(JSON.stringify(require(process.argv[1]).parse(process.argv[2])[0]))",str(path),src]))
                self.assertEqual((other['name'],other['text']),(a['name'],a['body']))
    def test_queue(self):
        sample=(q/'qa/Example.mreview').read_bytes()
        h=sha(sample);s=self.p.load();s['outbox'][h]=dict(received='')
        atomic(self.p.internal('outbox/'+h+'.mreview'),sample);self.p.save(s)
        self.go('mode',lan=True)
        with patch.object(self.app.agent,'send',side_effect=[ConnectionError(),{'size':len(sample)}]) as send:
            self.assertRaises(ConnectionError,self.go,'push',hash=h)
            self.assertEqual(self.go('state')['outbox'][h]['stage'],'retry')
            self.go('push',hash=h)
            self.assertRaises(ValueError,self.go,'ack',hash=h,receipt='x')
            self.go('ack',hash=h,receipt=h)
            self.assertTrue(self.go('push',hash=h)['reused'])
            self.assertEqual(send.call_count,2)
if __name__=='__main__':unittest.main(verbosity=2)
