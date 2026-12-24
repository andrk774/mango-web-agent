"""Attended Mobile Bridge. One consented connection per private Mango instance."""
import asyncio
import base64
import io
import json
import math
import os
from pathlib import Path
import re
import secrets
import socket
import stat
import sys
import time
from .errors import HTTPException
from .features import Features
from .support import Support

HERE=Path(__file__).resolve().parent
WORK=HERE.parent/'work/mobile26'
SOCKET=WORK/'assistant.sock'
CSP="default-src 'none'; connect-src 'self' http://127.0.0.1:38371; script-src 'self'; img-src 'self' data:; style-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"
BASE='/agent/mobile/'
CHANNEL=BASE+'exchange'
INVITE=120
LIMITED_SECONDS=600  # A single screenshot and clients that only consented to a timed session.
ABSENT=18
MAX_FRAME=185000

def recognize(frame):
    from .recognition import recognize as reader
    return reader(frame)


def origin():
    try:
        raw=os.environ.get('MANGO_MOBILE_ORIGIN') or (WORK/'origin').read_text().strip()
    except OSError:
        return ''
    return raw if re.fullmatch(r'https://[a-zA-Z0-9.-]+\.[a-zA-Z]{2,63}(?::[0-9]{2,5})?',raw) else ''


def qr(url):
    lib=str(HERE.parent/'desk20/telegram-libs.zip')
    if lib not in sys.path: sys.path.insert(0,lib)
    import segno
    out=io.BytesIO()
    segno.make_qr(url,error='m').save(out,kind='png',scale=6,border=4,dark='#112638')
    return 'data:image/png;base64,'+base64.b64encode(out.getvalue()).decode('ascii')


def require(ok,reason='Неверный запрос.',code=400):
    if not ok: raise HTTPException(code,reason)


def picture(value):
    require(isinstance(value,str) and len(value)<=MAX_FRAME)
    try:
        raw=base64.b64decode(value,validate=True)
    except ValueError:
        raise HTTPException(400,'Повреждённый кадр.')
    require(raw.startswith(b'\xff\xd8\xff') and raw.endswith(b'\xff\xd9'))
    return value


class Session:
    def __init__(self,now):
        self.invite=secrets.token_urlsafe(32)
        self.owner=secrets.token_urlsafe(32)
        self.device=None
        self.features=Features()
        self.support=None
        self.manual=False
        self.started=None
        self.until=now+INVITE
        self.owner_at=self.device_at=now
        self.state='invite'
        self.code=''
        self.tries=0
        self.frame=''
        self.version=0
        self.fresh=0
        self.control=self.assist=False

    def expired(self,now):
        return ((self.until is not None and now >= self.until)
                or now - self.owner_at > ABSENT
                or (self.state in ('live','ready') and now - self.device_at > ABSENT))

    def role(self,token):
        if type(token)==str and token.isascii() and len(token)==43:
            for role in ('owner','device','invite'):
                v=getattr(self,role)
                if v and secrets.compare_digest(token,v):return role
        raise HTTPException(403,'Сеанс недоступен. Создайте новый QR.')

    def status(self,now,owner,known=None):
        remaining = None if self.until is None else max(0, math.ceil(self.until-now))
        elapsed = 0 if self.started is None else max(0, int(now-self.started))
        info=dict(state=self.state,seconds=remaining,manual=self.manual,elapsed=elapsed,control=self.control,
                  assistant=self.assist,version=self.version)
        if owner and self.state=='live':
            info['fresh']=bool(self.frame) and now-self.fresh<5
            if info['fresh'] and not (type(known) is int and known==self.version):
                info['frame']=self.frame
        if self.support:
            info['support']=self.support.status(now)
        info.update(self.features.status(now,owner and info.get('fresh',False)))
        return info

class Bridge:
    def __init__(self,clock=time.monotonic):
        self.clock=clock
        self.room=None
        self.local=None
        self.timer=None
        self.worker=None

    def purge(self):
        if self.room and self.room.expired(self.clock()):self.room=None
        if self.room and self.room.support:self.room.support.expire(self.clock())

    async def tick(self):
        while True:
            await asyncio.sleep(1)
            self.purge()
            if not self.worker or self.worker.done():
                self.worker=asyncio.create_task(self.analyze())

    async def analyze(self):
        r=self.room
        now=self.clock()
        if not r or r.state!='live' or not r.features.analysis or r.expired(now):return
        f=r.features
        if not r.frame or r.version==f.scanned or now-r.fresh>=5 or now<f.next_scan:return
        epoch=r.support.epoch if r.support else 0
        f.scanned=r.version
        f.next_scan=now+4
        try:
            report=await asyncio.to_thread(recognize,r.frame)
        except Exception:
            report={'error':'Распознавание недоступно.'}
        if (self.room is r and f.analysis and r.frame and not r.expired(self.clock())
                and epoch==(r.support.epoch if r.support else 0)):
            f.report=dict(report,version=f.scanned)

    async def open(self):
        if not origin():return
        self.timer=asyncio.create_task(self.tick())
        if not hasattr(socket,'AF_UNIX') or os.name!='posix':return
        try:
            WORK.mkdir(mode=0o700,parents=True,exist_ok=True)
            if WORK.is_symlink() or WORK.stat().st_uid!=os.getuid():return
            WORK.chmod(0o700)
            if SOCKET.exists() and not stat.S_ISSOCK(SOCKET.lstat().st_mode):return
            self.local=await asyncio.start_unix_server(self.operator,path=str(SOCKET),limit=2048)
            SOCKET.chmod(0o600)
        except OSError:
            self.local=None

    async def close(self):
        self.room=None
        if self.timer:
            self.timer.cancel()
            await asyncio.gather(self.timer,return_exceptions=True)
            self.timer=None
        if self.worker:
            self.worker.cancel()
            await asyncio.gather(self.worker,return_exceptions=True)
            self.worker=None
        if self.local:
            self.local.close()
            await self.local.wait_closed()
            self.local=None

    async def operator(self,reader,writer):
        """Local assistant only. No server-wide login, disk screenshots or reusable credentials."""
        try:
            data=json.loads(await asyncio.wait_for(reader.readline(),2))
            self.purge()
            r=self.room
            require(r and r.assist and r.state=='live','Нет активного разрешения помощнику.',403)
            require(type(data)==dict)
            if data.get('op')=='view':
                response=r.status(self.clock(),True)
                response.pop('support',None)
            elif data.get('op')=='status':
                response=r.features.status(self.clock(),False)
                response['fresh']=bool(r.frame and self.clock()-r.fresh<5)
            elif data.get('op')=='suggest':
                response=r.features.suggest(r,self.clock(),data.get('action'),'ai')
            elif data.get('op')=='read':
                require(r.features.analysis and r.features.report,'Нет разрешения или готового текста.',403)
                require(r.frame and self.clock()-r.fresh<5,'Дождитесь свежего изображения.',409)
                response=dict(report=r.features.report,version=r.version,notice=r.features.notice)
            elif data.get('op')=='stop':
                self.room=None
                response=dict(ok=True)
            else:raise HTTPException(400)
        except HTTPException as err:response={'error':err.detail}
        except Exception:response={'error':'Некорректный запрос.'}
        try:
            writer.write(json.dumps(response).encode()+b'\n')
            await writer.drain()
        finally:writer.close()

    def exchange(self,d,host):
        require(type(d)==dict)
        op=d.get('op')
        now=self.clock()
        self.purge()
        if op=='new':
            require(d.get('approved') is True)
            require(self.room is None,'Уже открыта вкладка подключения. Закройте её или дождитесь конца сеанса.',409)
            r=Session(now)
            if d.get('support') is True:r.support=Support()
            url=host+BASE+'#pair='+r.invite
            image=qr(url)
            self.room=r
            return dict(token=r.owner,url=url,qr=image,seconds=INVITE,agentAvailable=bool(self.local))
        r=self.room
        require(r,'Сеанс завершён. Создайте новый QR.',410)
        role=r.role(d.get('token'))
        if role=='invite':
            require(op=='join' and r.state=='invite',code=403)
            require(isinstance(d.get('code'),str) and re.fullmatch(r'[0-9]{6}',d['code']))
            r.device=secrets.token_urlsafe(32)
            r.invite=None
            r.state='joined'
            r.code=d['code']
            r.device_at=now
            r.until=now+180
            return dict(token=r.device,code=r.code,agentAvailable=bool(self.local),support=bool(r.support))
        if op=='stop':
            self.room=None
            return dict(state='closed')
        if op=='help':
            require(r.support is not None,'Этот сеанс без чата и меток.',403)
            return r.support.handle(r,role,d,now)
        if op in ('disableActions','disableAnalysis','cancelProposal'):
            require(r.state=='live',code=409)
            if op=='disableActions':
                r.features.actions=r.features.apps=False
                r.features.cancel()
            elif op=='disableAnalysis':
                r.features.analysis=False
                r.features.report=None
            elif r.features.pending and d.get('id')==r.features.pending['id']:
                r.features.cancel()
            return r.status(now,role=='owner')
        if op=='disableAssistant':
            require(r.state=='live',code=409)
            r.assist=False
            if r.features.pending and r.features.pending['actor']=='ai':r.features.cancel()
            return r.status(now,role=='owner')
        if role=='owner':
            if op=='accept':
                require(r.state=='ready' and d.get('approved') is True,code=409)
                if d.get('code')!=r.code:
                    r.tries+=1
                    if r.tries>=3:self.room=None
                    raise HTTPException(409,'Код не совпал. Проверьте код на телефоне.')
                r.assist=bool(r.assist and self.local and d.get('assistant') is True)
                r.state='live'
                # Both ends must explicitly agree. No silent extension of older clients.
                r.manual=r.manual and d.get('manual') is True
                r.features.narrow(d if r.manual else {},r.assist)
                r.started=now
                r.until=None if r.manual else now+LIMITED_SECONDS
                r.code=''
            elif op=='suggest':
                return r.features.suggest(r,now,d.get('action'),'pc')
            else:require(op=='status',code=403)
            r.owner_at=now
            return r.status(now,True,d.get('known'))
        require(op=='poll',code=403)
        if r.state=='joined' and d.get('ready') is True:
            r.state='ready'
            r.manual=(d.get('manual') is True and d.get('control') is False and d.get('source')=='screen')
            r.features.offer(d,r.manual)
            r.assist=d.get('assistant') is True and bool(self.local)
        r.device_at=now
        if r.state=='live':
            if d.get('ready') is not True:
                self.room=None
                return dict(state='closed')
            r.assist=r.assist and d.get('assistant') is True
            r.features.narrow(d,r.assist)
            r.features.receive(d,now)
            if r.support and not r.support.allows_frame(d):
                return r.status(now,False)
            if d.get('frame'):
                frame=picture(d['frame'])
                if frame!=r.frame:r.version+=1
                r.frame=frame
                r.fresh=now
            elif r.manual and r.frame and type(d.get('same')) is int and d['same']==r.version:
                # Explicit confirmation of the identical frame by the active device.
                r.fresh=now
        return r.status(now,False)


def install(app):
    from fastapi import Request
    from fastapi.responses import FileResponse, JSONResponse
    bridge=Bridge()
    app.state.mobile26=bridge

    @app.post(CHANNEL)
    async def exchange(request:Request):
        h=request.headers
        expected=origin()
        require(expected and h.get('origin')==expected and h.get('sec-fetch-site','same-origin')=='same-origin'
                and h.get('x-mango')=='1' and h.get('content-type','').split(';')[0]=='application/json',
                'Для подключения нужен настроенный личный HTTPS-портал Mango.',403)
        body=bytearray()
        async for part in request.stream():
            require(len(body)+len(part)<=200000,code=413)
            body.extend(part)
        try:data=json.loads(body)
        except (ValueError,RecursionError):raise HTTPException(400,'Ошибка JSON.')
        return JSONResponse(bridge.exchange(data,expected),headers={'Cache-Control':'no-store'})

    @app.get(BASE)
    async def home():
        return FileResponse(HERE/'web/index.html',headers={'Content-Security-Policy':CSP,'Cache-Control':'no-store','Referrer-Policy':'same-origin'})

    @app.get(BASE+'{file}')
    async def assets(file:str):
        if file in ('phone.js','style.css','devices.svg','mango.svg','artex.js','help.js'):return FileResponse(HERE/'web'/file)
        if file=='Mango-Mobile-Bridge.apk' and (WORK/file).is_file():
            return FileResponse(WORK/file,media_type='application/vnd.android.package-archive',filename=file)
        raise HTTPException(404)

