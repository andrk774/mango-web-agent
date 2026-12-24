"""Local media queue. Jobs only start after explicit consent on this device."""
import json
import re
import secrets
import sqlite3
import sys
import threading
from contextlib import closing
from pathlib import Path
from . import video25,channels24,torrent25

lib=Path(__file__).resolve().parents[1]/'media25lib'
if lib.is_dir():
    sys.path.insert(0,str(lib))

SCHEMA="""CREATE TABLE IF NOT EXISTS jobs25(
 id TEXT PRIMARY KEY,kind TEXT,name TEXT,spec TEXT,state TEXT DEFAULT 'queued',
 note TEXT DEFAULT '',got INTEGER DEFAULT 0,total INTEGER DEFAULT 0,outputs TEXT DEFAULT '[]');"""


class Queue:
    def __init__(self,lab,sync,background):
        self.lab,self.sync=lab,sync
        self.root=lab.root/'Media25'
        self.root.mkdir(exist_ok=True,mode=0o700)
        self.lock=threading.Lock()
        self.wake=threading.Event()
        self.cancel=threading.Event()
        self.active=''
        self.status=None
        self.closing=False
        self.worker=None
        with closing(lab.connect()) as db,db:
            db.executescript(SCHEMA)
            db.execute("UPDATE jobs25 SET state='paused',note='Продолжите вручную' WHERE state IN ('running','queued')")
        if background:
            self.worker=threading.Thread(target=self.loop,name='MangoMedia',daemon=True)
            self.worker.start()

    def close(self):
        self.closing=True
        self.cancel.set()
        self.wake.set()
        if self.worker: self.worker.join(2)

    def enqueue(self,db,spec):
        if db.execute('SELECT count(*) FROM jobs25').fetchone()[0]>=200:
            raise ValueError('До 200 заданий. Уберите завершённые из очереди.')
        uid=secrets.token_hex(16)
        db.execute('INSERT INTO jobs25(id,kind,name,spec) VALUES(?,?,?,?)',
                   (uid,spec['kind'],spec['name'],json.dumps(spec,ensure_ascii=False)))
        self.wake.set()
        return uid

    def auto(self,db,sid,event,name):
        if db.execute("SELECT 1 FROM prefs24 WHERE k=? AND v='1'",('auto25-'+str(sid),)).fetchone():
            if db.execute('SELECT count(*) FROM jobs25').fetchone()[0]<200:
                self.enqueue(db,dict(kind='telegram',name=name,event=event,auto=True))

    def telegram(self,db,event,auto=False):
        row=db.execute("""SELECT s.*,h.link,h.body,h.media FROM history24 h JOIN sources24 s ON s.id=h.sid
            WHERE h.id=? AND s.kind='telegram' AND h.media<>''""",(int(event),)).fetchone()
        if not row or not row['peer'] or not row['account']:
            raise ValueError('Выберите запись Telegram с вложением.')
        if auto and (not row['active'] or not db.execute("SELECT 1 FROM prefs24 WHERE k=? AND v='1'",
                ('auto25-'+str(row['id']),)).fetchone()):
            raise ValueError('Автозагрузка отключена.')
        post=row['link'].removeprefix(row['url']+'/')
        if not re.fullmatch('[1-9][0-9]{0,12}',post): raise ValueError('Некорректная запись.')
        return dict(row,post=post)

    def command(self,data):
        op=data['op']
        if op!='mediaList' and data.get('confirm') is not True:
            raise ValueError('Подтвердите действие.')
        if op=='mediaChannels':
            return dict(channels=channels24.subscriptions(self.sync))
        if op=='mediaProbe':
            return dict(files=torrent25.parse_file(data.get('torrent'))[1])
        if op=='mediaAdd':
            kind=data.get('kind')
            if kind=='torrent':
                if data.get('p2p') is not True: raise ValueError('Подтвердите обмен с пирами.')
                if data.get('magnet'):
                    spec=dict(kind=kind,magnet=torrent25.magnet(data['magnet']),name='Magnet')
                else:
                    info,files=torrent25.parse_file(data.get('torrent'))
                    selected=torrent25.selection(files,data.get('files'))
                    spec=dict(kind=kind,torrent=data['torrent'],name=info.name()[:150],files=[f['id'] for f in selected])
            elif kind=='video':
                spec=video25.identify(data.get('url'),data.get('fmt','video'))
            elif kind=='telegram':
                with closing(self.lab.connect()) as db:
                    src=self.telegram(db,data['event'])
                    spec=dict(kind=kind,name=src['media'],event=int(data['event']))
            else: raise ValueError('Выберите тип загрузки.')
        with self.lock,closing(self.lab.connect()) as db,db:
            if op=='mediaList':
                rows=[dict(x) for x in db.execute("""SELECT id,kind,name,state,note,got,total,outputs
                    FROM jobs25 ORDER BY rowid DESC""")]
                for r in rows:
                    if r['id']==self.active and self.status:
                        r['got'],r['total'],r['note']=self.status
                    paths=json.loads(r.pop('outputs'))
                    r['files']=[dict(name=p,token=r['id']+'-'+str(i),mime=video25.MIME.get(Path(p).suffix.lower(),''))
                                for i,p in enumerate(paths) if r['kind']!='torrent' or Path(p).suffix.lower() in video25.MIME][:100]
                return dict(folder=str(self.root),jobs=rows,features=video25.features())
            if op=='mediaAdd':
                return dict(id=self.enqueue(db,spec))
            if op=='mediaAuto':
                sid=int(data['id'])
                if not db.execute("SELECT 1 FROM sources24 WHERE id=? AND kind='telegram'",(sid,)).fetchone():
                    raise ValueError('Выберите подписку Telegram.')
                db.execute('INSERT OR REPLACE INTO prefs24 VALUES(?,?)',
                    ('auto25-'+str(sid),'1' if data.get('enabled') is True else '0'))
                return dict(ok=True)
            uid=data.get('id')
            job=db.execute('SELECT state,kind FROM jobs25 WHERE id=?',(uid,)).fetchone()
            if not job: raise ValueError('Нет задания.')
            if op=='mediaPause' and job['state'] in ('queued','running'):
                if self.active==uid:
                    self.cancel.set()
                else: db.execute("UPDATE jobs25 SET state='paused' WHERE id=?",(uid,))
            elif op=='mediaResume' and job['state'] in ('paused','error'):
                if job['kind']=='torrent' and data.get('p2p') is not True:
                    raise ValueError('Подтвердите обмен с пирами.')
                db.execute("UPDATE jobs25 SET state='queued',note='' WHERE id=?",(uid,))
                self.wake.set()
            elif op=='mediaForget' and job['state'] not in ('running','queued'):
                db.execute('DELETE FROM jobs25 WHERE id=?',(uid,))
            else: raise ValueError('Состояние задания изменилось. Обновите список.')
            return dict(ok=True)

    def resolve(self,token):
        if not re.fullmatch('[0-9a-f]{32}-[0-9]{1,4}',token): return
        uid,index=token.split('-')
        with closing(self.lab.connect()) as db:
            row=db.execute("SELECT outputs,kind FROM jobs25 WHERE state='done' AND id=?",(uid,)).fetchone()
        if not row: return
        files=json.loads(row['outputs'])
        if int(index)>=len(files): return
        root=self.root/uid
        path=root/files[int(index)]
        mime=video25.MIME.get(path.suffix.lower())
        if not mime and row['kind']=='torrent': return
        if not path.is_file() or path.resolve()!=path.absolute() or not path.is_relative_to(root): return
        return path,mime or 'application/octet-stream'

    def loop(self):
        while not self.closing:
            try:
                if self.step(): continue
            except (OSError,sqlite3.Error):
                if self.closing: return
            self.wake.wait(2)
            self.wake.clear()

    def step(self):
        with self.lock,closing(self.lab.connect()) as db,db:
            if self.closing or self.active: return False
            row=db.execute("SELECT id,spec FROM jobs25 WHERE state='queued' ORDER BY rowid LIMIT 1").fetchone()
            if not row: return False
            uid=row['id']
            db.execute("UPDATE jobs25 SET state='running' WHERE id=?",(uid,))
            self.active=uid
            self.status=(0,0,'Подключение…')
            self.cancel.clear()
        folder=self.root/uid
        def progress(got,total,note):
            self.status=(got,total,note)
        paths=[]
        state,note='done','Готово'
        try:
            spec=json.loads(row['spec'])
            folder.mkdir(mode=0o700,exist_ok=True)
            if folder.resolve()!=folder.absolute() or any(x.is_symlink() for x in folder.iterdir()):
                raise ValueError('Проверьте путь к папке.')
            if spec['kind']=='telegram':
                with closing(self.lab.connect()) as db:
                    src=self.telegram(db,spec['event'],spec.get('auto'))
                files=channels24.attachment(self.sync,src,folder,progress,self.cancel)
            else:
                task=dict(youtube=video25.youtube,direct=video25.direct,torrent=torrent25.transfer)[spec['kind']]
                files=task(spec,folder,progress,self.cancel)
            if not files: raise ValueError('Нет полученных файлов.')
            paths=[str(p.relative_to(folder)) for p in files]
            size=sum(p.stat().st_size for p in files)
            self.status=(size,size,'')
        except Exception as exc:
            state='error'
            note=str(exc)[:220] if type(exc) is ValueError else 'Загрузка не удалась. Проверьте сеть, доступ и место на диске.'
            if '403' in str(exc): note='Доступ запрещён (403). Проверьте доступ из своей сети и права на материал.'
            if self.cancel.is_set(): state,note='paused','Остановлено'
        finally:
            with self.lock,closing(self.lab.connect()) as db,db:
                got,total,_=self.status
                self.active=''
                self.status=None
                db.execute("""UPDATE jobs25 SET state=?,note=?,got=?,total=?,outputs=?,
                    spec=CASE WHEN ?='done' THEN '{}' ELSE spec END WHERE id=?""",
                    (state,note,got,total,json.dumps(paths),state,uid))
        return True

