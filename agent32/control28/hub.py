"""Short-lived, mutually approved LAN sessions. No credentials or data on disk."""
import base64
import re
import secrets
import threading
import time
from . import lan, service, artex31
from mobile26.server import picture, require, qr
from mobile26.errors import HTTPException

SCOPES=('file','clip','voice','screen','service','assist')
CHUNK=98304
MAX=32*1024**2
COMMANDS={'громче':'volume?op=up','тише':'volume?op=down','выключи звук':'volume?level=0',
          'пауза':'media/playpause','продолжить':'media/playpause','следующий трек':'media/next',
          'предыдущий трек':'media/prev','следующая панель':'goto/next','предыдущая панель':'goto/prev',
          'открой презентацию':'page:Презентация','открой пульт':'page:Пульт','открой звук':'page:Звук',
          'открой ввод':'page:Ввод','открой систему':'page:Система','открой работу':'page:Работа'}

def voice_command(text):
    words=' '.join(text.casefold().replace('ё','е').split()).removeprefix('артекс ')
    return words if words in COMMANDS else None

def key():
    return secrets.token_urlsafe(32)

def match(a,b):
    return bool(a and type(b)==str and b.isascii() and secrets.compare_digest(a,b))

def scopes(d):
    items=d.get('scopes')
    require(type(items)==list and len(items)<=len(SCOPES) and all(x in SCOPES for x in items))
    return set(items)

def clean(name):
    require(type(name)==str and name.strip())
    label=re.sub(r'[^\w +@().-]','_',name).strip(' .')[:124].rstrip(' .')
    require(label and not re.fullmatch(r'(?i)(?:CON|AUX|NUL|PRN|LPT\d|COM\d)(?:\..*)?',label))
    return label

def decode(data,limit):
    require(type(data)==str and len(data)<=4*((limit+2)//3))
    try:b=base64.b64decode(data,validate=True)
    except ValueError:raise HTTPException(400,'Неверное содержимое пакета.')
    require(0<len(b)<=limit)
    return b

class Transfer:
    def __init__(self,data):
        self.id=key()
        self.name=clean(data.get('name'))
        self.size=data.get('size')
        require(type(self.size)==int and 0<=self.size<=MAX,'Файл должен быть не больше 32 МиБ.',413)
        self.bytes=bytearray()
        self.until=time.monotonic()+300
    def ready(self):
        return len(self.bytes)==self.size
    def info(self):
        return dict(id=self.id,name=self.name,size=self.size)
    def write(self,d):
        require(d.get('offset')==len(self.bytes) and not self.ready(),code=409)
        part=decode(d.get('data'),CHUNK)
        require(len(self.bytes)+len(part)<=self.size)
        self.bytes.extend(part)
        self.until=time.monotonic()+300
    def read(self,d):
        n=d.get('offset')
        require(self.ready() and type(n)==int and 0<=n<self.size,code=409)
        self.until=time.monotonic()+300
        return {'data':base64.b64encode(self.bytes[n:n+CHUNK]).decode()}

class Peer:
    def __init__(self,ip,deck):
        self.lock=threading.RLock()
        self.deck=deck
        self.assist=artex31.Channel()
        self.owner=key()
        self.invite=key()
        self.phone=None
        self.state='invite'
        self.tries=0
        self.name='Android'
        self.offered=set()
        self.rights=set()
        self.files={}
        self.notes={}
        self.report=None
        self.frame=None
        self.seq=0
        self.last_frame=0
        self.started=self.last_pc=self.last_phone=time.monotonic()
        self.receiver=lan.Receiver(ip,self)
        self.active=True
    def start(self):
        srv=self.receiver
        url='mangobridge://hub/%s/%d/%s/%s'%(*srv.server_address,srv.pin,self.invite)
        data=dict(token=self.owner,qr=qr(url),host=srv.host,check=srv.pin[:8].upper())
        threading.Thread(target=srv.run,daemon=True,name='Mango link').start()
        return data
    def current(self,srv):
        with self.lock:
            now=time.monotonic()
            if (now-self.last_pc>35 or (self.phone and now-self.last_phone>35)
                or (self.state!='live' and now-self.started>120)):
                self.stop()
            if now-self.last_frame>2:self.frame=None
            for side in list(self.files):
                if now>self.files[side].until:del self.files[side]
            return self.active and srv is self.receiver
    def finish(self,srv):
        self.stop()
    def stop(self):
        with self.lock:
            self.active=False
            self.files.clear()
            self.notes.clear()
            self.frame=None
            self.rights.clear()
            self.assist.reset()
            self.report=None
    def allow(self,new):
        self.assist.reset()
        self.rights=new & self.offered
        if 'service' not in self.rights:self.report=None
        if 'file' not in self.rights:self.files.clear()
        if 'clip' not in self.rights:self.notes.clear()
        if 'screen' not in self.rights:self.frame=None
    def status(self,pc,d):
        result=dict(state=self.state,name=self.name,scopes=sorted(self.rights),offered=sorted(self.offered))
        if self.state!='live':return result
        if 'assist' in self.rights:
            result['assist']=self.assist.status(pc,time.monotonic()-min(self.last_pc,self.last_phone)<artex31.HEARTBEAT)
        if pc and 'service' in self.rights and self.report:result['report']=self.report
        incoming=self.files.get(not pc)
        if incoming and incoming.ready():result['incoming']=incoming.info()
        if pc in self.files:result['pending']=self.files[pc].ready()
        if pc in self.notes:result['clipPending']=True
        if (not pc) in self.notes:result['note']=self.notes[not pc]
        if not pc and d.get('view') is True and self.frame:
            result['seq']=self.seq
            if self.seq!=d.get('known'):result['frame']=self.frame
        return result
    def device(self,srv,d):
        return self.handle(srv,d,False)
    def handle(self,srv,d,pc):
        with self.lock:
            require(self.current(srv),'Сеанс завершён.',410)
            op=d.get('op')
            if not pc and op=='join':
                require(self.state=='invite' and match(self.invite,d.get('token')),code=403)
                code=d.get('code')
                require(type(code)==str and re.fullmatch('[0-9]{6}',code))
                offered=scopes(d)
                require(offered and d.get('approved') is True)
                self.name=clean(d.get('name','Android'))[:42]
                self.offered=offered
                self.code=code
                self.phone=key()
                self.invite=None
                self.state='ready'
                self.last_phone=time.monotonic()
                return dict(token=self.phone)
            require(match(self.owner if pc else self.phone,d.get('token')),code=403)
            if time.monotonic()-min(self.last_pc,self.last_phone)>=artex31.HEARTBEAT and self.assist.item:
                self.assist.reset()
            if pc:self.last_pc=time.monotonic()
            else:self.last_phone=time.monotonic()
            if op=='stop':
                self.stop()
                return {'ok':True}
            if op=='status':return self.status(pc,d)
            if pc and op=='allow':
                require(self.state in ('ready','live') and d.get('approved') is True,code=409)
                requested=scopes(d)
                if self.state=='ready':
                    if not match(self.code,d.get('code')):
                        self.tries+=1
                        if self.tries>=3:self.stop()
                        raise HTTPException(409,'Цифры не совпадают.')
                    self.code=''
                    self.state='live'
                self.allow(requested)
                return self.status(pc,d)
            require(self.state=='live',code=403)
            if op=='assist-listen':
                require('assist' in self.rights and not pc and d.get('approved') is True,code=403)
                from desk20.voice23 import recognize
                try:return recognize(decode(d.get('audio'),128000))
                except (OSError,ValueError):raise HTTPException(409,'Голосовой комплект недоступен.')
            if type(op)==str and op.startswith('assist-'):
                require('assist' in self.rights,code=403)
                return self.assist.handle(d,pc,time.monotonic()-min(self.last_pc,self.last_phone)<artex31.HEARTBEAT)
            if not pc and op=='report':
                require('service' in self.rights and d.get('approved') is True,code=403)
                self.report=service.report(d.get('report'))
                return {'ok':True}
            if op in ('put','chunk','read','drop','cancel'):
                require('file' in self.rights,code=403)
                side=pc if op in ('put','chunk','cancel') else not pc
                f=self.files.get(side)
                if op=='put':
                    require(not f,'Сначала примите или отмените предыдущий файл.',409)
                    self.files[side]=Transfer(d)
                    return self.files[side].info()
                require(f and match(f.id,d.get('id')),code=409)
                if op=='read':return f.read(d)
                if op=='chunk':f.write(d)
                else:del self.files[side]
            elif op=='text':
                require('clip' in self.rights,code=403)
                text=d.get('text')
                require(type(text)==str and 0<len(text)<=8000 and not any(0xd800<=ord(c)<=0xdfff for c in text))
                require(pc not in self.notes,'Предыдущий текст ещё не принят.',409)
                self.notes[pc]=dict(id=key(),text=text)
            elif op=='clear':
                require('clip' in self.rights and match(self.notes.get(not pc,{}).get('id'),d.get('id')),code=409)
                del self.notes[not pc]
            elif pc and op=='frame':
                require('screen' in self.rights,code=403)
                self.seq+=1
                self.last_frame=time.monotonic()
                self.frame=picture(d['data']) if d.get('data') else None
            elif not pc and op=='voice':
                require('voice' in self.rights and d.get('approved') is True,code=403)
                cmd=d.get('text')
                if 'audio' in d:
                    from desk20.voice23 import recognize
                    try:cmd=recognize(decode(d['audio'],128000),vocabulary=COMMANDS)['text']
                    except (OSError,ValueError):return dict(message='Не удалось распознать речь. Повторите или введите команду.')
                require(type(cmd)==str and len(cmd)<=240)
                word=voice_command(cmd)
                if not word:return dict(message='Команда не распознана. Попробуйте «громче» или «открой пульт».')
                if 'audio' in d:
                    # A constrained recognizer can map unrelated speech to the nearest phrase.
                    return dict(candidate=word,message='Подтвердите команду на телефоне.')
                return self.perform(word)
            else:raise HTTPException(403,'Действие недоступно.')
            return {'ok':True}
    def perform(self,word):
        path=COMMANDS[word]
        info=self.deck.summary()
        if not info['running']:return dict(message='Сначала запустите пульт на ПК.')
        if path.startswith('page:'):
            page=next((p for p in info['pages'] if p['title']==path[5:]),None)
            if not page or not info['connected']:return dict(message='Панель недоступна. Подключите пульт.')
            self.deck.handle(dict(cmd='goto',id=page['id']))
        else:
            try:self.deck.call(path,True)
            except (OSError,HTTPException):return dict(message='Проверьте плеер и громкость на ПК.')
        return dict(message='Artex · '+word)

class Center:
    def __init__(self,deck):
        self.deck=deck
        self.peers={}
        self.lock=threading.Lock()
    def close(self):
        with self.lock:
            for p in self.peers.values():p.stop()
            self.peers.clear()
    def request(self,d):
        with self.lock:
            self.peers={t:p for t,p in self.peers.items() if p.active}
            if d.get('op')=='new':
                ip=d.get('ip')
                require(type(ip)==str and lan.private(ip) and d.get('approved') is True)
                require(len(self.peers)<4,'Можно подключить до четырёх телефонов одновременно.',409)
                try:peer=Peer(ip,self.deck)
                except OSError:raise HTTPException(409,'Выберите адрес домашней сети этого ПК.')
                try:result=peer.start()
                except Exception:
                    peer.receiver.server_close()
                    raise
                self.peers[peer.owner]=peer
                return result
            t=d.get('token')
            require(type(t)==str and t in self.peers,'Сеанс завершён.',410)
            peer=self.peers[t]
        return peer.handle(peer.receiver,d,True)
