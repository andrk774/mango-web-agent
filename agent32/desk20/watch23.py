"""Small local watcher for public static HTTPS pages plus opt-in changedetection.io."""
import hashlib
from html.parser import HTMLParser
import http.client
import ipaddress
import json
import os
import re
import socket
import ssl
import sqlite3
import threading
import time
from contextlib import closing
from urllib.parse import urlsplit,urlunsplit,quote


def target(url):
    if not isinstance(url,str) or len(url)>1600 or re.search(r'[\x00-\x20\x7f\\]',url):
        raise ValueError("Укажите полный HTTPS-адрес без пробелов.")
    u=urlsplit(url)
    host=(u.hostname or '').encode('idna').decode().lower()
    if (u.scheme!='https' or u.username is not None or u.password is not None or u.port not in (443,None)
            or not re.fullmatch(r'[a-z0-9.-]+\.[a-z]{2,63}',host) or '..' in host
            or host.endswith(('.localhost','.local','.internal','.invalid','.home','.lan','.onion'))):
        raise ValueError("Нужен публичный сайт HTTPS без учётных данных и нестандартных портов.")
    return urlunsplit(('https',host,quote(u.path or '/',safe="/%:!$&'()*+,;=@-._~"),quote(u.query,safe='&=;%/:?+,'),''))


def address(host):
    ips=[v[4][0] for v in socket.getaddrinfo(host,443,type=socket.SOCK_STREAM)]
    for item in ips:
        ip=ipaddress.ip_address(item)
        if (not ip.is_global or ip.is_multicast or ip.is_reserved or
            ip.version==6 and (ip.ipv4_mapped or ip.sixtofour or ip.teredo or ip in ipaddress.ip_network("64:ff9b::/96"))):
            raise ValueError("Наблюдение за локальными адресами отключено.")
    if not ips:
        raise ValueError("Нет адреса сайта.")
    return ips[0]


class Text(HTMLParser):
    def __init__(self):
        super().__init__()
        self.ignore=0
        self.lines=[]
    def handle_starttag(self,tag,attrs):
        if tag in ('script','style','noscript','template'):
            self.ignore+=1
    def handle_endtag(self,tag):
        if tag in ('script','style','noscript','template'):
            self.ignore=max(0,self.ignore-1)
    def handle_data(self,txt):
        if not self.ignore:
            self.lines.append(txt)


def fetch(url):
    u=urlsplit(target(url))
    ip=address(u.hostname)
    # Connect to the checked IP, keeping the hostname for TLS and the Host header.
    conn=http.client.HTTPSConnection(u.hostname,port=443,timeout=10,context=ssl.create_default_context())
    conn._create_connection=lambda addr,timeout,*args,**kwargs: socket.create_connection((ip,443),timeout)
    with closing(conn):
        conn.request('GET',u.path+('?' + u.query if u.query else ''),headers={'User-Agent':'MangoPageWatch/23','Accept':'text/html,text/plain'})
        res=conn.getresponse()
        if res.status!=200:
            raise ValueError('HTTP '+str(res.status)+'. Проверьте конечный адрес страницы.')
        kind=res.headers.get_content_type()
        if kind not in ('text/html','text/plain'):
            raise ValueError("Нужна страница HTML или текст.")
        raw=res.read(2_000_001)
        if len(raw)>2_000_000:
            raise ValueError("Страница больше 2 МБ.")
        data=raw.decode(res.headers.get_content_charset() or 'utf8','replace')
        if kind=='text/html':
            parser=Text()
            parser.feed(data)
            data=' '.join(parser.lines)
        return ' '.join(data.split())


class Monitor:
    def __init__(self,home,background):
        self.path=home/'watch.sqlite'
        self.stop=threading.Event()
        self.wake=threading.Event()
        self.lock=threading.Lock()
        with closing(self.db()) as db:
            db.execute("""CREATE TABLE IF NOT EXISTS watches (
            id INTEGER PRIMARY KEY AUTOINCREMENT, url TEXT, term TEXT, mins INTEGER,
            active INTEGER DEFAULT 1, due INTEGER DEFAULT 0, checked INTEGER DEFAULT 0,
            changed INTEGER DEFAULT 0, digest TEXT DEFAULT '', old TEXT DEFAULT '',
            sample TEXT DEFAULT '', error TEXT DEFAULT '', UNIQUE(url,term))""")
        self.worker=None
        if background:
            self.worker=threading.Thread(target=self.loop,daemon=True,name='MangoPageWatch')
            self.worker.start()

    def db(self):
        db=sqlite3.connect(self.path,timeout=5)
        db.row_factory=sqlite3.Row
        return db

    def loop(self):
        while not self.stop.is_set():
            try:
                worked=self.step()
            except Exception:
                worked=False
            if not worked:
                self.wake.wait(20)
                self.wake.clear()

    def close(self):
        self.stop.set()
        self.wake.set()
        if self.worker:
            self.worker.join(timeout=1)

    def step(self):
        with self.lock,closing(self.db()) as db:
            now=int(time.time())
            row=db.execute("SELECT * FROM watches WHERE active=1 AND due<=? ORDER BY due,id LIMIT 1",(now,)).fetchone()
            if not row:
                return False
            digest,sample,old,changed,error=row['digest'],row['sample'],row['old'],row['changed'],''
            try:
                data=fetch(row['url'])
                if not data:
                    raise ValueError('На странице нет видимого текста.')
                if row['term']:
                    i=data.casefold().find(row['term'].casefold())
                    data=data[max(0,i-60):i+len(row['term'])+150] if i>=0 else 'Фраза отсутствует'
                current=hashlib.sha256(data.encode()).hexdigest()
                if digest and current!=digest:
                    changed,old=now,sample
                digest,sample=current,data[:370]
            except ValueError as err:
                error=str(err)[:150]
            except Exception:
                error='Нет ответа. Проверьте подключение и адрес сайта.'
            if self.stop.is_set():
                return False
            with db:
                db.execute("""UPDATE watches SET checked=?,due=?,digest=?,sample=?,old=?,changed=?,error=?
                              WHERE id=? AND active=1""",(now,now+row['mins']*60,digest,sample,old,changed,error,row['id']))
            return True

    @staticmethod
    def external():
        return bool(os.getenv('MANGO_CHANGEDETECTION_KEY'))

    def command(self,data):
        op=data['op']
        with closing(self.db()) as db,db:
            if op=='watchlist':
                return {'items':[dict(r) for r in db.execute('SELECT * FROM watches ORDER BY id DESC')]}
            if data.get('confirm') is not True:
                raise ValueError("Подтвердите действие.")
            if op in ('watch','external'):
                url=target(data.get('url'))
                term=str(data.get('term','')).strip()[:120]
                minutes=int(data.get('minutes',60))
                if minutes not in (15,60,360,1440):
                    raise ValueError("Неподдерживаемый интервал.")
                if op=='external':
                    if not self.external():
                        raise ValueError('Ключ changedetection.io не настроен.')
                    address(urlsplit(url).hostname)
                    with closing(http.client.HTTPConnection('127.0.0.1',5000,timeout=8)) as conn:
                        conn.request('POST','/api/v1/watch',json.dumps({'url':url}),headers={
                            'x-api-key':os.environ['MANGO_CHANGEDETECTION_KEY'],'Content-Type':'application/json'})
                        if conn.getresponse().status not in (200,201):
                            raise ValueError('Проверьте локальный сервис changedetection.io и его ключ.')
                        return {'sent':True}
                if db.execute('SELECT count(*) FROM watches').fetchone()[0]>=40:
                    raise ValueError("Предел — 40 страниц.")
                db.execute("""INSERT INTO watches(url,term,mins) VALUES(?,?,?)
                            ON CONFLICT(url,term) DO UPDATE SET mins=excluded.mins,active=1,due=0""",(url,term,minutes))
            else:
                uid=int(data['id'])
                if op=='remove':
                    db.execute('DELETE FROM watches WHERE id=?',(uid,))
                elif op=='pause':
                    db.execute('UPDATE watches SET active=?,due=0 WHERE id=?',(int(data.get('enabled') is True),uid))
                elif op=='check':
                    db.execute('UPDATE watches SET due=0 WHERE id=? AND active=1 AND checked<=?',(uid,int(time.time())-30))
                else:
                    raise ValueError("Неизвестная команда.")
        self.wake.set()
        return {'ok':True}

