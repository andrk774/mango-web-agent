"""No WAN or real credentials. Exercise owner authorization, task isolation and the in-memory desk."""
import base64,hashlib,os,sys,time,tempfile,secrets,json,shutil,threading,unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch
root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root/'app'))
from server import Workshop,Project,dump,uid
from desk367 import checkfile,LIMIT
class Center(unittest.TestCase):
    def setUp(self):
        td=tempfile.TemporaryDirectory();self.addCleanup(td.cleanup)
        self.tmp=w=Path(td.name).resolve()
        env=patch.dict(os.environ,{'MANGO36_HOME':str(w/'user'),'MANGO_DEVICE_ONLY':'0'})
        env.start();self.addCleanup(env.stop)
        self.app=a=Workshop(Project(Path(shutil.copytree(root/'demo',w/'sample'))))
        self.s=s=a.sync
        s.command(dict(op='register',name='Test',password=secrets.token_urlsafe(20),create=True))
        self.profile=s.profile.active[:12]
        self.app.lan=True
        s.live=SimpleNamespace(ip='127.0.0.1',server_port=50000,pin='1'*64,shutdown=lambda:None,server_close=lambda:None)
        self.addCleanup(s.stop,True)
        self.link()
    def desk(self,act,**d):
        return self.app.dispatch(self.app.key,'deskpanel',dump(dict(action=act,**d)))
    def link(self):
        code=self.desk('invite',label='A')['code']
        self.t=code.split('/')[-1]
        joined=self.s.exchange(self.s.live,self.t,dict(op='deckJoin'))
        self.device,self.key=joined['device'],joined['token']
    def phone(self,act,**d):
        return self.s.exchange(self.s.live,self.key,dict(device=self.device,op='deck',action=act,**d))
    def task(self,action='run',**extra):
        d=dict(id=uid(),kind='chat',question='буфер',body='',model=-1,profile=self.profile,action=action)
        d.update(extra)
        return self.app.dispatch(self.app.key,'taskpanel',dump(d))
    def grant(self,name,on=True):
        self.desk('grant',device=self.device,cap=name,on=on)
    def test_owner_only(self):
        key=uid();self.app.roles[key]=('edit',time.monotonic()+10)
        for op in ['deskpanel','taskpanel']:
            with self.assertRaises(ValueError):self.app.dispatch(key,op,dump(dict(action='info')))
        self.assertFalse(self.s.profile.read()['devices'])
        with self.assertRaises(ValueError):self.phone('grant',cap='file',on=True)
        with self.assertRaises(ValueError):self.s.exchange(self.s.live,self.key,dict(op='sync'))
    def test_one_use_expiry(self):
        with self.assertRaises(ValueError):self.s.precheck(self.s.live,self.t,100)
        code=self.desk('invite')['code']
        self.s.deck.ticket['until']-=121
        with self.assertRaises(ValueError):self.s.precheck(self.s.live,code.split('/')[-1],100)
        self.app.offline=True
        with self.assertRaises(ValueError):self.desk('invite')
        with self.assertRaises(ValueError):self.phone('status')
    def test_no_clip_history(self):
        self.grant('clip')
        secret=secrets.token_hex(32)
        self.phone('put',cap='clip',value=secret)
        with self.assertRaises(ValueError):self.phone('put',cap='clip',value='oops')
        self.grant('clip',False);self.grant('clip')
        self.assertNotIn('clip',self.desk('status',device=self.device)['pending'])
        self.assertFalse(any(secret.encode() in p.read_bytes() or self.key.encode() in p.read_bytes() for p in (self.tmp/'user').rglob('*.json')))
    def test_size_hash_name(self):
        data=b'0'*LIMIT
        def packet():return dict(name='ok.bin',hash=hashlib.sha256(data).hexdigest(),body=base64.b64encode(data).decode())
        self.assertEqual(checkfile(packet())['size'],LIMIT)
        data+=b'1'
        with self.assertRaises(ValueError):checkfile(packet())
        data=b'abcd'
        for d in [dict(hash='f'*64),dict(name='../x'),dict(name='NUL.data'),dict(name='a.exe:foo')]:
            with self.assertRaises(ValueError):checkfile({**packet(),**d})
    def test_separate_devices(self):
        self.grant('input');self.phone('put',cap='input',x=0,y=1000)
        with self.assertRaises(ValueError):self.phone('put',cap='input',x=True,y=321)
        with self.assertRaises(ValueError):self.phone('put',cap='clip',value='test')
        first=self.device;key=self.key
        self.link()
        self.assertFalse(any(self.phone('status')['rights'].values()))
        with self.assertRaises(ValueError):self.s.exchange(self.s.live,key,dict(op='deck',device=self.device,action='status'))
        self.desk('leave',device=first)
        self.s.precheck(self.s.live,self.key,100)
        with self.assertRaises(ValueError):self.s.precheck(self.s.live,key,100)
        self.desk('endAll')
        with self.assertRaises(ValueError):self.s.precheck(self.s.live,self.key,100)
    def test_local_privacy(self):
        self.assertIn('Буфер',self.task()['answer'])
        self.assertEqual([],self.task('info')['history'])
        v=self.task(save=True)
        entry=self.task('info')['history'][0]
        self.assertEqual(v,entry)
        self.assertNotIn('body',entry);self.assertNotIn('question',entry)
        self.task('forget',id=entry['id'])
        self.assertEqual([],self.task('info')['history'])
        self.s.stop(True)
        self.assertFalse(self.s.deck.known(self.key))
        with self.assertRaises(ValueError):self.task()
        self.task(profile='guest',save=True)
        self.assertFalse(self.task('info')['history'])
    def test_static(self):
        out=self.tmp/'side-effect'
        code='def test():\n    open('+repr(str(out))+',"w").write("123") # TODO'
        self.assertIn('TODO',self.task(kind='code',body=code,question='')['answer'])
        self.assertFalse(out.exists())
        self.assertIn('чертёж',self.task(kind='doc',body='Готов чертёж.',question='')['answer'])
        with self.assertRaises(ValueError):self.task(model=1)
        with self.assertRaises(ValueError):self.task(body='x'*100001)
    def test_cancel(self):
        started=threading.Event()
        def model(m,p,stop,**kw):
            started.set()
            self.assertTrue(stop.wait(4))
            return dict(body='discard',backend='CPU',peakMiB=1)
        path=self.tmp/'test.gguf';path.touch();self.app.models=[path];errors=[]
        job=uid()
        def run():
            try:self.task(id=job,model=0,name=path.name,save=True)
            except Exception as e:errors.append(e)
        with patch.object(self.app.gpu,'route',side_effect=model):
            t=threading.Thread(target=run);t.start()
            self.assertTrue(started.wait(3))
            with self.assertRaises(ValueError):self.task()
            self.task('stop',id=job);t.join(5)
        self.assertIsInstance(errors[0],ValueError)
        self.assertIsNone(self.app.running)
        self.assertFalse(self.task('info')['history'])
    def test_same_grant_preserves_delivery(self):
        self.grant('clip')
        self.phone('put',cap='clip',value='Уже отправлено')
        self.grant('clip')
        self.assertIn('clip',self.desk('status',device=self.device)['pending'])
        self.assertEqual(self.desk('get',device=self.device,cap='clip')['value'],'Уже отправлено')
    def test_stale_permission_request(self):
        self.grant('file')
        gen=self.phone('status').get('generation',{}).get('file',0)
        self.grant('file',False);self.grant('file')
        with self.assertRaises(ValueError):
            self.phone('put',cap='file',name='old.bin',hash=hashlib.sha256(b'').hexdigest(),body='',generation=gen)
    def test_stale_qr_close(self):
        old=self.desk('invite')
        recent=self.desk('invite')
        self.desk('discard',ticket=old.get('ticket',''))
        self.assertTrue(self.s.deck.known(recent['code'].rsplit('/',1)[-1]))
    def test_broken_journal_does_not_block_revoke(self):
        p=self.s.deck.path()
        raw=b'{"incomplete":'
        p.write_bytes(raw)
        info=self.desk('info',journal=True)
        self.assertTrue(info['failed'])
        self.assertEqual(info['devices'][0]['device'],self.device)
        self.desk('endAll')
        self.assertFalse(self.s.deck.known(self.key))
        self.assertEqual(p.read_bytes(),raw)
    def test_bad_history_is_preserved(self):
        import tasks367
        p=tasks367.path(self.app,self.s.profile.active)
        bad=b'{"wrong":true}'
        p.write_bytes(bad)
        v=self.task('info')
        self.assertEqual(v['history'],[])
        self.assertTrue(v['warning'])
        r=self.task(save=True)
        self.assertTrue(r['answer'] and r['warning'])
        self.assertEqual(p.read_bytes(),bad)
    def test_result_on_disk_full(self):
        with patch('tasks367.atomic',side_effect=OSError('disk full')):
            v=self.task(save=True)
        self.assertIn('Буфер',v['answer'])
        self.assertTrue(v['warning'])
        self.assertEqual(self.task('info')['history'],[])
    def test_missing_model_does_not_hide_others(self):
        actual=self.tmp/'available.gguf';actual.touch()
        self.app.models=[self.tmp/'missing.gguf',actual]
        rows=self.task('info')['models']
        self.assertEqual([(r['index'],r['name']) for r in rows],[(1,'available.gguf')])
    def test_cancel_arrives_before_job(self):
        i=uid()
        self.task('stop',id=i)
        with self.assertRaises(ValueError):self.task(id=i,save=True)
        self.assertFalse(self.task('info')['history'])
        self.assertTrue(self.task()['answer'])
    def test_logout_during_run(self):
        started=threading.Event();resume=threading.Event()
        def fn(kind,q,b):
            started.set();resume.wait(4);return 'не сохранять'
        old=self.s.profile.active
        errors=[]
        def go():
            try:self.task(save=True)
            except Exception as exc:errors.append(exc)
        with patch('tasks367.local',side_effect=fn):
            worker=threading.Thread(target=go);worker.start()
            self.assertTrue(started.wait(2))
            self.s.stop(True)
            self.s.profile.active=old
            resume.set();worker.join(6)
        self.assertTrue(errors)
        self.assertIsNone(self.app.running)
        self.assertFalse(self.task('info')['history'])
    def test_file_names_and_byte_limit(self):
        for f in ['CON .txt','a\tb.txt','\u200b','COM¹.log','界'*100]:
            with self.subTest(f=f):
                with self.assertRaises(ValueError):
                    checkfile(dict(name=f,body='',hash=hashlib.sha256(b'').hexdigest()))
    def test_cancel_outgoing_item(self):
        self.grant('clip')
        v=self.phone('put',cap='clip',value='A')
        first=v['id']
        self.phone('withdraw',cap='clip',id=first)
        self.phone('put',cap='clip',value='B')
        with self.assertRaises(ValueError):self.phone('withdraw',cap='clip',id=first)
        self.assertEqual(self.desk('get',device=self.device,cap='clip')['value'],'B')
    def test_task_todo_mixed_indent(self):
        v=self.task(kind='code',body='\t  # TODO выполнить')
        self.assertIn('Смешаны отступы',v['answer'])

if __name__=='__main__':unittest.main()
