"""Profile database, validation and execution shared by Mango CLI and desktop."""
import json, os, sqlite3, threading, time, tempfile
from contextlib import contextmanager
from pathlib import Path
import assist37
from project import check,guarded,dump,text,sha,uid,now
from flow_worker372 import STEPS,plan,programs
from flow_guard372 import Alarm,execute,verify,validate_output

EXAMPLES=[
    ('Список задач','clean tasks unique','TODO Подготовить макет\nВстреча в мае\nTODO Передать отчёт\nTODO Подготовить макет'),
    ('Проверка прайса','csv','Артикул;Товар;Цена\n001;Альбом;400\n002;Блокнот;250'),
    ('Объявление','clean svg','День открытых дверей\nМастерская керамики\nСуббота, 12:00\nВход по записи'),
    ('Отчёт в PDF','clean unique odt pdf','Итоги недели\nСогласован макет\nОтправлены документы'),
    ('Видеокарточка','clean svg png video','Летняя коллекция\nКерамика ручной работы\nОткрытие в субботу'),
    ('График продаж','bars','7 11 6 13 8 17 12')]
def recipe(raw):
    check(type(raw) is dict and set(raw)=={'name','steps','timeout'},'Shield отклонил параметры сценария')
    plan(raw['steps'])
    timeout=raw['timeout']
    check(type(timeout) is int and 1<=timeout<=180,'Лимит времени от 1 до 180 секунд')
    check(type(raw['name']) is str)
    name=text(assist37.scrub(raw['name']),70)
    check('\n' not in name)
    return dict(name=name,steps=list(raw['steps']),timeout=timeout)

def material(body):
    check(type(body) is str and 0<len(body)<=60000,'Нужен текст до 60 000 знаков')
    value=assist37.mask(body.replace('\r\n','\n'))
    text(value,60000)
    return value

def catalog():
    avail=programs()
    return {k:dict(label=label,source=src,target=dst,tool=tool,ready=not tool or tool in avail)
            for k,(src,dst,tool,label) in STEPS.items()}

def guarded_test():
    import secrets
    with tempfile.TemporaryDirectory(prefix='mango-probe-') as d:
        folder=Path(d).resolve()
        marker=secrets.token_bytes(32)
        p=folder/'control'
        p.write_bytes(marker)
        verify(folder,marker)
        p.write_bytes(b'probe')
        try:verify(folder,marker)
        except Alarm:return
    raise Alarm('Контрольное изменение не обнаружено')

class Store:
    def __init__(self,root):
        self.root=Path(root).absolute()
        check(self.root.resolve()==self.root and not self.root.is_symlink(),'Неверное хранилище')
        self.root.mkdir(mode=0o700,parents=True,exist_ok=True)
        with self.db() as db:
            db.executescript("""
            CREATE TABLE IF NOT EXISTS records (
              id TEXT PRIMARY KEY, at TEXT, kind TEXT, name TEXT, fmt TEXT,
              snapshot BLOB, result BLOB, checksum TEXT, mode TEXT, seconds REAL);
            CREATE TABLE IF NOT EXISTS events (at TEXT, kind TEXT, detail TEXT);
            CREATE TABLE IF NOT EXISTS flows (id TEXT PRIMARY KEY, rev TEXT, spec BLOB);
            """)
    @contextmanager
    def db(self):
        path=guarded(self.root,'automation372.sqlite3')
        for suffix in ('-journal','-shm','-wal'):
            guarded(self.root,path.name+suffix)
        db=sqlite3.connect(path,timeout=3)
        db.row_factory=sqlite3.Row
        try:
            with db:yield db
        finally:db.close()
    def event(self,kind,detail,db=None):
        if db is None:
            with self.db() as conn:self.event(kind,detail,conn)
            return
        db.execute('INSERT INTO events VALUES(?,?,?)',(now(),kind,detail))
        db.execute('DELETE FROM events WHERE rowid NOT IN (SELECT rowid FROM events ORDER BY rowid DESC LIMIT 80)')
    def state(self):
        with self.db() as db:
            return dict(flows=[dict(id=v['id'],rev=v['rev'],recipe=json.loads(v['spec'])) for v in
                      db.execute('SELECT * FROM flows ORDER BY rowid DESC')],
                      history=[dict(x) for x in db.execute('SELECT id,at,name,kind,fmt,length(result) AS size,mode,seconds FROM records ORDER BY rowid DESC')],
                      events=[dict(x) for x in db.execute('SELECT * FROM events ORDER BY rowid DESC')])
    def save(self,r,ident,rev):
        with self.db() as db:
            db.execute('BEGIN IMMEDIATE')
            if ident:
                check(db.execute('UPDATE flows SET rev=?, spec=? WHERE id=? AND rev=?',
                       (uid(),dump(r),ident,rev)).rowcount==1,'Сценарий изменён. Откройте заново.')
            else:
                check(db.execute('SELECT COUNT(*) FROM flows').fetchone()[0]<30,'Предел 30 сценариев')
                ident=uid()
                db.execute('INSERT INTO flows VALUES(?,?,?)',(ident,uid(),dump(r)))
            self.event('ok','Сценарий сохранён',db)
        return ident
    def record(self,spec,data,mode,seconds,kind):
        snap=dump(spec)
        fmt=plan(spec['recipe']['steps'])
        ident=uid()
        with self.db() as db:
            db.execute('INSERT INTO records VALUES(?,?,?,?,?,?,?,?,?,?)',(ident,now(),kind,
                spec['recipe']['name'],fmt,snap,data,sha(snap+data),mode,seconds))
            db.execute('DELETE FROM records WHERE rowid NOT IN (SELECT rowid FROM records ORDER BY rowid DESC LIMIT 12)')
            self.event('ok',kind+' · '+fmt.upper()+' · '+ident[:8],db)
        return ident
    def get(self,ident):
        check(type(ident) is str and len(ident)==32,'Неверный номер версии')
        with self.db() as db:
            v=db.execute('SELECT * FROM records WHERE id=?',(ident,)).fetchone()
        check(v is not None,'Запись уже недоступна')
        check(sha(v['snapshot']+v['result'])==v['checksum'],'Shield обнаружил изменение сохранённой версии')
        spec=json.loads(v['snapshot'])
        r=recipe(spec['recipe'])
        check(plan(r['steps'])==v['fmt'])
        validate_output(v['fmt'],v['result'])
        return dict(id=ident,fmt=v['fmt'],mode=v['mode'],seconds=v['seconds'],spec=spec,
                    digest=sha(v['result']),preview=v['result'].decode() if v['fmt'] in ('txt','json') else ''),v['result']

class Panel:
    def __init__(self,root):
        self.store=Store(root)
        self.lock=threading.RLock()
        self.stop=threading.Event()
        self.closed=False
        self.job=None
    def close(self):
        self.closed=True
        self.stop.set()
    def state(self):
        job=dict(self.job) if self.job else None
        if job and job['state']=='run':job['seconds']=round(time.monotonic()-self.start,1)
        return dict(**self.store.state(),job=job,tools=catalog(),examples=[
            dict(recipe=dict(name=name,steps=steps.split(),timeout=60),body=body) for name,steps,body in EXAMPLES])
    def process(self,r,body,tools,test):
        def progress(i):
            with self.lock:self.job['step']=i
        try:
            data,mode=execute(r,body,tools,self.stop,progress)
            with self.lock:
                if self.closed or self.stop.is_set():raise Alarm('Задание остановлено')
                seconds=round(time.monotonic()-self.start,2)
                if test:
                    self.store.event('ok','Тест завершён без сохранения материала')
                    self.job.update(state='test',size=len(data),fmt=plan(r['steps']),mode=mode,
                                    preview=data.decode() if plan(r['steps']) in ('txt','json') else '')
                else:
                    key=self.store.record(dict(recipe=r,body=body),data,mode,seconds,'Запуск')
                    self.job.update(state='done',result=key)
                self.job.update(seconds=seconds)
        except Exception as e:
            msg=str(e) if type(e) in (ValueError,Alarm) else 'Ошибка процесса или хранилища. Проверьте доступные программы и свободное место.'
            with self.lock:
                self.job.update(state='error',error=msg,seconds=round(time.monotonic()-self.start,2))
                try:self.store.event('alert' if isinstance(e,Alarm) else 'error',msg)
                except (OSError,sqlite3.Error):pass
    def command(self,d):
        with self.lock:
            check(not self.closed,'Сеанс закрыт')
            try:return self.dispatch(d)
            except ValueError as e:
                self.store.event('alert',str(e)[:180] if type(e)==ValueError else 'Отклонены данные сценария')
                raise
    def dispatch(self,d):
        check(type(d) is dict and type(d.get('action')) is str)
        act=d['action']
        fields={'preview':{'body','mode','sample'},'state':set(),'probe':set(),'save':{'recipe','id','rev'},'remove':{'id','rev','approved'},
                'run':{'recipe','body'},'test':{'recipe','body'},'cancel':{'id'},
                'restore':{'id'},'read':{'id'},'download':{'id'}}
        check(act in fields and set(d)-{'action'}==fields[act],'Shield отклонил запрос с недопустимыми параметрами')
        if act=='state':return self.state()
        if act=='preview':
            import writing372
            check(all(type(d[k]) is str for k in ['body','mode','sample']))
            check(d['body'].strip() and len(d['body'])<=60000 and d['body'].count('\n')<2500,'Введите до 60 000 знаков и 2500 строк')
            return writing372.preview(d['body'],d['mode'],d['sample'])
        if act=='probe':
            guarded_test()
            self.store.event('test','Shield обнаружил изменение тестового файла. Рабочие данные не затронуты.')
            return self.state()
        if act in ('read','download','restore'):
            v,b=self.store.get(d['id'])
            if act=='download':return b
            if act=='restore':
                check(not self.job or self.job['state']!='run','Дождитесь завершения задания')
                v['id']=self.store.record(v['spec'],b,v['mode'],0,'Восстановление')
                v['seconds']=0
                r=v['spec']['recipe']
                self.job=dict(id=uid(),state='done',step=len(r['steps']),seconds=0,recipe=r,result=v['id'])
            return v
        if act=='remove':
            check(d['approved'] is True)
            with self.store.db() as db:
                check(db.execute('DELETE FROM flows WHERE id=? AND rev=?',(d['id'],d['rev'])).rowcount==1,'Обновите сценарий')
                self.store.event('ok','Удалён шаблон сценария',db)
            return self.state()
        if act=='cancel':
            check(self.job and self.job['id']==d['id'] and self.job['state']=='run','Задание уже завершено')
            self.stop.set()
            return self.state()
        r=recipe(d['recipe'])
        if act=='save':
            return dict(id=self.store.save(r,d['id'],d['rev']))
        check(not self.job or self.job['state']!='run','Уже выполняется задание')
        body=material(d['body'])
        tools=programs()
        for step in r['steps']:
            tool=STEPS[step][2]
            check(not tool or tool in tools,'Для этого шага установите '+tool)
        self.stop=threading.Event()
        self.start=time.monotonic()
        self.store.event('run',('Тест' if act=='test' else 'Запуск')+' · '+' → '.join(r['steps']))
        self.job=dict(id=uid(),state='run',step=0,seconds=0,recipe=r)
        self.thread=threading.Thread(target=self.process,args=(r,body,tools,act=='test'),daemon=False)
        try:self.thread.start()
        except RuntimeError:
            self.job=None
            raise ValueError('Не удалось запустить задание') from None
        return self.state()
