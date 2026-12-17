"""Optional vidIQ MCP client for a private single-owner installation.
No automatic tool calls. No storage of OAuth grants on disk or in the workspace DB.
"""
import asyncio, base64, hashlib, json, os, re, secrets, time
from contextlib import asynccontextmanager
from urllib.parse import urlencode
from fastapi import APIRouter
from fastapi.responses import RedirectResponse
from pydantic import BaseModel,ConfigDict,Field,StrictBool
from net import Problem

ROOT='https://mcp.vidiq.com/mcp'
ORIGIN=os.environ.get('MANGO_PUBLIC_ORIGIN','http://127.0.0.1:'+str(int(os.getenv('MANGO_PORT','3092')))).rstrip('/')
if not re.fullmatch(r'https://[a-zA-Z0-9.-]+(?::\d{1,5})?|http://(?:127\.0\.0\.1|localhost):\d{1,5}',ORIGIN):
    raise ValueError('MANGO_PUBLIC_ORIGIN must be the private HTTPS origin, or localhost')
CALLBACK=ORIGIN+'/agent/vidiq-callback'
router=APIRouter()
API='/agent/api/vidiq'
try:
    import httpx,jsonschema
    from mcp import ClientSession
    from mcp.client.streamable_http import streamable_http_client
    AVAILABLE=True
except ImportError:AVAILABLE=False

class Vidiq:
    def __init__(self):
        self.auth=None
        self.pending=None
        self.client_id=os.environ.get('VIDIQ_CLIENT_ID','')
        self.tools={}
        self.tickets={}
        self.note=''
        self.lock=asyncio.Lock()
        self.revision=0
        self.use_env=False
    def ready(self):
        if self.use_env:return bool(os.getenv('VIDIQ_MCP_API_KEY'))
        return bool(self.auth and (self.auth['expires']>time.monotonic() or self.auth.get('refresh')))
    def reset(self):
        self.revision+=1
        self.pending=None
        self.auth=None
        self.tools.clear()
        self.tickets.clear()
        self.use_env=False
        self.note=''
    def clean(self):
        now=time.monotonic()
        if self.pending and self.pending['until']<now:self.pending=None
        self.tickets={k:v for k,v in self.tickets.items() if v['until']>now}
    def bearer(self):
        return (os.getenv('VIDIQ_MCP_API_KEY') if self.use_env else (self.auth or {}).get('access')) or ''
    async def oauth(self,path,**kwargs):
        if not AVAILABLE:raise Problem('Установите mcp-requirements.txt.')
        try:
            async with httpx.AsyncClient(timeout=20,follow_redirects=False) as client:
                res=await client.post(ROOT+'/'+path,**kwargs)
                if res.status_code not in (200,201):raise Problem('vidIQ не подтвердил запрос OAuth. HTTP '+str(res.status_code))
                value=res.json()
                if not isinstance(value,dict):raise ValueError
                return value
        except (httpx.HTTPError,ValueError):raise Problem('Нет ответа от сервера авторизации vidIQ.') from None
    async def begin(self):
        async with self.lock:
            if self.ready():raise Problem('Сначала отключите текущее подключение.')
            self.reset()
            if not self.client_id:
                res=await self.oauth('register',json=dict(client_name='Mango Web Agent',
                      redirect_uris=[CALLBACK],token_endpoint_auth_method='none',scope='api',
                      grant_types=['authorization_code','refresh_token'],response_types=['code']))
                self.client_id=res.get('client_id','')
                if not self.client_id:raise Problem('Регистрация клиента недоступна. Проверьте настройки MCP в vidIQ.')
            verifier=secrets.token_urlsafe(48)
            challenge=base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).decode().rstrip('=')
            state=secrets.token_urlsafe(32)
            self.pending=dict(state=state,verifier=verifier,until=time.monotonic()+600)
            return dict(url=ROOT+'/authorize?'+urlencode(dict(response_type='code',client_id=self.client_id,
                  redirect_uri=CALLBACK,scope='api',state=state,resource=ROOT,
                  code_challenge=challenge,code_challenge_method='S256')))
    async def token(self,params,previous=None):
        out=await self.oauth('token',data=dict(client_id=self.client_id,resource=ROOT,**params))
        if not isinstance(out.get('access_token'),str) or not out['access_token']:
            raise Problem('vidIQ не выдал доступ.')
        try:ttl=int(out.get('expires_in',3600))
        except (TypeError,ValueError):ttl=3600
        self.auth=dict(access=out['access_token'],refresh=out.get('refresh_token') or previous,expires=time.monotonic()+max(1,ttl-45))
    async def finish(self,state,code,issuer):
        async with self.lock:
            self.clean()
            if not self.pending or not state.isascii() or not secrets.compare_digest(state,self.pending['state']):return False
            record,self.pending=self.pending,None
            if not code or len(code)>4096 or issuer and issuer!=ROOT:return False
            await self.token(dict(grant_type='authorization_code',redirect_uri=CALLBACK,code=code,code_verifier=record['verifier']))
            self.revision+=1
            return True
    @asynccontextmanager
    async def session(self):
        if not self.ready() or not AVAILABLE:raise Problem('Сначала подключите vidIQ.')
        if not self.use_env and self.auth['expires']<=time.monotonic():
            old=self.auth['refresh']
            try:await self.token(dict(grant_type='refresh_token',refresh_token=old),old)
            except Problem:
                self.reset()
                raise
        try:
            async with asyncio.timeout(105):
                async with httpx.AsyncClient(timeout=httpx.Timeout(90,connect=15),follow_redirects=False,
                        headers={'Authorization':'Bearer '+self.bearer()}) as http:
                    async with streamable_http_client(ROOT,http_client=http) as (read,write,_):
                        async with ClientSession(read,write) as client:
                            await client.initialize()
                            yield client
        except Exception:
            raise Problem('Нет подтверждённого ответа vidIQ. Проверьте доступ и историю операций на сайте перед повтором.') from None

    async def refresh(self):
        async with self.lock:
            catalog={}
            async with self.session() as client:
                cursor=None
                for _ in range(25):
                    page=await client.list_tools(cursor=cursor)
                    for t in page.tools:
                        if not re.fullmatch(r'[\w.-]{1,150}',t.name):continue
                        catalog[t.name]=dict(name=t.name,title=t.title or '',description=(t.description or '')[:16000],
                                              schema=t.inputSchema,annotations=t.annotations.model_dump(exclude_none=True) if t.annotations else {})
                    cursor=page.nextCursor
                    if not cursor:break
            self.tools=catalog
            self.tickets.clear()
            return list(catalog.values())
    def review(self,name,args):
        self.clean()
        if not self.ready() or name not in self.tools:raise Problem('Обновите каталог после входа.')
        if len(self.tickets)>=16:raise Problem('Дождитесь окончания предыдущих подтверждений.')
        spec=self.tools[name]
        schema=spec['schema']
        # Only local references may be resolved. Never fetch external schema documents.
        def refs(x):
            if isinstance(x,list):return all(refs(v) for v in x)
            if isinstance(x,dict):
                return all((k not in ('$ref','$dynamicRef','$recursiveRef') or str(v).startswith('#')) and refs(v) for k,v in x.items())
            return True
        if not refs(schema):raise Problem('Внешние ссылки в схеме не поддерживаются.')
        try:
            json.dumps(args,allow_nan=False)
            jsonschema.validate(args,schema)
        except Exception:raise Problem('Проверьте обязательные поля и типы параметров.') from None
        cost=re.search(r'(?i)\bcost:\s*(\d+)\s*credit',spec['description'])
        free=bool(cost and int(cost[1])==0 and not re.search(r'(?i)additional credits|per second|additional cost',spec['description']))
        ticket=secrets.token_urlsafe(32)
        record=dict(name=name,arguments=args,credits=cost[0] if cost else '',requires_budget=not free)
        self.tickets[ticket]=dict(**record,until=time.monotonic()+120,revision=self.revision)
        return dict(ticket=ticket,**record)
    async def execute(self,p):
        async with self.lock:
            self.clean()
            entry=self.tickets.pop(p.ticket,None)
            if not entry or entry['revision']!=self.revision:raise Problem('Срок подтверждения истёк. Проверьте запрос заново.')
            if not p.confirm or (entry['requires_budget'] and not p.allow_cost):
                raise Problem('Выполнение не подтверждено.')
            async with self.session() as client:
                result=await client.call_tool(entry['name'],entry['arguments'])
                items=[]
                for item in result.content:
                    if item.type=='text':items.append(item.text)
                    elif item.type in ('image','audio') and len(item.data)<5000000:
                        items.append(dict(media=item.mimeType,base64=item.data))
                    elif item.type=='resource_link':items.append(dict(url=str(item.uri)))
                response=dict(error=result.isError,data=result.structuredContent,items=items)
                encoded=json.dumps(response,ensure_ascii=False,default=str)
                if len(encoded)>12000000:raise Problem('Ответ слишком большой для просмотра.')
                for key in (self.bearer(),(self.auth or {}).get('refresh')):
                    if key and len(key)>8:encoded=encoded.replace(key,'[скрыто]')
                return json.loads(encoded)

agent=Vidiq()

class Base(BaseModel):
    model_config=ConfigDict(extra='forbid')
class Review(Base):
    name:str
    arguments:dict
class Execute(Base):
    ticket:str=Field(max_length=100)
    confirm:StrictBool
    allow_cost:StrictBool=False

@router.get(API)
async def status():
    agent.clean()
    return dict(available=AVAILABLE,connected=agent.ready(),env=bool(os.getenv('VIDIQ_MCP_API_KEY')),
                count=len(agent.tools),pending=bool(agent.pending),note=agent.note,origin=ORIGIN)
@router.post(API+'/connect')
async def connect():return await agent.begin()

@router.get('/agent/vidiq-callback')
async def callback(state:str='',code:str='',iss:str=''):
    try:ok=await agent.finish(state,code,iss)
    except Problem:ok=False
    if not agent.ready() or ok:agent.note='Вход выполнен. Обновите каталог.' if ok else 'Вход не завершён. Проверьте адрес возврата и разрешения в vidIQ.'
    return RedirectResponse('/agent/#vidiq',status_code=303,headers={'Referrer-Policy':'no-referrer','Cache-Control':'no-store'})

@router.post(API+'/env')
async def env():
    if not AVAILABLE or not os.getenv('VIDIQ_MCP_API_KEY'):raise Problem('Доступ через ключ не настроен.')
    async with agent.lock:
        agent.reset()
        agent.use_env=True
    return dict(ok=True)
@router.post(API+'/disconnect')
async def disconnect():
    async with agent.lock:agent.reset()
    return dict(ok=True)
@router.post(API+'/tools')
async def catalog():return dict(tools=await agent.refresh())
@router.post(API+'/review')
async def review(p:Review):return agent.review(p.name,p.arguments)
@router.post(API+'/run')
async def execute(p:Execute):return await agent.execute(p)

