"""Local HTTPS queue. Resume only validated ranges of the same strong ETag."""
from contextlib import closing
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import sqlite3
import threading
from urllib.parse import unquote,urlsplit
from . import feeds24 as feeds

BLOCK=1024**2
LIMIT=2*1024**3
RESERVE=128*BLOCK


def request(url,start,end,tag=''):
    u,conn=feeds.connection(url)
    headers={'User-Agent':'MangoDownload/24','Range':f'bytes={start}-{end}','Accept-Encoding':'identity'}
    if tag:
        headers['If-Match']=tag
    try:
        conn.request('GET',u.path+('?' + u.query if u.query else ''),headers=headers)
        r=conn.getresponse()
        if r.status not in (200,206) or r.getheader('Content-Encoding','identity')!='identity':
            raise ValueError('Файл изменился. Проверьте источник.' if r.status==412 else
                             f'HTTP {r.status}. Нужна прямая HTTPS-ссылка без перенаправлений и сжатия.')
        return conn,r
    except BaseException:
        conn.close()
        raise


def check_range(r,start,end,total,tag):
    if (r.status!=206 or r.getheader('Content-Range')!=f'bytes {start}-{end}/{total}'
        or r.getheader('ETag')!=tag or r.getheader('Content-Length')!=str(end-start+1)):
        raise ValueError('Ответ не совпадает с диапазоном или файл изменился. Добавьте ссылку заново.')


class Queue:
    def __init__(self,root,background):
        self.root=root/'Downloads24'
        self.root.mkdir(mode=0o700,exist_ok=True)
        self.wake=threading.Event()
        self.stop=threading.Event()
        self.lock=threading.Lock()
        self.cancel=threading.Event()
        self.current=None
        self.worker=None
        self.problem=''
        with closing(self.db()) as db,db:
            db.execute("""CREATE TABLE IF NOT EXISTS jobs(id INTEGER PRIMARY KEY AUTOINCREMENT,
              url TEXT,name TEXT,expected TEXT,threads INTEGER,status TEXT DEFAULT 'queued',total INTEGER DEFAULT 0,
              done INTEGER DEFAULT 0,etag TEXT DEFAULT '',blocks TEXT DEFAULT '{}',error TEXT DEFAULT '',digest TEXT DEFAULT '')""")
            db.execute("UPDATE jobs SET status='queued' WHERE status='running'")
        if background:
            self.worker=threading.Thread(target=self.loop,daemon=True,name='MangoDownloads')
            self.worker.start()

    def db(self):
        db=sqlite3.connect(self.root/'queue.sqlite',timeout=6)
        db.row_factory=sqlite3.Row
        return db

    def close(self):
        self.stop.set()
        self.wake.set()
        self.cancel.set()
        if self.worker:
            self.worker.join(1)

    def command(self,data):
        op=data['op']
        with self.lock,closing(self.db()) as db,db:
            if op=='dlList':
                items=[dict(r) for r in db.execute('SELECT id,name,threads,status,total,done,error,digest,etag FROM jobs ORDER BY id DESC')]
                for row in items:
                    row['resume']=bool(row.pop('etag'))
                return dict(items=items,folder=str(self.root),problem=self.problem)
            if data.get('confirm') is not True:
                raise ValueError('Подтвердите загрузку.')
            if op=='dlAdd':
                url=feeds.watch23.target(data.get('url'))
                name=unquote(urlsplit(url).path.split('/')[-1])
                name=re.sub(r'[^a-zA-Zа-яА-ЯёЁ0-9_ .-]','_',name)[:100].strip(' .') or 'Mango'
                if name.split('.')[-1].lower() not in ('zip','7z','gz','tar','mp3','wav','ogg','mp4','mkv','webm','txt','pdf','jpg','jpeg','webp','png','glb','gguf','safetensors'):
                    name+='.download'
                expected=str(data.get('sha','')).strip().lower()
                threads=int(data.get('threads',2))
                if threads not in (1,2,4) or expected and not re.fullmatch('[0-9a-f]{64}',expected):
                    raise ValueError('Выберите 1, 2 или 4 соединения и проверьте SHA-256.')
                if db.execute('SELECT count(*) FROM jobs').fetchone()[0]>=150:
                    raise ValueError('Очистите старые записи очереди.')
                db.execute('INSERT INTO jobs(url,name,expected,threads) VALUES(?,?,?,?)',(url,name,expected,threads))
            else:
                uid=int(data['id'])
                if op=='dlPause':
                    db.execute("UPDATE jobs SET status='paused' WHERE id=? AND status IN ('running','queued')",(uid,))
                    if uid==self.current:
                        self.cancel.set()
                elif op=='dlResume':
                    if uid==self.current:
                        raise ValueError('Дождитесь остановки соединения.')
                    db.execute("UPDATE jobs SET status='queued',error='' WHERE id=? AND status IN ('paused','error')",(uid,))
                elif op=='dlForget' and uid!=self.current:
                    if db.execute('DELETE FROM jobs WHERE id=?',(uid,)).rowcount:
                        (self.root/f'{uid}.partial').unlink(missing_ok=True)
                else:
                    raise ValueError('Сначала приостановите загрузку.')
            db.commit()
        self.wake.set()
        return dict(ok=True)

    def loop(self):
        while not self.stop.is_set():
            try:
                if self.step():
                    continue
            except Exception:
                self.problem='Проверьте свободное место и доступ к папке.'
            self.wake.wait(10)
            self.wake.clear()

    def step(self):
        with closing(self.db()) as db:
            with self.lock,db:
                if self.current is not None or self.stop.is_set():
                    return False
                job=db.execute("SELECT * FROM jobs WHERE status='queued' ORDER BY id LIMIT 1").fetchone()
                if not job:
                    return False
                self.cancel.clear()
                self.current=job['id']
                db.execute("UPDATE jobs SET status='running' WHERE id=?",(self.current,))
            try:
                self.transfer(db,job)
            except Exception as e:
                with db:
                    error=str(e)[:170] if isinstance(e,ValueError) else 'Обрыв связи или ошибка диска. Попробуйте продолжить.'
                    db.execute("UPDATE jobs SET status='error',error=? WHERE id=? AND status='running'",(error,job['id']))
            finally:
                with self.lock:
                    self.current=None
            return True

    def transfer(self,db,job):
        uid=job['id']
        part=self.root/f'{uid}.partial'
        dest=self.root/f"{uid}-{job['name']}"
        if part.is_symlink() or (part.exists() and part.stat().st_nlink!=1) or dest.exists() or dest.is_symlink():
            raise ValueError('Имя файла занято. Проверьте папку загрузок.')
        conn,r=request(job['url'],0,0)
        with closing(conn):
            tag=r.getheader('ETag','')
            if r.status==206:
                match=re.fullmatch(r'bytes 0-0/(\d+)',r.getheader('Content-Range',''))
                if not match:
                    raise ValueError('Некорректный ответ на проверку диапазона.')
                size=int(match[1])
            else:
                size=int(r.getheader('Content-Length','0'))
            if not 0<size<=LIMIT:
                raise ValueError('Нужен файл известного размера до 2 ГиБ.')
            ranged=r.status==206 and bool(re.fullmatch(r'"[\x21\x23-\x7e]{1,250}"',tag))
            if job['etag'] and (not ranged or tag!=job['etag'] or size!=job['total']):
                raise ValueError('Файл изменился. Старая часть сохранена. Добавьте новую загрузку.')
            if not ranged:
                tag=''
            blocks=json.loads(job['blocks']) if part.exists() and tag else {}
            with db:
                db.execute('UPDATE jobs SET total=?,etag=?,done=0 WHERE id=?',(size,tag,uid))
            with part.open('r+b' if part.exists() and blocks else 'wb+') as f:
                done=0
                for pos,key in list(blocks.items()):
                    f.seek(int(pos))
                    buf=f.read(min(BLOCK,size-int(pos)))
                    if hashlib.sha256(buf).hexdigest()!=key:
                        del blocks[pos]
                    else:
                        done+=len(buf)
                if shutil.disk_usage(self.root).free<size-done+RESERVE:
                    raise ValueError('Недостаточно места с учётом резерва 128 МиБ.')
                if ranged:
                    def read(start):
                        if self.cancel.is_set():
                            return b''
                        end=min(start+BLOCK,size)-1
                        client,res=request(job['url'],start,end,tag)
                        with closing(client):
                            check_range(res,start,end,size,tag)
                            data=res.read(end-start+1)
                            if len(data)!=end-start+1:
                                raise OSError()
                            return data
                    width=job['threads']
                    todo=[i for i in range(0,size,BLOCK) if str(i) not in blocks]
                    with ThreadPoolExecutor(max_workers=width) as pool:
                        for i in range(0,len(todo),width):
                            if self.cancel.is_set():
                                return
                            group=todo[i:i+width]
                            for start,data in zip(group,pool.map(read,group)):
                                if self.cancel.is_set() or not data:
                                    return
                                f.seek(start)
                                f.write(data)
                                f.flush()
                                os.fsync(f.fileno())
                                blocks[str(start)]=hashlib.sha256(data).hexdigest()
                                done+=len(data)
                                with db:
                                    db.execute('UPDATE jobs SET blocks=?,done=? WHERE id=?',(json.dumps(blocks),done,uid))
                else:
                    # Without a strong validator a new request always starts from byte zero.
                    if r.status==206:
                        conn.close()
                        conn,r=request(job['url'],0,size-1)
                    with closing(conn):
                        if r.getheader('Content-Length')!=str(size) or r.status==206 and r.getheader('Content-Range')!=f'bytes 0-{size-1}/{size}':
                            raise ValueError('Сервер не отдаёт файл целиком.')
                        while done<size:
                            if self.cancel.is_set():
                                return
                            data=r.read(min(BLOCK,size-done))
                            if not data:
                                raise OSError()
                            f.write(data)
                            done+=len(data)
                            with db:
                                db.execute('UPDATE jobs SET done=? WHERE id=?',(done,uid))
                f.flush()
                os.fsync(f.fileno())
        if part.stat().st_size!=size or done!=size:
            raise ValueError('Не все части получены.')
        digest=hashlib.sha256()
        with part.open('rb') as f:
            for buf in iter(lambda:f.read(BLOCK),b''):
                digest.update(buf)
        value=digest.hexdigest()
        if job['expected'] and job['expected']!=value:
            raise ValueError('Контрольная сумма не совпадает. Файл не выдан.')
        with self.lock,db:
            if self.cancel.is_set() or self.stop.is_set():
                return
            if dest.exists():
                raise ValueError('Имя файла занято.')
            part.rename(dest)
            db.execute("UPDATE jobs SET status='done',done=total,digest=?,url='',blocks='{}' WHERE id=?",(value,uid))

