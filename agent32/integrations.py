"""Integrations, bounded autonomous reports and live JPEG frames."""
import asyncio,os,re,time,json,shlex,sys
from typing import Literal
from fastapi import APIRouter,Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel,Field,ConfigDict
import app as a
import extensions as ext, engines, delivery, connectors, pool4, documents, owner_profile
from net import Problem

router=APIRouter(prefix='/agent/api')
def init():
    a.ai.routes=(a.get('model9','model9',False) or {}).get('routes',{})
    pref=a.get('provider','provider4',False) or {}
    a.ai.ollama=pref.get('ollama','')
    if a.ai.ollama:a.ai.available=True

@router.get('/integrations')
async def listing():
    try:ollama=await engines.models()
    except (Problem,KeyError,TypeError):ollama=None
    import vidiq_bridge
    return dict(vidiq=vidiq_bridge.agent.ready(),engine='ollama' if a.ai.ollama else 'local',model=a.ai.ollama or a.ai.choice,models=ext.models(),
                ollama=ollama,nodes=await pool4.status(),hook=bool(os.getenv('MANGO_EVENT_URL')),
                sites=owner_profile.SITES,ownerLauncher=shlex.join([sys.executable,str(a.ROOT/'owner_profile.py')]),
                services={k:dict(ready=delivery.configured(k),variables=names) for k,names in delivery.CONFIG.items()})

class Strict(BaseModel):
    model_config=ConfigDict(extra='forbid',str_strip_whitespace=True)
class Engine(Strict):
    engine:Literal['local','ollama']
    model:str=Field(min_length=1,max_length=150)
@router.post('/integrations/model')
async def select(s:Engine):
    if s.engine=='ollama':await engines.check(s.model)
    elif s.model not in ext.models():raise Problem('Модель отсутствует.')
    if a.workers:raise Problem('Сначала дождитесь завершения задач.')
    if s.engine=='local':
        a.save('pref',{**ext.settings(),'id':'prefs','model':s.model})
        a.ai.choice=s.model
    a.ai.ollama=s.model if s.engine=='ollama' else ''
    a.ai.available=True
    a.save('provider',dict(id='provider4',ollama=a.ai.ollama))
    return {'model':s.model}

@router.post('/integrations/test')
async def test_model():
    model=a.ai.ollama or a.ai.choice
    start=time.monotonic()
    answer=await a.ai.ask('Какой фрукт назван в источнике? Ответь одним словом.','Фрукт — манго.',42,task='default')
    if not answer:raise Problem('Нет ответа от модели.')
    return dict(model=model,seconds=round(time.monotonic()-start,1),sample=answer[:70])

@router.get('/integrations/recipe/{kind}')
async def recipe(kind:str):return connectors.recipe(kind)

class Repo(Strict):
    name:str=Field(pattern=r'^[\w-]{1,39}/[\w.-]{1,100}$')
@router.post('/integrations/github')
async def issues(repo:Repo):
    if '..' in repo.name or repo.name.endswith('/.'):raise Problem('Проверьте название репозитория.')
    base='https://api.github.com/repos/'+repo.name
    async def get(suffix):
        data=await a.net.read(base+suffix,origin_host='api.github.com',extra={'Accept':'application/vnd.github+json'})
        try:return json.loads(data['body'])
        except (UnicodeError,ValueError):raise Problem('Не удалось прочитать ответ GitHub.')
    meta=await get('')
    rows=await get('/issues?state=open&per_page=20')
    return dict(repo=meta['full_name'],branch=meta['default_branch'],issues=[
            dict(number=x['number'],title=x['title'],pr='pull_request' in x) for x in rows])

@router.post('/integrations/check/{service}')
async def probe(service:str):
    if service not in delivery.CONFIG:raise Problem('Неизвестный сервис.')
    await delivery.probe(service)
    return dict(ok=True)

class Preview(Strict):
    service:str
    job:str
    to:str=Field('',max_length=255)

@router.post('/integrations/preview')
async def prepare(p:Preview):
    j=a.get('job',p.job)
    if j['state']!='done':raise Problem('Сначала завершите задачу.')
    result=a.payload('job',p.job)
    return delivery.preview(p.service,p.to,p.job,j['title'],documents.report(j,result),result.get('rows') or result.get('sources'))

class Confirmation(Strict):
    ticket:str=Field(min_length=20,max_length=60)
    approved:Literal[True]
@router.post('/integrations/send')
async def send(p:Confirmation):
    return await delivery.confirm(p.ticket,lambda key:a.get('job',key,False))

class Auto(Strict):
    q:str=Field(min_length=2,max_length=600)
    urls:list[str]=Field(default_factory=list,max_length=10)
    goal:str=Field('',max_length=220)
    archive:Literal['pdf','docx','xlsx']='pdf'
    node:str=''
    max_duration:int=Field(420,ge=10,le=1200)
    ai:bool=False
    event_hook:bool=False
    profile:str=''
    max_steps:int=Field(8,ge=1,le=20)

@router.post('/autopilot')
async def run_auto(p:Auto):
    if re.search(r'парол|токен|password|secret|api.key|оплат|закажи|отправь|удали|войти|купи|публикуй|sign.in|purchase|submit|delete',p.q,re.I):
        raise Problem('Автозапуск поддерживает чтение, анализ и локальные отчёты.')
    action=re.match(r'^(нажми|кликни|перейди|введи|набери|вниз|вверх|click |type |fill |scroll )',p.q,re.I)
    mode='agent' if action or (p.urls and p.goal and re.search('перей|переход|найди на сайт',p.q,re.I)) else (
         'table' if p.archive=='xlsx' or re.search('таблиц|список|table',p.q,re.I) else 'deep')
    if mode=='agent' and not p.urls:raise Problem('Для действий укажите публичную ссылку.')
    if mode=='agent' and p.node:raise Problem('Для действий на странице выберите основной браузер.')
    opts=p.model_dump()
    if mode=='agent':
        opts.update(strict=True,navigate=bool(p.goal),capture=True)
        if action:opts.update(steps=[x.strip() for x in re.split(r'\n|;\s*|,?\s+(?:затем|потом|then)\s+',p.q) if x.strip()])
    try:cmd=a.Command(**opts,mode=mode).validate_task()
    except ValueError:raise Problem('Проверьте ограничения на команды и адреса.')
    return a.persist_job(cmd)

async def archive(j,c,out):
    if c.goal and not out.get('verification',{}).get('matched'):
        raise Problem('Условие не выполнено. Файл не сохранён.')
    if not out.get('docs'):raise Problem('Для отчёта не удалось получить ни одной страницы.')
    async with ext.service_lock:data=await asyncio.to_thread(documents.export,j,out,c.archive)
    out['archived']=ext.store_file('Mango-'+j['id']+'.'+c.archive,data,documents.TYPES[c.archive],documents.report(j,out),[])

stream_count=0
@router.get('/jobs/{key}/stream')
async def stream(key:str,request:Request):
    tab=a.tabs.get(key)
    if not tab or a.get('job',key)['state']!='live':raise Problem('Откройте вкладку.')
    if stream_count>=4:raise Problem('Слишком много зрителей.')
    async def frames():
        global stream_count
        stream_count+=1
        try:
            seq=0
            while not request.app.state.stopping() and a.tabs.get(key) is tab and not await request.is_disconnected():
                start=time.monotonic()
                async with tab.lock:
                    if a.tabs.get(key) is not tab:break
                    tab.streaming=True
                    try:snapshot=await tab.snap(live=True)
                    except a.PWError:break
                    finally:tab.streaming=False
                    if a.tabs.get(key) is not tab:break
                    a.screens[key]=snapshot
                seq+=1
                yield a.dump(dict(**snapshot,seq=seq))+'\n'
                await asyncio.sleep(max(.01,.25-(time.monotonic()-start)))
        finally:stream_count-=1
    return StreamingResponse(frames(),media_type='application/x-ndjson',headers={'X-Accel-Buffering':'no'})

