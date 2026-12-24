"""Private-channel archive. Only newly added file versions propagate, never removals."""
import asyncio
from contextlib import contextmanager, suppress
import hashlib
import io
import json
import os
import re
import shutil
import sqlite3
import threading
import time
from urllib.parse import unquote
from . import telegram_link as link
from .browser import allowed

LIMIT=100*1024**2
PREFIX='#MangoArchive1\n'
DIGEST=re.compile('[a-f0-9]{64}')
RESERVE=256*1024**2


def valid(path):
    return (isinstance(path,str) and len(path.encode('utf8'))<=760 and
            not re.search(r'[\\:\x00-\x1f]',path) and
            not any(s in ('','.','..','__proto__','constructor','prototype') for s in path.split('/')))


def data_key(path,digest):
    return hashlib.sha256((digest+path).encode('utf8')).hexdigest()


class Store:
    def __init__(self,home,cfg):
        self.home=home
        self.path=home/(cfg['link']+'.sqlite')
        with self.db() as db:
            db.executescript("""
              CREATE TABLE IF NOT EXISTS docs(
                id TEXT PRIMARY KEY,path TEXT,digest TEXT,length INTEGER,mid INTEGER,body BLOB);
              CREATE INDEX IF NOT EXISTS docs_mid ON docs(mid);
              CREATE TABLE IF NOT EXISTS stream(
                id INTEGER PRIMARY KEY, enabled INTEGER DEFAULT 0, cursor INTEGER DEFAULT 0,
                skipped INTEGER DEFAULT 0, synced INTEGER DEFAULT 0);
              INSERT OR IGNORE INTO stream(id) VALUES(1);
            """)
        if os.name!='nt':
            self.path.chmod(0o600)

    @contextmanager
    def db(self):
        db=sqlite3.connect(self.path,timeout=12)
        db.row_factory=sqlite3.Row
        try:
            with db:
                yield db
        finally:
            db.close()

    def status(self):
        with self.db() as db:
            body=dict(db.execute('SELECT enabled,synced,skipped FROM stream').fetchone())
            body['pending']=db.execute('SELECT count(*) FROM docs WHERE mid IS NULL').fetchone()[0]
            return body

    def enable(self,value):
        with self.db() as db:
            db.execute('UPDATE stream SET enabled=?',(int(value),))

    def mark(self):
        with self.db() as db:
            db.execute('UPDATE stream SET synced=?',(int(time.time()),))

    def cursor(self):
        with self.db() as db:
            return db.execute('SELECT cursor FROM stream').fetchone()[0]

    def advance(self,mid,skipped=False):
        with self.db() as db:
            db.execute('UPDATE stream SET cursor=max(cursor,?), skipped=skipped+?',(mid,int(skipped)))

    def inventory(self):
        with self.db() as db:
            return [dict(r) for r in db.execute('SELECT id,path,digest,length FROM docs ORDER BY rowid')]

    def read(self,key):
        with self.db() as db:
            r=db.execute('SELECT body,digest FROM docs WHERE id=?',(key,)).fetchone()
            if not r or hashlib.sha256(r['body']).hexdigest()!=r['digest']:
                raise ValueError('Не удалось проверить локальную копию.')
            return r['body']

    def add(self,path,body,digest,mid=None):
        if (not valid(path) or not 0<len(body)<=LIMIT or not DIGEST.fullmatch(digest)
                or hashlib.sha256(body).hexdigest()!=digest):
            raise ValueError('Проверьте путь, содержимое и размер файла (от 1 байта до 100 МиБ).')
        if shutil.disk_usage(self.home).free < RESERVE+2*len(body):
            raise OSError('disk')
        key=data_key(path,digest)
        with self.db() as db:
            db.execute('INSERT OR IGNORE INTO docs VALUES(?,?,?,?,?,?)',(key,path,digest,len(body),mid,body))
            if mid is not None:
                db.execute('UPDATE docs SET mid=? WHERE id=?',(mid,key))
        return key

    def seen(self,mid):
        with self.db() as db:
            return db.execute('SELECT 1 FROM docs WHERE mid=?',(mid,)).fetchone() is not None

    def pending(self):
        with self.db() as db:
            return db.execute('SELECT id,path,digest FROM docs WHERE mid IS NULL ORDER BY rowid LIMIT 1').fetchone()

    def sent(self,key,mid):
        with self.db() as db:
            db.execute('UPDATE docs SET mid=? WHERE id=?',(mid,key))


def caption(row):
    return PREFIX+json.dumps([row['path'],row['digest']],ensure_ascii=False,separators=(',',':'))


def metadata(message):
    text=message.raw_text or ''
    if text.startswith(PREFIX):
        try:
            name,h=json.loads(text[len(PREFIX):])
            if valid(name) and isinstance(h,str) and DIGEST.fullmatch(h):
                return name,h
        except (ValueError,TypeError,RecursionError):
            pass
    name=message.file.name or ('Telegram-'+str(message.id)+(message.file.ext or '.bin'))
    if not valid(name) or '/' in name:
        name='Telegram-'+str(message.id)+'.bin'
    return name,None


class BoundedFile(io.BytesIO):
    def write(self,chunk):
        if self.tell()+len(chunk)>LIMIT:
            raise OverflowError()
        return super().write(chunk)


async def exchange(db,conn,peer,running,check=link.private_channel):
    """Read in order, checkpoint only committed messages, then drain a small upload batch."""
    await check(conn,peer)
    count=0
    async for post in conn.iter_messages(peer,limit=40,min_id=db.cursor(),reverse=True):
        if not running():
            return False
        count+=1
        if not (getattr(post,'document',None) or getattr(post,'photo',None)) or db.seen(post.id):
            db.advance(post.id)
            continue
        length=post.file.size
        if not length or length>LIMIT:
            db.advance(post.id,True)
            continue
        if shutil.disk_usage(db.home).free<RESERVE+2*length:
            raise OSError('disk')
        path,digest=metadata(post)
        with BoundedFile() as buffer:
            try:
                await conn.download_media(post,file=buffer)
            except OverflowError:
                db.advance(post.id,True)
                continue
            body=buffer.getvalue()
        if len(body)!=length:
            raise OSError('incomplete')
        actual=hashlib.sha256(body).hexdigest()
        if digest and actual!=digest:
            db.advance(post.id,True)
            continue
        db.add(path,body,actual,post.id)
        db.advance(post.id)
    if count>=40:
        return True
    for _ in range(4):
        row=db.pending()
        if not row or not running():
            break
        await check(conn,peer)
        if not running():
            break
        stream=io.BytesIO(db.read(row['id']))
        stream.name=row['path'].split('/')[-1]
        sent=await conn.send_file(peer,stream,force_document=True,silent=True,
                                  caption=caption(row),parse_mode=None)
        if not sent or not getattr(sent,'id',None):
            raise OSError('unconfirmed')
        db.sent(row['id'],sent.id)
    db.mark()
    return db.pending() is not None


class Sync:
    def __init__(self,home=None,background=True):
        self.home=home or link.location()
        self.lock=threading.RLock()
        self.stop=threading.Event()
        self.wake=threading.Event()
        self.worker=None
        self.error=''
        self.cfg=None
        self.db=None
        self.background=background
        self._load()

    def _load(self):
        with self.lock:
            if self.cfg:
                return
            try:
                cfg=link.config(self.home)
                if cfg and not cfg.get('reader_only'):
                    self.db=Store(self.home,cfg)
                    self.cfg=cfg
                    self.error=''
                    self._start()
            except (OSError,sqlite3.Error,ValueError,TypeError,KeyError):
                self.cfg=None
                self.error='Не удалось прочитать настройки архива. Проверьте локальное подключение и свободное место.'

    def _start(self):
        if not self.background or not self.db.status()['enabled'] or self.stop.is_set():
            return
        if not self.worker or not self.worker.is_alive():
            self.worker=threading.Thread(target=self._run,name='mango-archive',daemon=True)
            self.worker.start()

    def _run(self):
        while not self.stop.is_set() and self.db.status()['enabled']:
            try:
                with link.exclusive(self.home):
                    if self.cfg!=link.config(self.home):
                        raise link.UnsafeChannel('Настройки изменились. Перезапустите Mango.')
                    asyncio.run(self._loop())
            except link.UnsafeChannel as exc:
                self.error=str(exc)
                self.db.enable(False)
                return
            except Exception as exc:
                wait=max(30,int(getattr(exc,'seconds',0) or 0))
                if isinstance(exc,sqlite3.Error) or (isinstance(exc,OSError) and str(exc)=='disk'):
                    self.error='Проверьте свободное место для файлов Mango.'
                elif type(exc).__name__ in ('AuthKeyUnregisteredError','SessionRevokedError','ChannelPrivateError','ChannelInvalidError'):
                    self.error='Нет доступа к каналу. Проверьте подключение через Connect-Telegram.cmd.'
                    self.db.enable(False)
                    return
                else:
                    self.error=f'Ошибка обмена. Повтор через {wait} с. Проверьте сеть и Telegram.'
                self.stop.wait(wait)

    async def _loop(self):
        conn=link.client(self.home,self.cfg)
        running=lambda:not self.stop.is_set() and bool(self.db.status()['enabled'])
        try:
            await conn.connect()
            me=await conn.get_me()
            if not me or me.id!=self.cfg['owner']:
                raise link.UnsafeChannel('Войдите заново через Connect-Telegram.cmd.')
            peer=await conn.get_input_entity(link.modules().types.PeerChannel(self.cfg['channel']))
            self.reader24=(asyncio.get_running_loop(),conn)
            while running():
                self.wake.clear()
                more=await exchange(self.db,conn,peer,running)
                self.error=''
                for _ in range(4 if more else 80):
                    if self.wake.is_set() or self.stop.is_set():
                        break
                    await asyncio.sleep(.25)
        finally:
            self.reader24=None
            await conn.disconnect()

    def close(self):
        self.stop.set()
        self.wake.set()
        if self.worker:
            self.worker.join(timeout=3)

    def request(self,op,headers,body):
        self._load()
        if op=='status':
            if not self.cfg:
                return {'configured':False,'error':self.error}
            return dict(configured=True,channel=str(self.cfg['channel']),link=self.cfg['link'],
                        error=self.error,**self.db.status())
        if not self.cfg or headers.get('x-mango-link')!=self.cfg['link']:
            raise ValueError('Сначала подключите канал.')
        if op in ('enable','pause'):
            with self.lock:
                self.db.enable(op=='enable')
                self.wake.set()
                if op=='enable':
                    self.error=''
                    self._start()
            return {'ok':True}
        if not self.db.status()['enabled']:
            raise ValueError('Обмен приостановлен.')
        if op=='list':
            return {'files':self.db.inventory()}
        if op=='get':
            return self.db.read(headers.get('x-mango-file',''))
        if op=='put':
            path=unquote(headers.get('x-mango-path',''),errors='strict')
            key=self.db.add(path,body,headers.get('x-mango-file',''))
            self.wake.set()
            return {'id':key}
        if op=='refresh':
            self.wake.set()
            return {'ok':True}
        raise ValueError('Неизвестная операция.')


def permit(headers,host):
    return (headers.get('content-type')=='application/octet-stream' and
            allowed({**headers,'content-type':'application/json'},host))


def respond(service,headers,body):
    try:
        value=service.request(headers.get('x-mango-op',''),headers,body)
        if isinstance(value,bytes):
            return 200,value,'application/octet-stream'
        return 200,json.dumps(value).encode(),'application/json'
    except (ValueError,KeyError,TypeError):
        return 400,b'{"error":"request"}','application/json'
    except (OSError,sqlite3.Error):
        return 503,b'{"error":"storage"}','application/json'

