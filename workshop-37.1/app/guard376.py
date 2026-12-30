"""Private, bounded protection records. No file paths are accepted from a client."""
import base64
import io
import json
import sqlite3
import time
import zipfile
from contextlib import closing

from project import check, dump, guarded, sha, uid

MIB = 1024**2
LIMIT = 12*MIB
QUOTA = 128*MIB


def project_view(project, archive=None):
    """Match Project.file access restrictions, including hidden and secret files."""
    manifest = {}
    total = 0
    for name in project.files():
        data = project.file(name).read_bytes()
        total += len(data)
        check(total <= 24*MIB, 'Для копии проекта доступно до 24 МиБ.')
        manifest[name] = sha(data)
        if archive is not None:
            archive.writestr('files/'+name, data)
    return manifest


def compare(old, new):
    changed = sorted(k for k in old.keys() & new.keys() if old[k] != new[k])
    return dict(added=sorted(new.keys()-old.keys()), removed=sorted(old.keys()-new.keys()),
                changed=changed, same=len(old.keys() & new.keys())-len(changed))


def _run(db, project, req):
    op = req['action']
    if op in ('access380', 'authorize380', 'health380'):
        import security380
        if op == 'health380':
            return dict(policy=security380.policy(db), ok=db.execute('PRAGMA quick_check(1)').fetchone()[0]=='ok')
        return security380.access(db, req)
    if op == 'list':
        items = [dict(r) for r in db.execute('SELECT id, kind, name, size, hash, at FROM items ORDER BY at DESC')]
        history = [json.loads(r[0]) for r in db.execute('SELECT info FROM events ORDER BY n DESC LIMIT 100')]
        row = db.execute('SELECT value FROM settings WHERE id=1').fetchone()
        result = dict(items=items, history=history, rules=row[0] if row else '')
        backup = db.execute('SELECT value FROM settings WHERE id=2').fetchone()
        if backup:
            result['previous'] = backup[0]
        return result
    if op == 'event':
        data = req['entry']
        check(isinstance(data, dict) and set(data)=={'level','title','at'} and
              data['level'] in ('high','warn','unknown','info') and type(data['at']) is int and
              isinstance(data['title'],str) and len(data['title'])<=200)
        db.execute('INSERT INTO events(info) VALUES (?)',(dump(data),))
        db.execute('DELETE FROM events WHERE n <= (SELECT max(n)-100 FROM events)')
        return {}
    if op == 'rules':
        value = req['value']
        check(type(value) is str and len(value.encode()) <= 2*MIB)
        row = db.execute('SELECT value FROM settings WHERE id=1').fetchone()
        current = row[0] if row else ''
        if 'expected' in req:
            check(sha(current.encode()) == req['expected'], 'Правила уже изменились. Откройте раздел заново.')
        if value != current:
            db.execute('INSERT OR REPLACE INTO settings VALUES (2,?)', (current,))
            db.execute('INSERT OR REPLACE INTO settings VALUES (1,?)', (value,))
        return {}
    if op in ('put','project'):
        if op == 'project':
            kind, name = 'project','Проект · '+project.root.name
            stream = io.BytesIO()
            with zipfile.ZipFile(stream,'w',zipfile.ZIP_DEFLATED) as archive:
                meta = project_view(project, archive)
                check(meta, 'В проекте пока нет доступных файлов.')
                archive.writestr('index.json',dump(meta))
            data = stream.getvalue()
        else:
            kind, name = req['kind'], req['name']
            check(kind in ('backup','quarantine') and type(name) is str and 0<len(name)<=512)
            meta = req.get('meta',[])
            check(type(meta) is list and len(meta)<=128 and len(dump(meta))<=256*1024)
            check(isinstance(req['data'],str) and len(req['data'])<=16*MIB)
            data = base64.b64decode(req['data'],validate=True)
            check(len(data)<=LIMIT and sha(data)==req['hash'],'Контрольная сумма файла не совпала.')
        digest = sha(data)
        if kind=='quarantine':
            old = db.execute('SELECT id FROM items WHERE kind=? AND hash=?',(kind,digest)).fetchone()
            if old:
                return dict(id=old[0], existing=True)
        count, used = db.execute('SELECT count(*),coalesce(sum(size),0) FROM items').fetchone()
        check(count<128 and used+len(data)<=QUOTA,'Хранилище заполнено. Выгрузите копии и удалите ненужные записи.')
        key = uid()
        db.execute('INSERT INTO items VALUES (?,?,?,?,?,?,?,?)',
                   (key,kind,name,len(data),digest,int(time.time()*1000),dump(meta),data))
        return dict(id=key)
    if op in ('get','compare','meta','remove'):
        row = db.execute('SELECT * FROM items WHERE id=?',(req['id'],)).fetchone()
        check(row is not None,'Запись не найдена в этом профиле.')
        if op=='remove':
            check(req.get('approved') is True and req['hash']==row['hash'])
            db.execute('DELETE FROM items WHERE id=?',(row['id'],))
            return {}
        check(sha(row['body'])==row['hash'],'Копия повреждена. Не используйте её для восстановления.')
        if op=='get':
            return row['body']
        if op=='meta':
            return dict(meta=json.loads(row['meta']))
        check(row['kind']=='project')
        with zipfile.ZipFile(io.BytesIO(row['body'])) as archive:
            return compare(json.loads(archive.read('index.json')),project_view(project))
    raise ValueError('Неизвестная команда защиты.')


def command(root, project, req):
    check(type(req) is dict)
    path = guarded(root,'guard376.sqlite3')
    for suffix in ('-wal','-shm','-journal'):
        guarded(root,path.name+suffix)
    with closing(sqlite3.connect(path,timeout=8)) as db, db:
        db.row_factory=sqlite3.Row
        db.execute('BEGIN IMMEDIATE')
        db.execute('CREATE TABLE IF NOT EXISTS items(id TEXT PRIMARY KEY, kind TEXT, name TEXT, size INTEGER, hash TEXT, at INTEGER, meta BLOB, body BLOB)')
        db.execute('CREATE TABLE IF NOT EXISTS events(n INTEGER PRIMARY KEY, info BLOB)')
        db.execute('CREATE TABLE IF NOT EXISTS settings(id INTEGER PRIMARY KEY, value TEXT)')
        return _run(db,project,req)
