"""Run with python -B -m unittest qa.test_automation in the portable folder."""
import io,json,os,subprocess,sys,tempfile,threading,time,unittest,zipfile
from pathlib import Path
from unittest.mock import patch
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'app'))
import automation372 as auto, flow_worker372 as worker, flow_guard372 as guard, writing372 as words
from server import Workshop,Project,dump

def spec(steps='clean unique',limit=10):
    return dict(name='Проверка',steps=steps.split(),timeout=limit)
class Tests(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.t=Path(tmp.name).resolve()
        self.p=auto.Panel(self.t/'panel')
        self.addCleanup(self.p.close)
    def task(self,steps='clean unique',body='А\nА\n Б ',action='run'):
        self.p.command(dict(action=action,recipe=spec(steps),body=body))
        self.p.thread.join(15)
        self.assertFalse(self.p.thread.is_alive())
        return self.p.job
    def test_run_restore_isolation(self):
        j=self.task(body='Июнь\nИюнь\n<private>секрет</private>')
        self.assertEqual(j['state'],'done',j)
        initial=j['result']
        self.assertEqual(self.p.store.get(initial)[1].decode(),'Июнь\n[скрыто]')
        p=auto.Panel(self.p.store.root)
        new=p.command(dict(action='restore',id=initial))
        self.assertNotEqual(new['id'],initial)
        self.assertEqual(new['preview'],'Июнь\n[скрыто]')
        self.assertEqual(new['digest'],p.store.get(initial)[0]['digest'])
        self.assertNotIn('секрет',json.dumps(p.state(),ensure_ascii=False))
        with self.assertRaises(ValueError):auto.Panel(self.t/'other').store.get(initial)
        with p.store.db() as db:db.execute('update records set result=?',(b'tamper',))
        with self.assertRaises(ValueError):p.command(dict(action='restore',id=initial))
    def test_test_no_snapshot(self):
        self.assertEqual(self.task(action='test')['state'],'test')
        self.assertFalse(self.p.state()['history'])
        self.assertFalse(self.p.state()['flows'])
    def test_invalid(self):
        for steps in ['unknown','png','clean clean','csv clean','odt video','../file','clean;run','']:
            with self.assertRaises(ValueError):
                self.p.command(dict(action='run',recipe=spec(steps),body='ok'))
        for part in [dict(path='../file'),dict(exe='test'),dict(timeout=False),dict(timeout=181),dict(timeout=0),dict(steps=[{}])]:
            with self.assertRaises(ValueError):
                self.p.command(dict(action='run',recipe={**spec(),**part},body='ok'))
        self.assertEqual(self.p.state()['events'][0]['kind'],'alert')
        self.assertIsNone(self.p.job)
    def test_integrity(self):
        self.assertEqual(self.p.command(dict(action='probe'))['events'][0]['kind'],'test')
        if os.name!='nt':
            (self.t/'alias').symlink_to(self.p.store.root)
            with self.assertRaises(ValueError):auto.Store(self.t/'alias')
            (self.t/'control').symlink_to(self.t/'outside')
            with self.assertRaises(guard.Alarm):guard.verify(self.t,b'abcd')
    def test_definitions(self):
        key=self.p.command(dict(action='save',recipe=spec(),id='',rev=''))['id']
        entry=self.p.state()['flows'][0]
        update=dict(action='save',recipe=spec('count'),id=key,rev=entry['rev'])
        self.p.command(update)
        with self.assertRaises(ValueError):self.p.command(update)
        self.assertEqual(self.p.state()['flows'][0]['recipe']['steps'],['count'])
    def test_formats(self):
        self.assertEqual(worker.convert('sort','Z\na'),b'a\nZ')
        self.assertEqual(worker.convert('links','https://example.org https://example.org'),b'https://example.org')
        self.assertIn('TODO',worker.convert('tasks','Test\nTODO new').decode())
        self.assertEqual(json.loads(worker.convert('csv','A;B\n001;2')),[dict(A='001',B='2')])
        for inp in ['{"a":1,"a":2}','NaN','{"t":']:
            with self.assertRaises(ValueError):worker.convert('json',inp)
        for inp in ['x;x\n1;2','a;b\n1']:
            with self.assertRaises(ValueError):worker.convert('csv',inp)
        self.assertNotIn(b'<image',worker.poster('<image href="x"/>'))
        with zipfile.ZipFile(io.BytesIO(worker.odt('Юг <test>'))) as doc:
            self.assertIn(b'&lt;test&gt;',doc.read('content.xml'))
        self.assertEqual(self.task('csv','bad')['state'],'error')
    def test_program_missing(self):
        with patch.object(auto,'programs',return_value={}):
            with self.assertRaisesRegex(ValueError,'Inkscape'):self.task('svg png')
    def test_shield_worker_change(self):
        fake=self.t/'job.py'
        fake.write_text("import sys,time\nsys.stdin.read(1)\nopen('control','w').write('new')\ntime.sleep(10)\n")
        with patch.object(guard,'WORKER',fake):
            self.assertIn('Shield',self.task('clean')['error'])
        self.assertFalse(self.p.store.state()['history'])
    def test_watchdog_and_abort(self):
        fake=self.t/'job.py'
        fake.write_text("import sys,time\nsys.stdin.read(1)\ntime.sleep(9)\n")
        with patch.object(guard,'WORKER',fake):
            self.p.command(dict(action='run',recipe=spec('count',1),body='x'))
            with self.assertRaises(ValueError):self.task()
            self.p.thread.join(4)
            self.assertIn('Watchdog',self.p.job['error'])
            self.p.command(dict(action='run',recipe=spec(),body='x'))
            self.p.command(dict(action='cancel',id=self.p.job['id']))
            self.p.thread.join(4)
            self.assertEqual(self.p.job['state'],'error')
            self.assertEqual(self.p.store.state()['history'],[])
    def test_bound_history(self):
        for i in range(15):
            self.p.store.record(dict(recipe=spec(),body=str(i)),str(i).encode(),'process',0,'Запуск')
        self.assertEqual(len(self.p.state()['history']),12)
    def test_editor(self):
        src='На данный момент 25 заявок.\n«В настоящее время»\n~~~\nНа данный момент\n~~~\n|на данный момент|\nОн должен проверить в настоящее время.\nhttps://example.org'
        self.assertEqual(words.edit(src,'plain'),'Сейчас 25 заявок.'+src[src.index('\n'):])
        self.assertIn('источник',words.edit('Эксперты считают, что всё хорошо','lint'))
        self.assertIn('To try',words.edit('In order to try','voice'))
        self.assertIn('Сейчас',self.task('plain','В настоящее время работаем',action='test')['preview'])
        self.assertTrue(words.preview('Great question! In order to build a sample, start today.','voice','Hello. Hi. How are you?')['compact'])
    def test_cli(self):
        def cli(*cmd):
            return subprocess.run([sys.executable,'-I','-B',str(ROOT/'app/mango_cli372.py'),*cmd],
                cwd=self.t,env=dict(os.environ,MANGO36_HOME=str(self.t/'profile')),capture_output=True,input=b'a\na\nb')
        r=cli('run','unique','--out','res.txt')
        self.assertEqual(r.returncode,0,r)
        key=json.loads(r.stdout)['id']
        self.assertEqual(cli('restore',key,'--out','new.txt').returncode,0)
        self.assertEqual((self.t/'new.txt').read_bytes(),b'a\nb')
        self.assertNotEqual(cli('restore',key,'--out','../out.txt').returncode,0)
        self.assertNotEqual(cli('restore',key,'--out','res.txt').returncode,0)
    def test_history_after_repeated_restore(self):
        initial=self.task('unique','Данные')['result']
        key=initial
        for _ in range(13):
            restored=self.p.command(dict(action='restore',id=key))
            key=restored['id']
        state=self.p.state()
        self.assertEqual(len(state['history']),12)
        self.assertNotIn(initial,[v['id'] for v in state['history']])
        current=self.p.command(dict(action='read',id=state['job']['result']))
        self.assertEqual(current,restored)
        self.assertEqual(current['preview'],'Данные')
    def test_no_restore_during_operation(self):
        key=self.task()['result']
        with self.p.lock:
            self.p.command(dict(action='run',recipe=spec(),body='Другая задача'))
            with self.assertRaises(ValueError):
                self.p.command(dict(action='restore',id=key))
        self.p.thread.join(15)
        self.assertEqual(self.p.job['state'],'done')
    def test_rejected_cli_export_does_not_store_material(self):
        def run(*args):
            return subprocess.run([sys.executable,'-I','-B',str(ROOT/'app/mango_cli372.py'),*args],
                cwd=self.t,env=dict(os.environ,MANGO36_HOME=str(self.t/'cli')),capture_output=True,input=b'Draft')
        existing=self.t/'exists.txt'
        existing.write_bytes(b'Original')
        for name in ['exists.txt','out.csv','../out.txt','wrong?.txt']:
            with self.subTest(name=name):
                r=run('run','unique','--out',name)
                self.assertNotEqual(r.returncode,0,r)
                self.assertIn('error',json.loads(r.stdout))
                self.assertEqual(json.loads(run('history').stdout)['history'],[])
        self.assertEqual(existing.read_bytes(),b'Original')
    def test_csv_skip_empty_lines_keep_quoted_and_empty_fields(self):
        src='\nКод;Цена;Текст\r\n001;1,20;"Один\n\nдва"\n\n002;0;"а;б"\n;;\n'
        rows=json.loads(worker.convert('csv',src))
        self.assertEqual(rows,[
            {'Код':'001','Цена':'1,20','Текст':'Один\n\nдва'},
            {'Код':'002','Цена':'0','Текст':'а;б'},
            {'Код':'','Цена':'','Текст':''}])
        self.assertEqual(json.loads(worker.convert('csv','"x,y",z\n"1;2",a')),[{'x,y':'1;2','z':'a'}])
        self.assertEqual(json.loads(worker.convert('csv','A\tB\n'+'я'*4600+'\t12'))[0]['B'],'12')
    def test_format_errors_actionable(self):
        for mode,body,why in [('csv','A;B\n1;2\n3;4;5','CSV.*строк.*3'),
                              ('csv','A;A\n1;2','заголов'),
                              ('json','{"a":true,\n"b":}','JSON.*строк.*2'),
                              ('json','{"a":1,"a":2}','повтор')]:
            with self.subTest(mode=mode,body=body):
                with self.assertRaisesRegex(ValueError,why):
                    worker.convert(mode,body)
    def test_factory_matches_flow_on_csv_and_duplicate_json(self):
        import factory37
        src='\ufeff\n"Вид;товара",Цена\n\n"Деталь;3","6,35"\n'
        self.assertEqual(json.loads(worker.convert('csv',src)),[{'Вид;товара':'Деталь;3','Цена':'6,35'}])
        report=factory37.local(dict(skill='csv'),'',src)
        self.assertIn('Строк · 2. Полей в первой строке · 2',report)
        self.assertIn('Другая длина · []',report)
        self.assertIn('повтор',factory37.local(dict(skill='json'),'','{"a":1,"a":2}'))
    def test_owner_and_factory(self):
        with patch.dict(os.environ,{'MANGO36_HOME':str(self.t/'home'),'MANGO_DEVICE_ONLY':'1'}):
            project=self.t/'project'
            project.mkdir()
            app=Workshop(Project(project))
            self.addCleanup(app.sync.stop,True)
            state=app.dispatch(app.key,'hub',dump({'op':'init'}))
            ctx={k:state[k] for k in ['user','epoch']}
            req=dict(op='automation',request=dict(action='state'),**ctx)
            with self.assertRaises(ValueError):app.dispatch('invalid','hub',dump(req))
            with self.assertRaises(ValueError):app.dispatch(app.key,'hub',dump({**req,'epoch':-1}))
            self.assertEqual(len(app.dispatch(app.key,'hub',dump(req))['tools']),18)
            import factory37
            team=dict(name='Проба',timeout=1,agents=[dict(role='Редактор',skill='plain')])
            with patch.object(factory37,'local',side_effect=lambda *a:time.sleep(1.2) or 'late'):
                app.dispatch(app.key,'hub',dump(dict(op='factoryRun',team=team,body='Пример',query='Тест',**ctx)))
                thread=app.hub37.worker
                if thread:thread.join(5)
            self.assertIn('Watchdog',app.hub37.jobs[0]['error'])
            self.assertEqual(app.hub37.jobs[0]['steps'],[])

if __name__=='__main__':unittest.main()
