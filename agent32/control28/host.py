"""Local Web Agent and portable Windows share exactly the same Control Deck surface."""
from pathlib import Path
from urllib.parse import urlsplit
import http.client
import json
import os
import re
import socket
import subprocess
import threading
import time
from .hub import Center
from .artex31 import Local
from .usb import USB
from .service import ServiceUSB
from .lan import LocalBridge, interfaces
from mobile26.errors import HTTPException
from mobile26.server import require

HERE=Path(__file__).resolve().parent
BASE='/agent/control-deck/'
API=BASE+'command'
APK='Mango-Mobile-Bridge-0.12.12.apk'
LIMIT=196608

def assets():
    return {BASE+'artex.html':('text/html',(HERE/'artex.html').read_bytes()),
            BASE+'artex31.js':('application/javascript',(HERE/'artex31.js').read_bytes()),
            BASE+'sha256.js':('application/javascript',(HERE/'sha256.js').read_bytes()),
            BASE+'artex30.json':('application/json',(HERE/'artex30.json').read_bytes()),
            BASE+'service.html':('text/html',(HERE/'service.html').read_bytes()),
            BASE+'service.js':('application/javascript',(HERE/'service.js').read_bytes()),
            BASE:('text/html',(HERE/'index.html').read_bytes()),
            BASE+'devices.html':('text/html',(HERE/'devices.html').read_bytes()),
            BASE+'devices.js':('application/javascript',(HERE/'devices.js').read_bytes()),
            BASE+'ui.js':('application/javascript',(HERE/'ui.js').read_bytes())}

def local(host,client,headers,post=True):
    if client not in ('127.0.0.1','::1') or not re.fullmatch(r'(?:127\.0\.0\.1|localhost|\[::1\])(?::[0-9]{1,5})?',host or ''):return False
    if any(k.lower() in ('forwarded','transfer-encoding','x-real-ip','via') or k.lower().startswith('x-forwarded-') for k in headers):return False
    if not post:return True
    return (headers.get('origin') in ('http://'+host,'https://'+host)
            and headers.get('x-mango')=='1'
            and headers.get('sec-fetch-site','same-origin')=='same-origin'
            and headers.get('content-type','').split(';')[0].strip()=='application/json')

def pcport():
    root=Path(os.environ.get('APPDATA','')) if os.name=='nt' else Path(os.environ.get('XDG_CONFIG_HOME',str(Path.home()/'.config')))
    f=root/'MangoControlDeck'/'config.json'
    try:
        port=json.loads(f.read_text(encoding='utf-8-sig')).get('port')
        if type(port)==int and 1024<=port<=65535:return port
    except (ValueError,AttributeError,OSError):pass
    return 8765

class Deck:
    def __init__(self):
        self.lock=threading.Lock()
        self.child=None
        engine=Path(os.environ.get('MANGO_CONTROL_DECK_HOME') or HERE/'engine')
        self.binary=engine.resolve()/('MangoControlDeck.exe' if os.name=='nt' else 'MangoControlDeck')
        self.port=pcport()
    def call(self,path,post=False,version=None):
        # The URI is never supplied by the device or by an arbitrary URL parameter.
        conn=http.client.HTTPConnection('127.0.0.1',self.port,timeout=2.5)
        try:
            h={'Origin':'http://127.0.0.1:'+str(self.port)}
            if version:h.update({'X-Mango-Deck':'1','X-Config-Version':str(version)})
            conn.request('POST' if post else 'GET','/api/'+path,body=b'' if post else None,headers=h)
            res=conn.getresponse()
            if res.status not in (200,204):raise HTTPException(409,'Агент занят или настройки изменились. Обновите страницу.')
            data=res.read(1024*1024)
            return json.loads(data) if data else {}
        finally:conn.close()
    def summary(self):
        info={'installed':self.binary.is_file(),'running':False,'port':self.port}
        try:
            v=self.call('mango')
            if not isinstance(v.get('pages'),list) or type(v.get('version'))!=str:return info
            net=self.call('lan')
            pc=self.call('info')
            info.update(running=True,pc=v['machine'],pages=[{'title':p['title'],'id':p['id']} for p in v['pages']],
                        connected=bool(pc.get('connected')),active=net['configured'] and net['active'],
                        restart=net.get('restartNeeded'),portProblem=net.get('portProblem'),hosts=net['hosts'],
                        lanPort=net['port'],external=v['runningExternal'])
        except (OSError,http.client.HTTPException,ValueError,HTTPException,KeyError,TypeError,AttributeError):pass
        return info
    def start(self):
        with self.lock:
            self.port=pcport()
            if self.summary()['running']:return
            require(self.binary.is_file(),'Распакуйте движок Mango Control Deck в control28/engine.',404)
            if self.child and self.child.poll() is None:return
            with socket.socket() as probe:
                require(probe.connect_ex(('127.0.0.1',self.port))!=0,'Локальный порт уже занят другим приложением.',409)
            self.child=subprocess.Popen([str(self.binary)],cwd=self.binary.parent,stdin=subprocess.DEVNULL,
                    stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,close_fds=True)
    def handle(self,d):
        cmd=d.get('cmd')
        if cmd=='start':self.start();return {'ok':True}
        if cmd=='state':
            state=self.summary()
            if d.get('interfaces') is True:state['ips']=interfaces()
            return state
        require(self.summary()['running'],'Сначала запустите пульт.',409)
        if cmd=='enable':
            require(d.get('approved') is True,'Сначала подтвердите доступ по домашней сети.')
            status=self.call('lan')
            require(not status['portProblem'],'Смените занятый порт в настройках пульта.',409)
            if not status['configured']:self.call('mango/enable',True,self.call('mango')['version'])
            if self.call('lan')['restartNeeded']:
                try:self.call('restart',True)
                except (OSError,http.client.HTTPException):pass
            return {'ok':True}
        if cmd=='pair':
            data=self.call('pair/start',True)
            require(data.get('enabled'),'Включите Wi-Fi в настройках пульта.',409)
            require(data['hosts'],'Проверьте подключение ПК к домашней сети.',409)
            return {k:data[k] for k in ('qr','check','expiresAt','attempt','claims')}
        if cmd=='claims':return self.call('pair/status')
        if cmd=='cancel':
            n=d.get('attempt')
            require(type(n)==int and 0<n<2**63)
            return self.call('pair/cancel?attempt='+str(n),True)
        if cmd=='goto':
            page=d.get('id')
            require(type(page)==str and re.fullmatch('[a-zA-Z0-9_-]{1,80}',page) and page in {p['id'] for p in self.summary()['pages']})
            self.call('goto/'+page,True)
            return {'ok':True}
        raise HTTPException(400,'Неизвестное действие.')

class Control:
    def __init__(self):
        self.bridge=LocalBridge()
        self.deck=Deck()
        self.center=Center(self.deck)
        self.artex=Local()
        self.usb=USB()
        self.service=ServiceUSB()
    def close(self):
        self.artex.close()
        self.center.close()
        self.bridge.close()
    def respond(self,raw):
        try:
            d=json.loads(raw)
            require(isinstance(d,dict))
            if d.get('target')=='artex':data=self.artex.handle(d)
            elif d.get('target')=='center':data=self.center.request(d)
            else:
                require(len(raw)<=8192,code=413)
                if d.get('target')=='service':data=self.service.request(d)
                elif d.get('target')=='usb':data=self.usb.request(d)
                elif d.get('target')=='bridge':data=self.bridge.desktop(d)
                else:data=self.deck.handle(d)
            return 200,data
        except HTTPException as e:return e.status_code,{'detail':e.detail}
        except (ValueError,TypeError,KeyError,RecursionError):return 400,{'detail':'Проверьте параметры запроса.'}
        except (OSError,http.client.HTTPException):return 503,{'detail':'Нет связи с локальным движком. Проверьте запуск Mango.'}

def install(app):
    from fastapi import Request
    from fastapi.responses import Response,JSONResponse,FileResponse
    control=Control()
    app.state.control28=control
    files=assets()
    @app.get(BASE)
    @app.get(BASE+'{name}')
    async def page(request:Request,name:str=''):
        require(local(request.headers.get('host'),request.client.host,request.headers,False),'Пульт открывается только на вашем ПК. Запустите локальный Mango.',403)
        if name==APK:
            package=HERE/APK
            if not package.is_file() or package.is_symlink():
                return Response('Поместите проверенный файл '+APK+' в папку control28 и обновите страницу.',status_code=404,media_type='text/plain')
            return FileResponse(package,media_type='application/vnd.android.package-archive',filename=APK)
        require(BASE+name in files,code=404)
        mime,body=files[BASE+name]
        if mime=='text/html' and (not (HERE/APK).is_file() or (HERE/APK).is_symlink()):
            # The source distribution ships without a signed mobile package.
            # Keep the local installer link only when the user provided that file.
            text=body.decode('utf-8')
            if APK in text:
                text=re.sub(r'<a [^>]*href="'+re.escape(APK)+r'"[^>]*>.*?</a>',
                            '<span>Установка Android · скопируйте '+APK+' на телефон. Для загрузки с ПК поместите APK в папку control28.</span>',
                            text, flags=re.S)
                body=text.encode('utf-8')
        return Response(body,media_type=mime,headers={'X-Frame-Options':'DENY','Cache-Control':'no-store'})
    @app.post(API)
    async def command(request:Request):
        import asyncio
        require(local(request.headers.get('host'),request.client.host,request.headers),'Требуется локальная вкладка Mango.',403)
        raw=bytearray()
        async for part in request.stream():
            require(len(raw)+len(part)<=LIMIT,code=413)
            raw.extend(part)
        status,data=await asyncio.to_thread(control.respond,raw)
        return JSONResponse(data,status_code=status,headers={'Cache-Control':'no-store'})

