"""Bounded, read-only adapters. No headless browser, redirects or stored web credentials."""
from datetime import datetime,timezone
from email.utils import parsedate_to_datetime
from html.parser import HTMLParser
import csv
import hashlib
import http.client
import io
import json
import re
import socket
import os
import urllib.request
import ssl
import time
import xml.etree.ElementTree as ET
from contextlib import closing
from urllib.parse import urljoin,urlsplit

from . import watch23

MAX=2_000_000
KINDS={'rss','github','youtube','page','telegram','tgpublic','local'}
def sha(s):
    return hashlib.sha256(s.encode('utf8')).hexdigest()


def clean(s,n=20000):
    return ' '.join(str(s or '').replace('\x00','').split())[:n]


def markup(s,n=20000):
    p=watch23.Text()
    p.feed(str(s or '')[:100000])
    p.close()
    return clean(' '.join(p.lines),n)


def url_of(base,v):
    if not v or not isinstance(v,str):
        return ''
    try:
        return watch23.target(urljoin(base,v.strip()))
    except (ValueError,UnicodeError):
        return ''


def entry(key,title,body='',link='',stamp='',media=''):
    title=clean(title,300)
    body=clean(body)
    return dict(mid=sha(str(key if key is not None and key!='' else link or title or body)),title=title or body[:90] or 'Запись',
                body=body,link=link,stamp=clean(stamp,80),media=clean(media,240))


class Delayed(ValueError):
    def __init__(self,status,after):
        try:
            delay=int(after)
        except (TypeError,ValueError):
            try:
                delay=int(parsedate_to_datetime(after).timestamp()-time.time())
            except (TypeError,OverflowError,ValueError,AttributeError):
                delay=0
        self.seconds=max(900,delay)
        if self.seconds>31536000:
            self.seconds=31536000
        super().__init__(f'HTTP {status}. Источник просит сделать паузу.')


def connection(url):
    # Resolve all addresses and pin the actual connection to a public IP.
    u=urlsplit(watch23.target(url))
    # Trust the system HTTPS proxy only for operator-configured, exact public hosts.
    allowed=set(os.getenv('MANGO_FEED_PROXY_HOSTS','').lower().split(','))
    proxy=urlsplit(urllib.request.getproxies().get('https',''))
    if u.hostname in allowed and proxy.scheme=='http' and proxy.hostname and not proxy.username:
        conn=http.client.HTTPSConnection(proxy.hostname,proxy.port or 80,timeout=12,context=ssl.create_default_context())
        conn.set_tunnel(u.hostname,443)
    else:
        ip=watch23.address(u.hostname)
        conn=http.client.HTTPSConnection(u.hostname,443,timeout=12,context=ssl.create_default_context())
        conn._create_connection=lambda addr,timeout,*a,**kw:socket.create_connection((ip,443),timeout)
    return u,conn


def fetch(url):
    u,conn=connection(url)
    with closing(conn):
        conn.request('GET',u.path+('?' + u.query if u.query else ''),headers={
            'User-Agent':'MangoSources/24', 'Accept':'application/atom+xml,application/rss+xml,application/xml,text/xml,application/json,text/html,text/plain'})
        r=conn.getresponse()
        if r.status in (429,503):
            raise Delayed(r.status,r.getheader('Retry-After'))
        if r.status!=200:
            raise ValueError(f'HTTP {r.status}. Проверьте доступ и конечный адрес. Перенаправления отключены.')
        if r.getheader('Content-Encoding','identity')!='identity':
            raise ValueError('Источник вернул сжатый ответ.')
        raw=r.read(MAX+1)
        if len(raw)>MAX:
            raise ValueError('Источник больше 2 МБ. Укажите более короткую ленту.')
        encoding=r.headers.get_content_charset() or 'utf-8-sig'
        if encoding.lower() not in ('utf-8','utf8','utf-8-sig','windows-1251','cp1251','iso-8859-1','us-ascii'):
            raise ValueError('Кодировка источника не поддерживается.')
        return raw.decode(encoding).lstrip('\ufeff')


def parse_feed(text,base):
    # XML is decoded before checking its declarations. Never expand user DTDs.
    if '\x00' in text or re.search(r'<!\s*(?:DOCTYPE|ENTITY)',text,re.I):
        raise ValueError('DTD и внешние сущности запрещены.')
    try:
        root=ET.fromstring(text)
    except ET.ParseError as e:
        raise ValueError('Некорректная лента RSS или Atom.') from e
    tag=lambda e:e.tag.rsplit('}',1)[-1].lower()
    if tag(root) not in ('feed','rss','rdf'):
        raise ValueError('Нужен адрес RSS или Atom.')
    rows=[]
    for node in root.iter():
        if tag(node) not in ('entry','item'):
            continue
        fields={}
        for ch in node:
            k=tag(ch)
            if k=='group':
                for nested in ch:
                    if tag(nested)=='description':
                        fields.setdefault('description',''.join(nested.itertext()))
                continue
            if k=='link' and ch.get('rel','alternate')!='alternate':
                continue
            fields.setdefault(k,(ch.get('href') if k=='link' else '') or ''.join(ch.itertext()))
        link=url_of(base,fields.get('link'))
        body=next((fields[k] for k in ('encoded','content','description','summary') if fields.get(k)),'')
        key=fields.get('guid') or fields.get('id') or link
        stamp=fields.get('published') or fields.get('pubdate') or fields.get('updated')
        rows.append(entry(key,markup(fields.get('title'),300),markup(body),link,stamp))
        if len(rows)>500:
            raise ValueError('Более 500 записей в ленте. Сузьте источник.')
    return rows


class Selector(HTMLParser):
    """One tag, .class or #id. Read only the first matching element."""
    void=set('area base br col embed hr img input link meta param source track wbr'.split())
    def __init__(self,rule):
        super().__init__()
        self.rule=rule
        self.stack=[]
        self.inside=self.hide=0
        self.found=False
        self.parts=[]

    def handle_starttag(self,tag,attrs):
        if tag in self.void:
            return
        d=dict(attrs)
        if len(self.stack)>200:
            raise ValueError('Страница слишком сложная.')
        self.stack.append(tag)
        if tag in ('script','style','noscript','template','svg') and not self.hide:
            self.hide=len(self.stack)
        if self.hide or self.found:
            return
        tokens=(d.get('class') or '').split()
        if not self.rule or self.rule==tag or self.rule=='#'+(d.get('id') or '') or self.rule in ['.'+t for t in tokens]:
            self.inside=len(self.stack)
            self.found=True

    def handle_endtag(self,tag):
        if tag in self.stack:
            del self.stack[len(self.stack)-1-self.stack[::-1].index(tag):]
            if self.hide>len(self.stack):
                self.hide=0
            if self.inside>len(self.stack):
                self.inside=0

    def handle_data(self,data):
        if not self.hide and (self.inside or not self.rule):
            self.parts.append(data)


def extract(text,rule,field):
    p=Selector(rule)
    p.feed(text)
    p.close()
    value=clean(' '.join(p.parts),MAX)
    if not value:
        raise ValueError('Элемент не найден. Проверьте разметку страницы.')
    if field=='price':
        m=re.search(r'(?:[$€₽]\s*)?\d[\d ]{0,18}(?:[.,]\d{1,2})?\s*(?:₽|руб\.?|RUB|USD|EUR|[$€])',value,re.I)
        if not m:
            raise ValueError('Цена с валютой не найдена. Проверьте выбранный элемент.')
        value=m.group().strip()
    elif field=='version':
        m=re.search(r'\bv?\d+(?:\.\d+){1,4}(?:[-+][\w.-]+)?\b',value,re.I)
        if not m:
            raise ValueError('Версия не найдена в выбранном элементе.')
        value=m.group()
    if len(value)>20000:
        raise ValueError('Блок больше 20 000 символов. Выберите конкретный элемент.')
    return value


def spec(data):
    kind=str(data.get('kind',''))
    raw=str(data.get('address','')).strip()
    rule=str(data.get('rule','')).strip() if kind=='page' else ''
    field=str(data.get('field','text')) if kind=='page' else 'text'
    if field not in ('price','version','text') or rule and not re.fullmatch(r'[.#]?[\w-]{1,100}',rule):
        raise ValueError('Укажите тег, .класс или #идентификатор.')
    if kind=='github':
        repo=raw.removeprefix('https://github.com/').strip('/').removesuffix('/releases')
        if not re.fullmatch(r'[A-Za-z0-9_-]{1,39}/[A-Za-z0-9_.-]{1,100}',repo) or repo.split('/')[1] in ('.','..'):
            raise ValueError('Укажите проект GitHub в виде автор/проект.')
        url=f'https://api.github.com/repos/{repo.lower()}/releases?per_page=5'
    elif kind=='youtube':
        channel=re.sub(r'^https://(?:www\.|m\.)?youtube\.com/(?:channel/)?','',raw).strip('/')
        if re.fullmatch(r'@[\w.-]{2,40}(?:/videos)?',channel):
            text=fetch('https://www.youtube.com/'+channel.split('/')[0])
            match=re.search(r'(?:channel_id=|"externalId"\s*:\s*"|itemprop="channelId" content=")(UC[\w-]{22})',text)
            if not match:
                raise ValueError('Канал не определён. Укажите ID вида UC…')
            channel=match[1]
        if not re.fullmatch(r'UC[\w-]{22}',channel,re.ASCII):
            raise ValueError('Нужен ID канала YouTube, начинающийся с UC.')
        url='https://www.youtube.com/feeds/videos.xml?channel_id='+channel
    elif kind in ('telegram','tgpublic'):
        name=raw.removeprefix('https://t.me/').strip('/').lstrip('@')
        if kind=='tgpublic':
            name=name.removeprefix('s/')
        if kind=='telegram' and re.fullmatch(r'c/[1-9][0-9]{0,14}',name):
            pass
        elif not re.fullmatch('[A-Za-z][A-Za-z_0-9]{3,31}',name):
            raise ValueError('Введите @имя открытого канала.')
        url='https://t.me/'+('s/' if kind=='tgpublic' else '')+name.lower()
    elif kind in ('page','rss'):
        url=watch23.target(raw)
    elif kind=='local':
        url='local:'+sha(raw)
    else:
        raise ValueError('Выберите источник.')
    label=clean(data.get('name') or raw or 'Входящие',100)
    return kind,url,rule,field,label


def releases(src):
    rows=[]
    first=''
    for i in range(1,7):
        page=collect(dict(src,url=src['url']+('&page='+str(i) if i>1 else '')))
        if i==1 and page:
            first=page[0]['mid']
        rows.extend(page)
        if not src['cursor'] or any(e['mid']==src['cursor'] for e in page) or len(page)<5:
            break
    gap=bool(src['cursor']) and not any(e['mid']==src['cursor'] for e in rows)
    return rows,dict(cursor=first or src['cursor'],note='Возможен пропуск. Предыдущий релиз не найден за 6 страниц.' if gap else 'Первый запуск берёт 5 последних релизов. Далее до 30 за проверку.')


def collect(src):
    kind=src['kind']
    url=src['url']
    text=fetch(url)
    if kind in ('rss','youtube'):
        return parse_feed(text,url)
    if kind=='github':
        items=json.loads(text)
        if not isinstance(items,list):
            raise ValueError('Нет списка релизов GitHub.')
        return [entry(r['id'],r.get('name') or r['tag_name'],r.get('body'),url_of(url,r.get('html_url')),
                      r.get('published_at')) for r in items[:30] if not r.get('draft')]
    if kind=='page':
        return [entry(url,src['name'],extract(text,src['rule'],src['field']),url)]
    raise ValueError('Нет сетевого адаптера.')


def local_items(data):
    content=data['content']
    if not isinstance(content,str) or not content.strip() or len(content.encode())>1500000:
        raise ValueError('Нужны данные до 1,5 МБ.')
    fmt=data.get('format','text')
    if fmt=='feed':
        return parse_feed(content,'')
    if fmt=='text':
        if len(content)>20000:
            raise ValueError('Разделите текст на фрагменты до 20 000 символов.')
        return [entry(data.get('key') or sha(content),data.get('title') or data.get('name'),content)]
    if fmt=='csv':
        rows=csv.DictReader(io.StringIO(content.lstrip('\ufeff')))
    elif fmt=='json':
        rows=json.loads(content)
        if not isinstance(rows,list):
            raise ValueError('Нужен массив JSON.')
    else:
        raise ValueError('Неизвестный формат.')
    items=[]
    for r in rows:
        if not isinstance(r,dict) or not (r.get('title') or r.get('body')):
            raise ValueError('В каждой строке нужно поле title или body.')
        if len(items)>=500 or len(str(r.get('body','')))>20000:
            raise ValueError('До 500 записей по 20 000 символов.')
        items.append(entry(r.get('id'),r.get('title'),r.get('body'),url_of('',r.get('url') or r.get('link')),
                           r.get('date') or r.get('stamp'),r.get('media')))
    return items


class Samples(HTMLParser):
    """Short, plain text labels for selectable fields. Never forward page markup."""
    def __init__(self):
        super().__init__()
        self.choices={}
        self.tags=[]
        self.hidden=0

    def handle_starttag(self,tag,attrs):
        if tag in Selector.void:
            return
        if len(self.tags)>200:
            raise ValueError('Страница слишком сложная.')
        d=dict(attrs)
        name=d.get('id')
        tokens=(d.get('class') or '').split()
        key='#'+name if name else '.'+tokens[0] if tokens else tag if tag in ('title','h1','h2','h3','article','main','strong') else ''
        if not re.fullmatch(r'[.#]?[\w-]{1,100}',key):
            key=''
        self.tags.append((tag,key))
        if tag in ('script','style','template','noscript','svg') and not self.hidden:
            self.hidden=len(self.tags)

    def handle_endtag(self,tag):
        for i in range(len(self.tags)-1,-1,-1):
            if self.tags[i][0]==tag:
                del self.tags[i:]
                break
        if self.hidden>len(self.tags):
            self.hidden=0

    def handle_data(self,text):
        if self.hidden or not text.strip() or len(self.choices)>=150:
            return
        for _,key in reversed(self.tags[-5:]):
            if key:
                self.choices.setdefault(key,clean(text,100))
                break


def samples(url):
    p=Samples()
    p.feed(fetch(url))
    p.close()
    return list(p.choices.items())

