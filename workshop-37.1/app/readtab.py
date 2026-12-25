"""Temporary permission for a single, text-only reading tab. Off unless explicitly enabled."""
from html.parser import HTMLParser
from urllib.parse import urlsplit
from project import check,uid
import http.client,ipaddress,socket,ssl,re,threading,time
class Article(HTMLParser):
    skip={'script','style','noscript','template','form','textarea','select','iframe','svg','object','canvas','head'}
    def __init__(self):
        super().__init__();self.parts=[];self.hidden=[]
    def handle_starttag(self,tag,attrs):
        if tag in ('meta','link','img','input','source','hr','wbr','embed','param','track','area','base','col'):return
        if self.hidden or tag in self.skip or any(k in ('hidden','data-sensitive','data-private','contenteditable') or (k=='aria-hidden' and v=='true') for k,v in attrs):
            self.hidden.append(tag)
        elif tag in ('br','p','article','h1','h2','h3','li','div','tr'):self.parts.append('\n')
    def handle_endtag(self,tag):
        if self.hidden and self.hidden[-1]==tag:self.hidden.pop()
    def handle_data(self,data):
        if not self.hidden:self.parts.append(data)
    def result(self):
        lines=[' '.join(line.split()) for line in ''.join(self.parts).splitlines()]
        return '\n\n'.join(line for line in lines if line)[:180000]
def parse(address):
    check(type(address)==str and address.isascii() and len(address)<=1500 and not re.search(r'[\x00-\x20\\?#]',address),'Ссылка HTTPS без параметров и фрагмента')
    u=urlsplit(address)
    check(u.scheme=='https' and u.netloc==u.hostname and re.fullmatch(r'(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}',u.netloc) and u.netloc.split('.')[-1] not in ('test','arpa','internal','local','localhost','invalid','onion','home','lan','corp'),'Выберите общедоступный адрес HTTPS')
    return u
def download(u,allowed):
    ips={v[4][0] for v in socket.getaddrinfo(u.hostname,443,socket.AF_INET,socket.SOCK_STREAM)}
    check(ips and all(ipaddress.IPv4Address(i).is_global and not ipaddress.IPv4Address(i).is_multicast for i in ips),'Адрес не относится к общедоступному сайту')
    selected=sorted(ips)[0]
    conn=http.client.HTTPSConnection(u.hostname,443,timeout=6,context=ssl.create_default_context())
    conn._create_connection=lambda addr,timeout,*a,**kw:socket.create_connection((selected,443),timeout)
    try:
        check(allowed());conn.connect();check(allowed())
        conn.request('GET',u.path or '/',headers={'Accept':'text/html,text/plain','Accept-Encoding':'identity','User-Agent':'Mango-Reader/36.4'})
        r=conn.getresponse()
        check(r.status==200 and r.headers.get_content_type() in ('text/html','text/plain') and not r.getheader('Content-Encoding'),'Переходы, вложения и сжатые ответы запрещены')
        raw=r.read(2**20+1)
        check(len(raw)<=2**20 and allowed(),'Страница слишком большая или доступ закрыт')
        return raw.decode('utf-8','replace'),r.headers.get_content_type()=='text/html'
    finally:conn.close()
class Reader:
    def __init__(self,app):
        self.app=app;self.lock=threading.Lock();self.active={};self.public=False
    def issue(self,address):
        u=parse(address)
        check(self.public and self.app.sync.enabled(),'Для внешней страницы нужен отдельный запуск с --public-review и включённая сеть')
        token=uid()+uid()
        with self.lock:self.active={token:[u,time.monotonic()+60,False]}
        return dict(token=token)
    def revoke(self):
        with self.lock:self.active.clear()
    def visit(self,token,op):
        with self.lock:
            grant=self.active.get(token)
            if op=='drop':
                self.active.pop(token,None);return {}
            check(grant and self.public and self.app.sync.enabled() and time.monotonic()<grant[1],'Доступ к странице закрыт')
            if op=='alive':return dict(ok=True)
            check(op=='read' and not grant[2],'Одноразовое разрешение уже использовано')
            grant[2]=True
        def valid():
            return self.app.sync.enabled() and self.active.get(token) is grant and time.monotonic()<grant[1]
        try:
            body,html=download(grant[0],valid)
            if html:
                parser=Article();parser.feed(body);parser.close();body=parser.result()
            check(valid() and body.strip(),'Страница пуста или доступ отозван')
            return dict(origin='https://'+grant[0].hostname,body=body[:180000])
        except Exception:
            with self.lock:self.active.pop(token,None)
            raise
