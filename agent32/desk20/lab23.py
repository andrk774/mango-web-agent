"""Local-only tools. The HTTP API accepts selected content and opaque IDs, never paths or shell commands."""
from contextlib import closing
from datetime import date
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import sqlite3
import subprocess
import sys
import threading
import urllib.parse

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE/'ijson23.zip'))
from . import reader23, voice23, watch23, hub24

MAX_EXPORT = 256*1024**2
MAX_JSON = 2*1024**2


def local_dir():
    if os.getenv('MANGO_LAB_HOME'):
        return Path(os.environ['MANGO_LAB_HOME']).resolve()
    base = Path(os.environ['LOCALAPPDATA']) if os.name == 'nt' else Path.home()/'.local/share'
    return base/'Mango'/'Tools23'


def query_terms(text):
    # Build a literal prefix query. Do not pass user FTS operators to SQLite.
    words = re.findall(r'\w+', text.lower())[:12]
    return ' AND '.join('"' + word + '"*' for word in words)


def qmd_program():
    supplied = os.getenv('MANGO_QMD_JS')
    private=(Path(os.environ["LOCALAPPDATA"]) if os.name=="nt" else Path.home()/".local/share")/"Mango/QMD-2.9.0/node_modules/@tobilu/qmd/dist/cli/qmd.js"
    if supplied:
        file = Path(supplied)
    elif private.is_file():
        file = private
    else:
        binary = shutil.which('qmd')
        if not binary:
            return None
        file = Path(binary).resolve()
        if os.name == 'nt':
            file = file.parent / 'node_modules/@tobilu/qmd/dist/cli/qmd.js'
    node = shutil.which('node')
    if node and file.is_file() and file.is_absolute() and file.name in ('qmd','qmd.js'):
        return [node,str(file)]
    return None


class Lab:
    def __init__(self, home=None, background=True, sync=None):
        self.root = Path(home) if home else local_dir()
        self.root.mkdir(exist_ok=True, parents=True, mode=0o700)
        self.dbpath = self.root/'memory.sqlite'
        self.lock = threading.Lock()
        self.vault = self.root/'Markdown'
        self.vault.mkdir(exist_ok=True,mode=0o700)
        self.qmd_lock = threading.Lock()
        with closing(self.connect()) as db:
            db.executescript("""
            CREATE TABLE IF NOT EXISTS records(
              id INTEGER PRIMARY KEY, source TEXT, chat TEXT, mid TEXT, stamp TEXT, author TEXT,
              body TEXT, media TEXT, UNIQUE(source,mid));
            CREATE INDEX IF NOT EXISTS records_stamp ON records(stamp DESC);
            CREATE VIRTUAL TABLE IF NOT EXISTS idx23 USING fts5(chat,author,body,media,content=records,content_rowid=id);
            CREATE TRIGGER IF NOT EXISTS record_new AFTER INSERT ON records BEGIN
              INSERT INTO idx23(rowid,chat,author,body,media) VALUES(new.id,new.chat,new.author,new.body,new.media);
            END;
            CREATE TRIGGER IF NOT EXISTS record_drop AFTER DELETE ON records BEGIN
              INSERT INTO idx23(idx23,rowid,chat,author,body,media) VALUES('delete',old.id,old.chat,old.author,old.body,old.media);
            END;
            CREATE TRIGGER IF NOT EXISTS record_refresh AFTER UPDATE ON records BEGIN
              INSERT INTO idx23(idx23,rowid,chat,author,body,media) VALUES('delete',old.id,old.chat,old.author,old.body,old.media);
              INSERT INTO idx23(rowid,chat,author,body,media) VALUES(new.id,new.chat,new.author,new.body,new.media);
            END;
            """)
        self.monitor = watch23.Monitor(self.root,background)
        self.hub = hub24.Hub(self,background,sync)

    def connect(self):
        db=sqlite3.connect(self.dbpath,timeout=8)
        db.row_factory=sqlite3.Row
        db.execute('PRAGMA secure_delete=ON')
        return db

    def close(self):
        self.hub.close()
        self.monitor.close()

    def scan(self, file, selected=''):
        if selected and not re.fullmatch('[a-f0-9]{64}',selected):
            raise ValueError("Выберите чат.")
        if not self.lock.acquire(False):
            raise ValueError("Уже выполняется импорт.")
        try:
            with closing(self.connect()) as db, db:
                chats={}
                current=None
                added=updated=0
                for event, item in reader23.stream_events(file):
                    if event=='start':
                        name=str(item.get('name') or 'Без названия')[:220]
                        kind=str(item.get('type') or '')[:64]
                        key=hashlib.sha256(reader23.chat_key(item).encode()).hexdigest()
                        if key in chats or len(chats)>=10000:
                            raise ValueError("Чаты не различаются по ID или их слишком много. Экспортируйте один канал.")
                        current=chats[key]=dict(key=key,name=name,kind=kind,count=0)
                    elif event=='end':
                        current=None
                    elif event=='message' and current and isinstance(item,dict):
                        mid=str(item.get('id',''))
                        if not re.fullmatch('[0-9]{1,25}',mid):
                            continue
                        current['count']+=1
                        if selected!=current['key']:
                            continue
                        body=reader23.extract_text(item.get('text'))[0][:100000]
                        author=str(item.get('from') or item.get('actor') or '')[:200]
                        media=str(item.get('file_name') or item.get('file') or item.get('photo') or '')[:512]
                        stamp=str(item.get('date') or '')[:30]
                        values=current['name'],stamp,author,body,media
                        old=db.execute('SELECT chat,stamp,author,body,media FROM records WHERE source=? AND mid=?',(selected,mid)).fetchone()
                        if old:
                            if not media:
                                values=values[:4]+(old['media'],)
                            if values==tuple(old):
                                continue
                            db.execute('UPDATE records SET chat=?,stamp=?,author=?,body=?,media=? WHERE source=? AND mid=?',(*values,selected,mid))
                            updated+=1
                        else:
                            db.execute('INSERT INTO records(chat,stamp,author,body,media,source,mid) VALUES(?,?,?,?,?,?,?)',(*values,selected,mid))
                            added+=1
                if not chats or selected and selected not in chats:
                    raise ValueError("Нужен result.json из Telegram Desktop с выбранным чатом.")
                if selected:
                    return dict(added=added,updated=updated,count=chats[selected]['count'])
                return dict(chats=sorted(chats.values(),key=lambda x:('channel' not in x['kind'],x['name'])))
        except (reader23.ijson.JSONError,UnicodeError,RecursionError,OverflowError,TypeError,AttributeError) as err:
            raise ValueError("Не удалось прочитать JSON. Незавершённый импорт отменён.") from err
        finally:
            self.lock.release()

    def search(self, data):
        text=str(data.get('text','')).strip()[:250]
        term=query_terms(text)
        if text and not term:
            raise ValueError("Введите слово или число.")
        args=[]
        filters=[]
        if term:
            filters.append('idx23 MATCH ?')
            args.append(term)
        if data.get('source'):
            filters.append('source=?')
            args.append(str(data['source']))
        for name,expr in [('since','>='),('until','<=')]:
            if data.get(name):
                filters.append('substr(stamp,1,10) '+expr+' ?')
                args.append(date.fromisoformat(str(data[name])).isoformat())
        where=' WHERE '+' AND '.join(filters) if filters else ''
        base=' FROM records r'+(' JOIN idx23 ON idx23.rowid=r.id' if term else '')+where
        fields='r.id,r.chat,r.mid,r.stamp,r.author,r.media,'
        fields+=("snippet(idx23,2,'','','…',48)" if term else 'substr(r.body,1,600)')+' AS excerpt'
        page=max(0,min(1000000,int(data.get('page',0))))
        with closing(self.connect()) as db:
            total=db.execute('SELECT count(*)'+base,args).fetchone()[0]
            rows=db.execute('SELECT '+fields+base+' ORDER BY '+('rank,' if term else '')+
                            'stamp DESC,r.id DESC LIMIT 25 OFFSET ?',(*args,page*25))
            items=[dict(r,excerpt=(r['excerpt'] or '')[:1500]) for r in rows]
            sources=db.execute('SELECT source,chat,count(*) AS count FROM records GROUP BY source ORDER BY chat')
            return dict(items=items,total=total,sources=[dict(r) for r in sources])

    def remember(self,data):
        title=str(data.get('title','')).strip()[:160].replace('\n',' ').replace('\r',' ')
        body=str(data.get('body','')).strip()
        if not title or not body or len(body)>100000 or '\x00' in title+body:
            raise ValueError("Проверьте название и текст. Предел заметки — 100 000 символов.")
        md='# '+title+'\n\n'+body+'\n'
        digest=hashlib.sha256(md.encode()).hexdigest()
        file=self.vault/(digest+'.md')
        try:
            with file.open('x',encoding='utf8') as stream:
                stream.write(md)
        except FileExistsError:
            if file.is_symlink() or file.read_text(encoding='utf8')!=md:
                raise ValueError("Существующая заметка была изменена. Выберите другое название.")
        with closing(self.connect()) as db,db:
            db.execute("INSERT OR IGNORE INTO records(source,chat,mid,stamp,author,body,media) VALUES('artex',?,?,?,?,?,?)",
                       ('Память Artex',digest,date.today().isoformat(),title,body,''))
        return dict(saved=True)

    def qmd(self, data):
        command=qmd_program()
        if not command:
            raise ValueError("Установите QMD и Node.js или используйте встроенный поиск.")
        text=str(data.get('text','')).strip()
        if not text or len(text)>250 or text.startswith('-') or '\x00' in text:
            raise ValueError("Введите поисковый запрос.")
        if not self.qmd_lock.acquire(False):
            raise ValueError("QMD уже выполняет поиск.")
        try:
            env=dict(os.environ,XDG_CACHE_HOME=str(self.root/'qcache'),QMD_CONFIG_DIR=str(self.root/'qconfig'),
                     XDG_CONFIG_HOME=str(self.root/'qconfig'),NO_COLOR='1')
            env.pop('INDEX_PATH',None)
            def run(*args):
                return subprocess.run([*command,*args],cwd=self.root,env=env,timeout=75,
                                      capture_output=True,check=True,encoding='utf8',errors='replace',
                                      creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0)).stdout
            if not (self.root/'qconfig/index.yml').is_file():
                run('collection','add',str(self.vault),'--name','mango')
            else:
                run('update')
            semantic=data.get('semantic') is True
            if semantic and os.getenv('MANGO_QMD_VECTORS')!='1':
                raise ValueError("Сначала включите локальные векторы QMD в настройках сервера.")
            if semantic:
                run('embed')
            raw=run('vsearch' if semantic else 'search',text,'-c','mango','--json','-n','12')
            if not raw.strip() or 'No results found' in raw[:25]:
                return {'items':[]}
            return dict(items=[dict(author=str(r.get('title',''))[:180],excerpt=str(r.get('snippet',''))[:1500],
                                    chat='QMD',stamp='',media='',mid='') for r in json.loads(raw)[:12]])
        except (OSError,subprocess.SubprocessError,json.JSONDecodeError) as err:
            raise ValueError("Проверьте установку QMD и совместимость с Node.js.") from err
        finally:
            self.qmd_lock.release()

    def command(self,data):
        if not isinstance(data,dict):
            raise ValueError("Ожидается объект.")
        op=data.get('op')
        if isinstance(op,str) and op.startswith(('hub','dl','media')):
            return self.hub.command(data)
        if op=='status':
            return dict(voice=voice23.installed(),qmd=bool(qmd_program()),semantic=os.getenv('MANGO_QMD_VECTORS')=='1',
                        external=self.monitor.external(),folder=str(self.vault))
        if op=='search':
            return self.search(data)
        if op=='qmd':
            return self.qmd(data)
        if op=='remember' and data.get('confirm') is True:
            return self.remember(data)
        if op=='forget' and data.get('confirm') is True:
            source=str(data.get('source',''))
            if not re.fullmatch('[0-9a-f]{64}',source):
                raise ValueError("Выберите конкретный импорт Telegram.")
            with closing(self.connect()) as db,db:
                return dict(removed=db.execute("DELETE FROM records WHERE source=?",(source,)).rowcount)
        if op in ('watchlist','watch','pause','check','remove','external'):
            return self.monitor.command(data)
        raise ValueError("Действие не разрешено.")


def limit(op):
    return {'preview':MAX_EXPORT,'import':MAX_EXPORT,'voice':32000*60,'command':MAX_JSON}.get(op,0)


def respond(lab,op,file,choice=''):
    try:
        if op=='command':
            return 200,lab.command(json.load(file))
        if op=='voice':
            return 200,voice23.recognize(file.read())
        if op=='preview' or op=='import' and choice:
            return 200,lab.scan(file,choice if op=='import' else '')
        return 400,dict(detail='Неверное действие.')
    except (json.JSONDecodeError,UnicodeError,RecursionError,TypeError,OverflowError):
        return 400,dict(detail='Ошибка формата данных.')
    except ValueError as err:
        return 400,dict(detail=str(err)[:230])
    except Exception:
        return 503,dict(detail='Инструмент недоступен. Проверьте место, зависимости и формат данных.')

