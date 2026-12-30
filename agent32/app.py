"""Mango Web Agent. Personal, single-worker app hosted behind Cloud preview."""
import asyncio,time,os,json,sqlite3,secrets,difflib,re,traceback,hashlib,csv,io,logging
from contextlib import asynccontextmanager
from datetime import datetime,timezone
from pathlib import Path
from typing import Literal
from starlette.staticfiles import StaticFiles
from fastapi import FastAPI,HTTPException,Request
from fastapi.exceptions import RequestValidationError
from fastapi.exception_handlers import request_validation_exception_handler
from fastapi.responses import FileResponse,JSONResponse,Response
from pydantic import BaseModel,Field,ConfigDict,field_validator
from croniter import croniter
from net import Net,Problem,address,compact,search
from browser import Browser,DEMO,PWError
import tabagent, vpn11, webtools33
import academy102, mosaic93, daily94, shelf95, sys, brain10, knowledge11
from ai import Assistant
from diagnostics6 import offline_editor
from zoneinfo import ZoneInfo,ZoneInfoNotFoundError

ROOT=Path(__file__).resolve().parent
DB=Path(os.environ.get('MANGO_DB',ROOT/'data'/'mango.sqlite'))
def now():return int(time.time())
def uid():return secrets.token_hex(10)
def dump(d):return json.dumps(d,ensure_ascii=False,separators=(',',':'))

class Command(BaseModel):
    model_config=ConfigDict(extra='forbid',str_strip_whitespace=True)
    mode:Literal['search','fetch','browser','research','table','monitor','flow','agent','deep','dataset']='search'
    node:str=Field('',max_length=32)
    container:str=Field('',pattern=r'^[a-z0-9_-]{0,32}$')
    layout:Literal['','desktop','laptop','tablet','phone']=''
    archive:Literal['','pdf','docx','xlsx']=''
    priority:int=Field(1,ge=0,le=2)
    dataset_id:str=Field('',max_length=30)
    target_rows:int=Field(25,ge=1,le=250)
    reset:bool=False
    depth:Literal['deep','max']='deep'
    prior:str=Field('',max_length=30)
    strict:bool=False
    capture:bool=False
    navigate:bool=False
    max_steps:int=Field(10,ge=1,le=60)
    max_duration:int=Field(420,ge=1,le=1200)
    output_schema:dict=Field(default_factory=dict)
    ttl:int=Field(0,ge=0,le=86400)
    timeout:int=Field(45,ge=1,le=120)
    if_none_match:str=Field('',max_length=200)
    if_modified_since:str=Field('',max_length=120)
    purpose:str=Field('',max_length=300)
    page:int=Field(0,ge=0,le=10)
    year_max:int=Field(0,ge=0,le=2100)
    location:str=Field('',max_length=2)
    after:str=Field('',max_length=10)
    before:str=Field('',max_length=10)
    recency:int=Field(0,ge=0,le=5256000)
    event_hook:bool=False
    zone:str=Field('UTC',max_length=80)
    flow:list[dict]=Field(default_factory=list,max_length=6)
    actions:list[dict]=Field(default_factory=list,max_length=60)
    goal:str=Field('',max_length=220)
    visual:bool=False
    q:str=Field('',max_length=600)
    urls:list[str]=Field(default_factory=list,max_length=10)
    channel:Literal['web','wiki','news','papers','all','images','video']='web'
    lang:Literal['ru','en','de','fr','es']='ru'
    domains:str=Field('',max_length=300)
    days:Literal[0,1,7,30]=0
    year:int=Field(default=0,ge=0,le=2100)
    limit:int=Field(6,ge=1,le=10)
    include:str=Field('',max_length=180)
    exclude:str=Field('',max_length=180)
    columns:dict[str,str]=Field(default_factory=dict,max_length=10)
    fields:list[str]=Field(default_factory=list,max_length=6)
    row:str=Field('',max_length=180)
    format:Literal['json','html','markdown']='markdown'
    ai:bool=False
    profile:str=Field('',max_length=30)
    cron:str=Field('0 * * * *',max_length=60)
    name:str=Field('',max_length=100)
    steps:list[str]=Field(default_factory=list,max_length=10)
    @field_validator('columns')
    @classmethod
    def valid_columns(cls,v):
        if any(not k.strip() or len(k)>55 or len(s)>180 or not s.strip() or k in ('__proto__','prototype','constructor','URL') for k,s in v.items()):raise ValueError('Укажите названия столбцов и CSS.')
        return v
    @field_validator('steps')
    @classmethod
    def valid_steps(cls,v):
        if any(len(x)>220 or re.search(r'\d{6}|@|password|парол|token|api.key|secret',x,re.I) for x in v):raise ValueError('Только короткие команды без личных данных.')
        return v
    def validate_task(self):
        atlas.validate(self)
        pool4.validate(self)
        if self.archive and self.mode not in ('fetch','agent','table','deep','research'):raise Problem('Для этого режима архивирование отключено.')
        if self.mode=='flow':
            ext.validate_flow(self.flow)
            return self
        for op in self.actions:
            if op.get('kind') not in ['click','fill','select','down','up','back'] or not isinstance(op.get('value',''),str) or len(op.get('value',''))>220:raise Problem('Неверная запись действий.')
        if self.mode in ('browser','fetch') and not self.urls:raise Problem('Введите HTTPS-адрес.')
        if self.mode=='search' and not self.q:raise Problem('Введите тему для поиска.')
        if not self.urls and not self.q:raise Problem('Укажите тему или ссылки.')
        if self.mode in ('monitor','browser') and len(self.urls)>1:raise Problem('Укажите один адрес.')
        for u in self.urls:
            ext.restrict(u)
        if self.row and not self.columns:raise Problem('Для строк таблицы укажите столбцы и CSS-селекторы.')
        if self.profile and not get('profile',self.profile,False):raise Problem('Профиль не найден.')
        if self.fields:
            if self.mode!='table' or self.columns or self.row:raise Problem('Используйте столбцы ИИ или CSS по отдельности.')
            if not ai.available:raise Problem('Локальная модель не найдена.')
            if any(not re.fullmatch(r'[\w .()–-]{1,45}',x) or x in ('URL','constructor','__proto__','prototype') for x in self.fields):raise Problem('Для полей ИИ укажите короткие названия без специальных знаков.')
        if self.mode=='monitor':next_at(self.cron,self.zone)
        return self

class Action(BaseModel):
    op:Literal['click','fill','select','down','up','back','snapshot','extract','suggest','finish']
    id:str=Field('',max_length=10)
    value:str=Field('',max_length=260)
    expected:str=Field('',max_length=110)
    target:str|None=Field(None,max_length=4096)
    page:str=Field('',max_length=4096)

class Profile(BaseModel):
    name:str=Field(min_length=1,max_length=55)
    lang:Literal['ru','en','fr','de','es']='ru'
    mobile:bool=False
    zone:str='UTC'
    @field_validator('zone')
    @classmethod
    def valid_zone(cls,v):
        try:ZoneInfo(v)
        except (ValueError,ZoneInfoNotFoundError):raise ValueError('Unknown zone')
        return v

def next_at(cron,zone='UTC'):
    try:tz=ZoneInfo(zone)
    except (ValueError,ZoneInfoNotFoundError):raise Problem('Неизвестный часовой пояс.')
    if len(cron.split())!=5 or not re.fullmatch(r'[0-9,\s*/-]+',cron):raise Problem('Укажите пять полей cron.')
    try:return int(croniter(cron,datetime.now(tz),max_years_between_matches=6).get_next(float))
    except (ValueError,KeyError,OverflowError):raise Problem('Неверное расписание cron.')

def init_db():
    global db
    DB.parent.mkdir(parents=True,exist_ok=True)
    db=sqlite3.connect(DB,isolation_level=None)
    db.execute('PRAGMA journal_mode=WAL')
    db.execute('CREATE TABLE IF NOT EXISTS items(kind text, id text primary key, updated integer, body text, result text)')
    db.execute('CREATE INDEX IF NOT EXISTS recent ON items(kind,updated)')
    # An interrupted job can be older than the most recent screen of results.
    active = db.execute("""SELECT body FROM items WHERE kind='job'
                        AND json_extract(body,'$.state') IN ('queued','running','live')""").fetchall()
    for (body,) in active:
        j=json.loads(body)
        retry=not j.get('monitor') and j['mode'] in ('fetch','research','table','search')
        j.update(state='error',recover=retry,message='Сервер перезапущен. Можно повторить задачу.')
        save('job',j)
    for m in listing('monitor'):
        if m.get('running'):
            # Preserve the schedule, pause flag and last successful snapshot.
            m.update(running=False,status='Проверка прервана при перезапуске.')
            save('monitor',m)
def save(kind,item,result=None):
    db.execute('INSERT INTO items VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET updated=excluded.updated,body=excluded.body,result=coalesce(excluded.result,items.result)',(kind,item['id'],now(),dump(item),dump(result) if result is not None else None))
def get(kind,ident,required=True):
    row=db.execute('SELECT body FROM items WHERE kind=? AND id=?',(kind,ident)).fetchone()
    if row:return json.loads(row[0])
    if required:raise HTTPException(404,'Запись не найдена.')
def payload(kind,ident):
    row=db.execute('SELECT result FROM items WHERE kind=? AND id=?',(kind,ident)).fetchone()
    return json.loads(row[0]) if row and row[0] else {}
def listing(kind):
    return [json.loads(x[0]) for x in db.execute('SELECT body FROM items WHERE kind=? ORDER BY updated DESC,rowid DESC LIMIT 100',(kind,))]

def recent_jobs():
    # Live tabs are needed for reconnect even if a long batch finished since opening them.
    jobs=listing('job')
    known={j['id'] for j in jobs}
    for key in (*tabs, *workers):
        if key not in known and (j:=get('job',key,False)):
            jobs.append(j)
            known.add(key)
    return jobs
def delete(kind,ident):
    db.execute('DELETE FROM items WHERE kind=? AND id=?',(kind,ident))

net=Net();browser=Browser(net);ai=Assistant()
workers={};tabs={};screens={};sema=asyncio.Semaphore(3)
def human(e):
    if isinstance(e,Problem):return str(e)[:280]
    if isinstance(e,TimeoutError):return 'Превышено время ожидания. Повторите запрос с меньшим числом страниц.'
    if isinstance(e,PWError):return 'Страница обновилась или действие недоступно. Обновите снимок.'
    logging.error('Task failed: %s',type(e).__name__)
    return 'Не удалось выполнить операцию. Проверьте входные данные.'
def profile(c):
    return get('profile',c.profile,False) or {} if c.profile else {}
def clipdocs(docs):
    return '\n\n'.join('['+str(i+1)+'] '+d['title']+'\n'+(d.get('text') or d.get('summary',''))[:max(270,4500//len(docs))] for i,d in enumerate(docs))
def summary(docs):
    return '\n\n'.join('['+str(i+1)+'] '+compact(d.get('description') or d.get('summary') or d.get('text') or d['title'],340) for i,d in enumerate(docs))

async def limited_fetch(url,c):
    return await atlas.fetch(url,c)

async def content(c,progress):
    links=[{'url':url,'title':url,'source':'URL','summary':''} for url in c.urls]
    if not links:
        progress('Поиск источников')
        links=await ext.discover(c)
    out={'sources':links,'docs':[],'warnings':[],'rows':[]}
    if c.mode!='search':
        done=0
        progress('Чтение страниц · 0 из '+str(len(links)))
        async def read(i,entry):
            nonlocal done
            try:
                try:d=await limited_fetch(entry['url'],c)
                except (Problem,TimeoutError) as failure:
                    if not isinstance(failure,TimeoutError) and 'не ответил' not in str(failure):raise
                    progress('Повтор чтения после таймаута')
                    await asyncio.sleep(1)
                    d=await limited_fetch(entry['url'],c)
                d['index']=i
                return d
            except Exception as e:
                out['warnings'].append({'url':entry['url'],'message':human(e)})
            finally:
                done+=1;progress('Чтение страниц · '+str(done)+' из '+str(len(links)))
        docs=await asyncio.gather(*(read(i,v) for i,v in enumerate(links)))
        docs=[d for d in docs if d]
        if not docs and (c.urls or c.mode!='research'):raise Problem(out['warnings'][0]['message'] if out['warnings'] else 'Нет доступных страниц.')
        if docs:
            out['sources']=[{'url':d['url'],'title':d['title'] or d['url'],'summary':d['description'] or compact(d['text'],240),'source':links[d['index']]['source']} for d in docs]
        if c.mode in ('fetch','research','table'):out['docs']=docs
        if c.mode=='table':
            for idx,d in enumerate(docs):
                if c.fields:
                    progress('Модель ищет значения · '+str(idx+1)+' из '+str(len(docs)))
                    row=await ai.fields(c.fields,d['title']+'\n'+d['text'])
                    out['rows'].append({**row,'URL':d['url']})
                    continue
                rows=d['rows'] if c.row else [d['fields'] if c.columns else {'Заголовок':d['title'],'Раздел':d['heading'],'Описание':d['description'] or compact(d['text'],230),'Язык':d['lang'],'Ссылки':len(d['links'])}]
                out['rows']+=[{**row,'URL':d['url']} for row in rows]
            if not out['rows']:raise Problem('Строки не найдены. Проверьте селектор строки.')
            if len(out['rows'])>500:out['rows']=out['rows'][:500];out['warnings'].append({'message':'Показаны первые 500 строк.'})
    else:docs=links
    available=docs or links
    if c.mode=='research':
        out['report']=summary(available)
        if not docs:out['warnings'].append({'message':'Текст страниц недоступен. Использованы поисковые выдержки.'})
    if c.ai and not c.fields:
        progress('Модель анализирует материалы на CPU')
        try:
            prompt='Составь краткий вывод на русском до 120 слов по приведённым источникам. После каждого утверждения укажи номер источника в [квадратных скобках]. Тема: '+(c.q or 'Основные факты.')
            out['answer']=await ai.ask(prompt,clipdocs(available))
        except Problem as e:out['warnings'].append({'message':str(e)})
    return out

def persist_job(c,monitor=''):
    if len(workers)>=15:raise Problem('Очередь заполнена.')
    ident=uid()
    j=dict(id=ident,mode=c.mode,title=compact(c.name or c.q or (c.urls[0] if c.urls else 'Mango Flow'),110),percent=0,config=c.model_dump(),state='queued',created=now(),message='В очереди',monitor=monitor)
    save('job',j)
    workers[ident]=asyncio.create_task(run(ident,c,monitor))
    return j

async def launch_tab(c,j,progress):
    if len(tabs)>=mosaic93.MAX_TABS:raise Problem('Открыто 25 вкладок. Закройте одну из них.')
    key=j['id'];tab=browser.page(c,profile(c));tabs[key]=tab
    progress('Запуск Chromium')
    await tab.__aenter__()
    await tab.goto(c.urls[0])
    log=[]
    for step in c.steps:
        progress('Выполняю · '+compact(step,60))
        op,id,value=await tab.instruction(step,ai,c.ai)
        await tab.act(op,id,value)
        log.append(step)
    await ext.replay(tab,c.actions)
    screens[key]=await tab.snap()
    d=await tab.extract()
    out={'docs':[d],'sources':[{'url':d['url'],'title':d['title'],'summary':d['description']}],'log':log}
    if c.q and c.ai:
        progress('Анализ открытой страницы')
        try:out['answer']=await ai.ask(c.q,d['text'])
        except Problem as e:out['warnings']=[{'message':str(e)}]
    return out

async def close_tab(ident):
    tab=tabs.pop(ident,None);screens.pop(ident,None)
    if tab:
        try:await tab.__aexit__()
        except PWError:pass

def monitor_cards():
    # Results also expire through retention cleanup. A monitor keeps its own
    # snapshot even when the linked result is older than the recent job list.
    monitors=listing('monitor')
    ids=[m['job'] for m in monitors if m.get('job')]
    if ids:
        sql="SELECT id FROM items WHERE kind='job' AND id IN ("+','.join('?' for _ in ids)+")"
        available={row[0] for row in db.execute(sql,ids)}
        for m in monitors:
            if m.get('job') not in available:
                m.pop('job',None)
    return monitors

def diff_monitor(mid,result):
    m=get('monitor',mid,False)
    if not m:return
    body='\n'.join(d['text'] for d in result['docs']) if result['docs'] else '\n'.join(x['title']+' '+x['url']+' '+x.get('summary','') for x in result['sources'])
    previous=payload('monitor',mid)
    shot=(result['docs'][0].pop('shot','') if result['docs'] else '')
    if shot:result['visual']={'before':previous.get('shot',''),'after':shot}
    old=previous.get('baseline')
    if old and old!=body and m.get('watch33',{}).get('mode')=='prices':
        old=webtools33.align_prices(old,body)
    status='Первый снимок' if old is None else 'Есть изменения' if old!=body else 'Без изменений'
    changes=''
    if old is not None and old!=body:
        m['changes']=m.get('changes',0)+1
        left, right = old.splitlines(keepends=True), body.splitlines(keepends=True)
        pos = next((i for i, (x,y) in enumerate(zip(left,right)) if x != y), min(len(left),len(right)))
        # Keep a bounded diff, even for pages with thousands of equal leading lines.
        start = max(0,pos-1)
        def excerpt(lines):
            return [repr(line[:4000]) for line in lines[start:start+1200]]
        text = '\n'.join(difflib.unified_diff(excerpt(left),excerpt(right),fromfile='Было',tofile='Стало',n=1,lineterm=''))
        changes = f'Первое изменение в строке {pos+1}. Начало фрагмента — строка {start+1}.\n'
        changes += text[:17750] or 'Изменение за пределами 4000 символов строки.'
        if len(text)>17750 or max(len(left),len(right))>start+1200:
            changes += '\nСравнение сокращено.'
        if m.get('watch33') and any(pos<len(lines) and len(lines[pos])>1000 for lines in (left,right)):
            changes=webtools33.changed_excerpt(left,right,pos)
    result.update(difference=changes,comparison=status)
    m.update(status=status,last=now(),running=False)
    if m.get('watch33'):
        save('monitor',m,webtools33.remember(previous,body,changes,m['last']))
    else:
        save('monitor',m,{'baseline':body,'shot':shot})

async def run(ident,c,mid):
    j=get('job',ident)
    def progress(message):
        if ident not in workers or workers[ident].cancelling():return
        percent=12
        if 'Qwen' in message or 'Модель' in message:percent=82
        m=re.search(r'(\d+) из (\d+)',message)
        if m:percent=min(91,int(90*int(m[1])/max(int(m[2]),1)))
        j.update(message=message,state='running',percent=max(percent,j.get('percent',0)));save('job',j)
    try:
        async with ext.slot(c.priority):
            progress('Подготовка')
            async with asyncio.timeout(c.max_duration):
                if c.mode=='flow':out=await ext.flow(c,progress)
                elif c.mode=='deep':out=await atlas.research(c,progress)
                elif c.mode=='dataset':out=await atlas.collect(c,progress)
                elif c.mode=='agent':out=await atlas.automate(c,progress,ident)
                elif c.mode=='browser':out=await launch_tab(c,j,progress)
                elif mid and (watch:=get('monitor',mid).get('watch33')):
                    progress('Чтение выбранного блока')
                    out=await webtools33.collect(browser,c,watch)
                else:out=await content(c,progress)
                if c.output_schema:
                    if not out.get('docs'):raise Problem('Нужны данные страницы для JSON.')
                    out['structured']=[await atlas.structure(c,d) for d in out['docs']]
                if c.goal:out['verification']={'goal':c.goal,'matched':ext.contains(out,c.goal)}
            if mid:diff_monitor(mid,out)
            if len(dump(out).encode())>8500000:raise Problem('Результат слишком большой. Уменьшите число страниц или строк.')
            if c.archive:
                progress('Проверка результата и сохранение в библиотеку')
                await integrations.archive(j,c,out)
            j.update(percent=100,state='live' if c.mode=='browser' else 'done',message=out.get('notice') or out.get('comparison','Браузер открыт' if c.mode=='browser' else 'Готово'),finished=now())
            save('job',j,out)
            atlas.finish_dataset(j,out)
    except (Exception,asyncio.CancelledError) as e:
        await close_tab(ident)
        stopped=isinstance(e,asyncio.CancelledError)
        j.update(state='cancelled' if stopped else 'error',message='Остановлено' if stopped else human(e),finished=now())
        save('job',j)
        if mid:
            m=get('monitor',mid,False)
            if m:m.update(status=j['message'],running=False,last=now());save('monitor',m)
    finally:
        atlas.finish_dataset(j)
        workers.pop(ident,None)
        if c.event_hook:await atlas.delivery(ident)

def run_monitor(m,initial=None):
    if m.get('running'):raise Problem('Проверка уже запущена.')
    c=Command(**m['config'])
    j=persist_job(c.model_copy(update={'mode':'fetch' if c.urls else 'search','ai':False,'visual':True,'ttl':0}),m['id'])
    m.update(running=True,job=j['id'],next=next_at(c.cron,c.zone));save('monitor',m,initial)
    return j

async def tick():
    cleanup_at=now()+3600
    while True:
        await asyncio.sleep(5)
        if now()>cleanup_at:ext.cleanup();cleanup_at=now()+3600
        for m in listing('monitor'):
            if m['active'] and not m.get('running') and m['next']<=now():
                try:run_monitor(m)
                except Problem:pass
        for key,t in list(tabs.items()):
            if t.last<now()-900 and key not in workers and not t.lock.locked():
                await close_tab(key)
                j=get('job',key,False)
                if j:j.update(state='done',message='Вкладка закрыта по таймеру');save('job',j)

@asynccontextmanager
async def lifespan(app):
    init_db();await net.start();vpn11.restore(net,get("vpn11",vpn11.RECORD,False));atlas.init();ext.init();integrations.init();timer=asyncio.create_task(tick())
    links=asyncio.create_task(connections93.housekeeping())
    profiles=asyncio.create_task(personal93.housekeeping())
    shelf95.start()
    brain10.start()
    monitor102 = asyncio.create_task(control102.monitor())
    app.state.public_checks = availability12.Checks()
    check = getattr(app.state, "poll_ready", None)
    app.state.journal = availability12.Journal(DB, check) if check else None
    journal = asyncio.create_task(app.state.journal.run()) if check else None
    app.state.archive_sync=None
    app.state.lab23=None
    if os.environ.get('MANGO_LOCAL_DESKTOP')=='1' and os.environ.get('MANGO_CLOUD_BACKUP')!='1':
        from desk20.sync21 import Sync
        app.state.archive_sync=Sync()
        from desk20.lab23 import Lab
        app.state.lab23=Lab(sync=app.state.archive_sync)
    await app.state.mobile26.open()
    yield
    app.state.control28.close()
    await app.state.mobile26.close()
    if app.state.lab23:
        await asyncio.to_thread(app.state.lab23.close)
    if app.state.archive_sync:
        await asyncio.to_thread(app.state.archive_sync.close)
    if journal:
        journal.cancel()
        await asyncio.gather(journal, return_exceptions=True)
    monitor102.cancel()
    await asyncio.gather(monitor102,return_exceptions=True)
    await team11.close()
    await brain10.close()
    await shelf95.stop()
    links.cancel()
    profiles.cancel()
    await asyncio.gather(links, profiles, return_exceptions=True)
    await personal93.personal.cleanup(shutdown=True)
    timer.cancel()
    pending=list(workers.values())
    for t in pending:t.cancel()
    await asyncio.gather(timer,*pending,return_exceptions=True)
    try:await browser.close()
    finally:
        if net.reader is not net:await net.reader.close()
        await net.close()
        await desk92.worker.close()
        await daily94.close()
        await ai.unload()
        import localbox91
        await asyncio.to_thread(localbox91.box.shutdown)
        db.close()

app=FastAPI(lifespan=lifespan,docs_url=None,redoc_url=None,openapi_url=None)
from mobile26 import server as mobile26_server
mobile26_server.install(app)
from control28 import host as deck_host
deck_host.install(app)
import business322
business322.install(app,lambda:db)
import suite323
suite323.install(app,lambda:db)
app.state.stopping = lambda: False
@app.middleware('http')
async def headers(req:Request,call):
    path=req.url.path
    r=None
    if path.startswith('/agent/api/'):
        if req.headers.get('x-mango')!='1' or req.headers.get('sec-fetch-site','same-origin') not in ('same-origin','none'):
            r=JSONResponse({'detail':'Откройте Mango Web Agent.'},403)
        else:
            limit=60000
            if path=='/agent/api/business322':limit=business322.MAX_BYTES
            if path=='/agent/api/business322/suite':limit=suite323.CAP
            if path.startswith('/agent/api/business322/convert/'):limit=business322.MAX_FILE
            if path=='/agent/api/lab23': limit=256*1024**2
            elif path in ('/agent/api/brain/jobs','/agent/api/brain/tool'): limit=384*1024
            elif path=='/agent/api/archive-sync': limit=100*1024**2
            elif path=='/agent/api/knowledge/material': limit=25*1024**2
            elif path.startswith('/agent/api/plugins/unity/export/'): limit=41*1024**2
            elif path in ('/agent/api/video/inspect','/agent/api/video/cut'): limit=65*1024**2
            elif path=='/agent/api/creator/csv': limit=5*1024**2
            elif path.startswith('/agent/api/plugins/'): limit=512000
            elif path in ('/agent/api/files','/agent/api/speech'): limit=13*1024**2
            elif path.startswith('/agent/api/knowledge/report/'): limit=1600000
            length=req.headers.get('content-length','0')
            if not length.isascii() or not length.isdecimal():
                r=JSONResponse({'detail':'Некорректный размер запроса.'},400)
            elif len(length.lstrip('0'))>len(str(limit)) or int(length.lstrip('0') or '0')>limit:
                r=JSONResponse({'detail':'Превышен допустимый размер запроса.'},413)
    # Include privacy and cache headers on refusals as well as successful requests.
    if r is None:
        r=await call(req)
    r.headers.update({'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'self'; connect-src 'self'; img-src 'self' data: blob:; media-src 'self' blob: data:; object-src 'none'; base-uri 'none'; style-src 'self' 'unsafe-inline'; form-action 'none'"})
    if path.startswith('/agent/biz322/'):
        r.headers['Content-Security-Policy']=business322.CSP+"; frame-ancestors 'none'"
        r.headers['Cross-Origin-Resource-Policy']='same-origin'
    if path==mobile26_server.BASE:
        r.headers['Content-Security-Policy']=mobile26_server.CSP
        r.headers["Referrer-Policy"]="same-origin"
    if path=='/agent/' and r.status_code==200:
        r.headers['Content-Security-Policy']=r.headers['Content-Security-Policy'].replace(
            "img-src 'self'", "img-src 'self' https://i.ytimg.com/vi/")
        r.headers['Content-Security-Policy']+="; frame-src 'self' https://www.youtube.com/embed/ https://www.youtube-nocookie.com/embed/"
        if req.url.hostname in ('localhost','127.0.0.1','::1'):
            r.headers['Content-Security-Policy']=r.headers['Content-Security-Policy'].replace("connect-src 'self'", "connect-src 'self' ws://127.0.0.1:4455")
    if (req.url.path.startswith('/agent/') and req.url.path.count('/')==2
            and req.url.path.endswith(('.js','.css','.mjs','.svg','.png')) and r.status_code in (200,304)):
        r.headers['Cache-Control']='private, no-cache'
    if req.url.path in ('/agent/router-offline.html','/agent/offline3211.html') and r.status_code==200:
        with (ROOT/'public'/req.url.path.rsplit('/',1)[-1]).open(encoding='utf-8') as html:
            policy=re.search(r'http-equiv="Content-Security-Policy" content="([^"]+)"',html.read(1024))
        r.headers['Content-Security-Policy']=policy.group(1) if policy else "default-src 'none'"
    if req.url.path=='/agent/desk6.html' and r.status_code==200:
        r.headers['Content-Security-Policy']=offline_editor()[1]
    if req.url.path=='/agent/academy-worker.js':
        # Only this worker may compile WebAssembly. Its input buffers arrive from Mango.
        r.headers['Content-Security-Policy']="default-src 'none'; script-src 'wasm-unsafe-eval'; connect-src 'none'"
    if req.url.path=='/agent/sheet6.html':
        r.headers['Content-Security-Policy']+="; font-src 'self' data:"
    return r

@app.exception_handler(RequestValidationError)
async def validation(request,e):
    if request.url.path.startswith('/agent/api/team11/'):
        return JSONResponse({'detail':'Проверьте параметры запроса к модели.'},422)
    return await request_validation_exception_handler(request,e)

@app.exception_handler(Problem)
async def problem(request,e):return JSONResponse({'detail':str(e)},400)
@app.exception_handler(PWError)
async def pwerror(request,e):return JSONResponse({'detail':human(e)},400)

@app.get('/agent/')
async def home():return FileResponse(ROOT/'public/index.html')
@app.get('/agent/api/vpn')
async def vpn_status():
    return vpn11.status(net)

@app.post('/agent/api/vpn')
async def vpn_select(choice:vpn11.Choice):
    if tabs or workers:
        raise Problem('Закройте публичные вкладки Mango и дождитесь окончания задач перед сменой сети.')
    if choice.device:
        vpn11.require(choice.device,True)
    record={'id':vpn11.RECORD,'device':choice.device}
    old=net.reader
    save('vpn11',record)
    vpn11.restore(net,record)
    if old is not net:
        await old.close()
    return vpn11.status(net)

@app.get('/agent/api/ready')
async def ready():
    try:
        db.execute("SELECT 1 FROM items LIMIT 1").fetchone()
    except sqlite3.Error:
        raise HTTPException(503, "База Mango временно недоступна.") from None
    return {'mango':True}

static_files=StaticFiles(directory=ROOT/'public')
@app.get('/agent/media25/{token}')
async def media25_file(request: Request,token: str):
    from starlette.responses import FileResponse
    from device19.service import local
    lab=getattr(request.app.state,'lab23',None)
    h=request.headers
    if (not lab or not request.client or os.environ.get('MANGO_CLOUD_BACKUP')=='1'
            or h.get('sec-fetch-site')!='same-origin'
            or any(k.startswith(('forwarded','x-forwarded-')) for k in h)
            or not local(h.get('host',''),h.get('origin',str(request.base_url).rstrip('/')),request.client.host)):
        return Response(status_code=403)
    result=await asyncio.to_thread(lab.hub.media.resolve,token)
    if not result: return Response(status_code=404)
    path,mime=result
    return FileResponse(path,media_type=mime,headers={'Cross-Origin-Resource-Policy':'same-origin'})


@app.get('/agent/{file}')
async def files(file:str,request:Request):
    if file=='offline3211.html':
        return FileResponse(ROOT/'public'/file,media_type='text/html')
    if file=='Mango-YouTube-Panel.zip':
        import zipfile
        origin=request.query_params.get('origin','http://127.0.0.1:3000')
        if re.fullmatch(r'https://[a-z0-9-]{1,50}--preview\.chatgpt\.site',origin):
            match=origin+'/agent/*'
        elif re.fullmatch(r'http://(?:127\.0\.0\.1|localhost)(?::[0-9]{1,5})?',origin):
            match=origin.rsplit(':',1)[0]+'/agent/*' if origin.count(':')==2 else origin+'/agent/*'
        else:
            raise HTTPException(400,'Скачайте панель с личного адреса Mango.')
        folder=ROOT/'youtube-panel'
        manifest=json.loads((folder/'manifest.json').read_text(encoding='utf-8'))
        manifest['content_scripts'][0]['matches']=[match]
        buffer=io.BytesIO()
        with zipfile.ZipFile(buffer,'w',zipfile.ZIP_DEFLATED) as package:
            package.writestr('manifest.json',json.dumps(manifest,ensure_ascii=False,indent=2))
            for name in ('bridge.js','worker.js','url.js','playback.js','panel.html','panel.js','panel.css','README.txt'):
                package.write(folder/name,name)
        return Response(buffer.getvalue(),media_type='application/zip',
                        headers={'Content-Disposition':'attachment; filename="Mango-YouTube-Panel.zip"'})
    if file in ('Mango-Unity-Editor.unitypackage','Mango-Unity-Demo.unitypackage'):
        plugins6.active('unity')
        return FileResponse(ROOT/'examples'/file,media_type='application/octet-stream',filename=file)
    if file=='Mango-Widgets-debug.apk':
        plugins6.active('widgets')
        return FileResponse(ROOT/'lab93'/file,media_type='application/vnd.android.package-archive',filename=file)
    if file=='Mango-Offline-debug.apk':
        plugins6.active('builder')
        return FileResponse(ROOT/'mobile91'/file,media_type='application/vnd.android.package-archive',filename=file)
    if file=='desk6.html':
        plugins6.active('diagnostics')
        return Response(offline_editor()[0],media_type='text/html')
    if file=='Mango-Crystal.glb':
        if not plugins6.view('modelview')['enabled']:plugins6.active('unity')
        return FileResponse(ROOT/'examples'/file,media_type='model/gltf-binary',filename=file)
    if file=='mango_assets.py':
        plugins6.active('unity')
        return FileResponse(ROOT/file,media_type='text/plain',filename=file)
    if file=='mango_doctor.py':
        plugins6.active('diagnostics')
        return FileResponse(ROOT/file,media_type='text/plain',filename=file)
    if file=='editor-guide.md':return FileResponse(ROOT/'editor/README.md',media_type='text/plain')
    if file in ('MANGO93_RU.md','MANGO92_RU.md','MOVTOBASE92_RU.md','MANGO91_RU.md','MANGO9_RU.md','OFFICE9_RU.md','MANGO7_RU.md','MOVTOBASE_RU.md','DIAGNOSTICS_RU.md','UNITY_RU.md','PLUGINS_RU.md','LICENSE','THIRD_PARTY.md'):return FileResponse(ROOT/file,media_type='text/plain')
    if file in ('example.json','plugin.schema.json','Mango-Pets.zip'):return FileResponse(ROOT/'examples'/file,filename=file)
    if file=='VIDEO_RU.md':return FileResponse(ROOT/file,media_type='text/plain',filename=file)
    if file=='INTEGRATIONS_RU.md':return FileResponse(ROOT/file,media_type='text/plain',filename=file)
    if file in ('academy-py.bin','academy-lib.bin','academy-js.bin','academy-sql.bin'):
        return FileResponse(ROOT/'public'/file,media_type='application/octet-stream')
    if file=='Mango-Desktop.zip' and not (ROOT/'public'/file).is_file():
        return Response('Комплект для Windows поставляется отдельно. Поместите Mango-25-Windows-x64.zip в public/Mango-Desktop.zip на сервере.',status_code=404,media_type='text/plain')
    if file in ('Mango-PC.zip','Mango-Memory.zip','Mango-Live.zip','Mango-Devices.zip','Mango-Desktop.zip'):return FileResponse(ROOT/'public'/file,filename=file)
    if file=='Mango-YouTube.zip':return FileResponse(ROOT/'public'/file,filename=file)
    if file in ('academy365.html', 'academy365.css', 'cards-core.js', 'academy365.js'):return FileResponse(ROOT/'public'/file)
    if file not in ('webtools33.js','webtools33.css','webskills33.json','desktop20.js','device19.js','live18.js','memory17.css','memory17.js','pc16.js','pc16.css','skills14.js','skills14.css','skill-panel14.js','skills14.json','media12.css','media12.js','tripo11.js','team11.js','team11.css','activity102.js','start102.css','valley102.svg','tabagent.js','control102.js','control102.css','workspace101.js','gsap.min.js','academy.css','academy.js','academy-tasks.js','academy-editor.js','academy-worker.js','brain10.css','brain10.js','shelf95.js','shelf95.css','daily94.js','daily94.css','reconnect93.js','channel93.js','personal93.js','personal93.css','terminal11.js','browser93.js','browser93.css','mosaic93.js','mosaic93.css','connections93.js','connections93.css','google-return.html','google-return.js','studio93.js','studio93.css','assets93.js','forma93.js','zip93.js','desk92.js','desk92.css','mov92.js','movtobase92.html','suite9.js','office9.js','suite9.css','office9.css','modelview9.js','router-offline.html','network8.js','network8.css','network93.js','network93.css','platform8.js','android8.js','router7.js','router7.css','workbench7.js','code7.js','code7.css','inspect6.mjs','recent6.js','diagnostics6.css','diagnostics6.js','unity6.css','unity6.js','plugins6.js','plugins6.css','tools6.js','sheet6.html','sheet6.js','univer.css','univer.full.umd.js','ru-RU.js','pdf.min.mjs','pdf.worker.min.mjs','pptxgen.bundle.js','ui.js','style.css','plus.css','plus.js','manifest.webmanifest','icon.svg','icon-192.png','icon-512.png','sw.js','offline.html','en.json','v3.js','v3.css','coverage.html','v4.js','v4.css','video.js','video.css','creator.js','vidiq.js','video-demo.mp4','video-example.csv'):raise HTTPException(404)
    if file.endswith(('.js','.css','.mjs','.svg','.png')):
        return await static_files.get_response(file,request.scope)
    return FileResponse(ROOT/'public'/file)

@app.get('/agent/api/state')
async def state():
    return {'jobs':recent_jobs(),'monitors':monitor_cards(),'profiles':listing('profile'),'ai':ai.available,'clock':now(),'nodes':[{ 'name':n.name,'region':n.region } for n in pool4.NODES],'model':ai.ollama or ai.choice}
@app.post('/agent/api/archive-sync')
async def telegram_archive(request: Request):
    from desk20 import sync21
    service=getattr(app.state,'archive_sync',None)
    if not request.client or not sync21.permit(request.headers,request.client.host):
        return JSONResponse({'configured':False,'local':False},403)
    if not service:
        return JSONResponse({'configured':False,'local':False},
                            status_code=200 if request.headers.get('x-mango-op')=='status' else 403)
    buf=bytearray()
    async for part in request.stream():
        if len(buf)+len(part)>sync21.LIMIT:
            return Response(status_code=413)
        buf.extend(part)
    code,payload,mime=await asyncio.to_thread(sync21.respond,service,request.headers,bytes(buf))
    return Response(payload,status_code=code,media_type=mime)


@app.post('/agent/api/lab23')
async def lab23_api(request: Request):
    import tempfile
    from desk20.browser import allowed
    from desk20 import lab23
    service=getattr(request.app.state,'lab23',None)
    if (not service or not request.client or not allowed(request.headers,request.client.host)
            or os.environ.get('MANGO_CLOUD_BACKUP')=='1'):
        return JSONResponse({'detail':'Для работы нужен локальный Mango на ПК.'},status_code=403)
    op=request.headers.get('x-mango-method','')
    limit=lab23.limit(op)
    if not limit:
        return JSONResponse({'detail':'Неизвестная операция.'},status_code=400)
    with tempfile.SpooledTemporaryFile(max_size=2*1024**2) as stream:
        async for piece in request.stream():
            if stream.tell()+len(piece)>limit:
                return JSONResponse({'detail':'Слишком большой файл.'},status_code=413)
            await asyncio.to_thread(stream.write,piece)
        stream.seek(0)
        code,data=await asyncio.to_thread(lab23.respond,service,op,stream,request.headers.get('x-mango-choice',''))
    return JSONResponse(data,status_code=code)


@app.post('/agent/api/desktop')
async def local_desktop(request: Request):
    if os.environ.get('MANGO_LOCAL_DESKTOP') != '1' or os.environ.get('MANGO_CLOUD_BACKUP') == '1':
        return JSONResponse({'local':False})
    from desk20.browser import allowed, handle
    if not request.client or not allowed(request.headers, request.client.host):
        return JSONResponse({'local':False})
    code, payload = await asyncio.to_thread(handle, await request.body())
    return JSONResponse(payload, status_code=code)


@app.post('/agent/api/devices')
async def device_center(request: Request):
    if os.environ.get('MANGO_LOCAL_DEVICES') != '1' or os.environ.get('MANGO_CLOUD_BACKUP') == '1':
        return JSONResponse({'desktop':False})
    from device19.service import local, handle
    h = request.headers
    if (not request.client or not local(h.get('host',''),h.get('origin'),request.client.host)
            or h.get('content-type','').split(';')[0] != 'application/json'
            or any(k == 'forwarded' or k.startswith('x-forwarded-') for k in h)):
        return JSONResponse({'desktop':False})
    code, payload = await asyncio.to_thread(handle, await request.body())
    return JSONResponse(payload, status_code=code)


@app.post('/agent/api/jobs')
async def submit(c:Command):
    c.validate_task()
    if c.mode=='dataset':
        return atlas.start_dataset(get('dataset',c.dataset_id),atlas.Populate(target_rows=c.target_rows,q=c.q,urls=c.urls,reset=c.reset))
    if c.mode=='monitor':
        if len(listing('monitor'))>=20:raise Problem('Можно создать до 20 наблюдений.')
        if len(workers)>=15:raise Problem('Очередь заполнена.')
        m=dict(id=uid(),config=c.model_dump(),active=True,changes=0,status='Создание',name=c.name or c.q or c.urls[0])
        return run_monitor(m)
    return persist_job(c)
@app.get('/agent/api/jobs/{key}')
async def detail(key:str):
    tab=tabs.get(key)
    if tab and getattr(tab,'frozen',False):
        async with tab.lock:
            if tabs.get(key) is tab:await mosaic93.wake(tab)
    return {**get('job',key),'result':payload('job',key),'screen':screens.get(key),'captures':atlas.captures(key)}
@app.post('/agent/api/jobs/{key}/cancel')
async def cancel(key:str):
    j=get('job',key)
    if key in workers:
        task=workers[key]
        task.cancel()
        await asyncio.gather(task,return_exceptions=True)
        if key in workers:
            workers.pop(key,None)
            j.update(state='cancelled',message='Остановлено',finished=now());save('job',j)
            atlas.finish_dataset(j)
            if j.get('monitor'):
                m=get('monitor',j['monitor'],False)
                if m:m.update(running=False,status='Остановлено');save('monitor',m)
    elif key in tabs:
        await close_tab(key);j.update(state='done',message='Вкладка закрыта');save('job',j)
    return {'ok':True}
@app.delete('/agent/api/jobs/{key}')
async def drop_job(key:str):
    if key in workers or key in tabs:raise Problem('Сначала завершите задачу.')
    delete('job',key);return {'ok':True}
class Pointer(BaseModel):
    model_config=ConfigDict(extra='forbid',allow_inf_nan=False)
    op:Literal['find','link','inspect','move','wheel','click','double','drag','back','forward','reload','selection','field','navigate']
    match:int=Field(0,ge=-1,le=500)
    scope:Literal['inspect','page','element','overview']='inspect'
    defaults:bool=False
    scripts:bool=False
    destination:str=Field('',max_length=2400)
    page:str=Field(min_length=1,max_length=4096)
    x:float=Field(ge=0,le=1)
    y:float=Field(ge=0,le=1)
    end_x:float|None=Field(None,ge=0,le=1)
    end_y:float|None=Field(None,ge=0,le=1)
    dx:int=Field(0,ge=-3000,le=3000)
    dy:int=Field(0,ge=-3000,le=3000)
    label:str=Field('',max_length=110)
    value:str=Field('',max_length=200)
    enter:bool=False

@app.post('/agent/api/jobs/{key}/pointer')
async def pointer(key:str,event:Pointer):
    tab=tabs.get(key)
    if not tab:raise Problem('Вкладка закрыта. Откройте сайт заново.')
    async with tab.lock:
        if tabs.get(key) is not tab:raise Problem('Вкладка закрыта.')
        await mosaic93.wake(tab)
        result=await tab.pointer(event)
        if event.op=='find':
            screens[key]=await tab.snap(live=True)
            return {**result,'screen':screens[key]}
        if event.op in ('link','inspect','move','selection','wheel','drag'):
            return result
        record=None
        if event.op=='field':
            item=result.get('field')
            if not item or item['kind'] not in ('fill','select') or item['label']!=event.label:
                raise Problem('Поле изменилось. Выберите его заново.')
            await tab.act(item['kind'],item['id'],event.value)
            if event.enter and item['kind']=='fill':
                el=tab.p.locator('[data-mg-id="'+item['id']+'"]').first
                if await el.count() and await el.evaluate("""e=>document.activeElement===e &&
                    (e.type==='search'||e.getAttribute('role')==='searchbox'||e.form?.method==='get')"""):
                    await el.press('Enter',timeout=2000)
            record=dict(kind=item['kind'],label=item['label'],value=event.value)
            result={}
        elif 'field' in result:
            return result
        elif result.get('record'):
            record=dict(kind='click',label=result.pop('record'),value='')
        elif event.op=='back':
            record=dict(kind='back',label='',value='')
        if tab.error:
            error,tab.error=tab.error,''
            raise Problem(error)
        # Keep the downloadable report and replayable commands current after navigation.
        await tab.p.wait_for_timeout(120)
        screens[key]=await tab.snap()
        j=get('job',key)
        out=payload('job',key)
        if record and len(out.setdefault('recording',[]))<60:out['recording'].append(record)
        try:
            d=await tab.extract()
        except Problem:
            out.update(docs=[],sources=[])
        else:
            out.update(docs=[d],sources=[dict(title=d['title'],url=d['url'],summary=d['description'])])
        out.pop('answer',None)
        if event.op in ('navigate','forward','reload'):
            out.pop('recording',None)
        save('job',j,out)
        return {'screen':screens[key],'report':{'docs':out['docs'],'sources':out['sources']}}


@app.post('/agent/api/jobs/{key}/tab-agent')
async def tab_plan(key:str,body:tabagent.Request):
    tab=tabs.get(key)
    if not tab or get('job',key)['state']!='live':
        raise Problem('Откройте публичную вкладку Mango.')
    def check():
        if tabs.get(key) is not tab or body.page!=tab.url:
            raise Problem('Страница изменилась. Проверьте вкладку и повторите задание.')
    async with tab.lock:
        check()
        await mosaic93.wake(tab)
        tab.last=time.time()
        controls=await tab.controls()
        text=(await tab.extract())['text']
        check()
    # Inference must not hold the tab lock or stall the live picture.
    plan=await tabagent.plan(body.task,controls,text,ai,body.read_only)
    check()
    return plan

def start_watch33(request,text,host,tab):
    # Capture display settings only. The source profile and its browser storage stay separate.
    display_zone=tab.profile.get('zone','UTC')
    records=listing('monitor')
    if len(records)>=20:raise Problem('Можно создать до 20 наблюдений.')
    if any(m.get('watch33',{}).get('mode')==request.mode
           and m['config'].get('layout')==tab.layout and m['config'].get('lang')==tab.lang
           and m['watch33'].get('display_zone','UTC')==display_zone
           and m['config']['urls']==[request.page] and m['config'].get('include')==request.selector
           for m in records):
        raise Problem('Такое наблюдение уже есть. Откройте «Мониторинг».')
    name=('Цены' if request.mode=='prices' else 'Текст')+' · '+host
    if request.selector:name+=' · '+request.selector
    c=Command(mode='monitor',urls=[request.page],name=name[:100],include=request.selector,
              layout=tab.layout,lang=tab.lang,cron=webtools33.SCHEDULES[request.period]).validate_task()
    m=dict(id=uid(),config=c.model_dump(),active=True,changes=0,status='Создание',
           name=c.name,watch33={'mode':request.mode,'display_zone':display_zone})
    # Establish the first baseline from the explicitly previewed public page.
    # No separate personal browser, cookies or credentials are available to the job.
    run_monitor(m,{'baseline':text,'history':[]})
    return {'id':m['id'],'next':m['next']}


@app.get('/agent/api/watch-history/{key}')
async def watch_history(key:str):
    m=get('monitor',key)
    if not m.get('watch33'):raise Problem('История доступна для наблюдений из вкладки.')
    data=payload('monitor',key)
    return {'name':m['name'],'last':m.get('last'),'history':data.get('history',[]),
            'checked':data.get('checked'),'status':'Проверка…' if m.get('running') else m.get('status',''),
            'baseline':data.get('baseline','')[:1600],'partial':len(data.get('baseline',''))>1600}


@app.post('/agent/api/jobs/{key}/web-tools')
async def web_tools(key:str, body:webtools33.Request):
    tab=tabs.get(key)
    def current():
        return tabs.get(key) is tab and get('job',key)['state']=='live'
    if not tab or not current():raise Problem('Откройте публичную вкладку Mango.')
    async with tab.lock:
        if not current():raise Problem('Вкладка закрыта.')
        await mosaic93.wake(tab)
        tab.last=time.time()
        def create(request,text,host):
            return start_watch33(request,text,host,tab)
        return await webtools33.handle(body,tab,current,create)


@app.post('/agent/api/jobs/{key}/act')
async def interact(key:str,a:Action):
    j=get('job',key);tab=tabs.get(key)
    if not tab or j['state']!='live':raise Problem('Вкладка закрыта. Повторите запуск.')
    if tab.lock.locked() and not getattr(tab,'streaming',False):raise Problem('Дождитесь предыдущего действия.')
    async with tab.lock:
        if tabs.get(key) is not tab:raise Problem('Вкладка закрыта.')
        out=payload('job',key)
        if a.op!='finish':await mosaic93.wake(tab)
        if a.op=='suggest':
            if not a.value:raise Problem('Введите команду.')
            op,id,val=await tab.instruction(a.value,ai,True)
            el=next((x for x in tab.visible if x['id']==id),{})
            return {'suggestion':dict(op=op,id=id,value=val,label=el.get('label',op))}
        if a.op not in ('extract','finish'):
            if a.page:
                if a.page!=tab.url:raise Problem('Страница изменилась. Повторите выбор действия.')
                if a.op in ('click','fill','select'):
                    controls=await tab.controls()
                    if not any(x['id']==a.id and x['kind']==a.op and x['label']==a.expected
                               and (a.target is None or x.get('target','')==a.target) for x in controls):
                        raise Problem('Элемент изменился. Выберите действие заново.')
            label=next((x['label'] for x in tab.visible if x['id']==a.id),'')
            await tab.act(a.op,a.id,a.value)
            if a.op!='snapshot':
                entries=out.setdefault('recording',[])
                if len(entries)<60:entries.append(dict(kind=a.op,label=label,value=a.value))
        tab.last=time.time()
        if a.op=='finish':
            await close_tab(key);j.update(state='done',message='Вкладка закрыта');save('job',j)
        else:
            screens[key]=await tab.snap()
            d=await tab.extract()
            out.update(docs=[d],sources=[{'title':d['title'],'url':d['url'],'summary':d['description']}])
            if a.op!='snapshot':out['log']=(out.get('log',[])+[a.op+' · '+compact(d['title'],70)])[-60:]
            if a.op=='extract' and a.value:out['answer']=await ai.ask(a.value,d['text'])
            elif a.op!='snapshot':out.pop('answer',None)
            save('job',j,out)
        return await detail(key)
@app.post('/agent/api/profiles')
async def addprofile(p:Profile):
    if len(listing('profile'))>=20:raise Problem('Достигнут предел профилей.')
    item=dict(id=uid(),**p.model_dump());save('profile',item);return item
@app.delete('/agent/api/profiles/{key}')
async def delprofile(key:str):
    if any(m['config']['profile']==key for m in listing('monitor')):raise Problem('Профиль используется в мониторинге.')
    delete('profile',key);return {'ok':True}
import extensions as ext
import atlas, pool4
import control102, availability12, media12
app.include_router(media12.router)
app.include_router(control102.router)
app.include_router(availability12.router)
app.include_router(academy102.router)
import team11
app.include_router(team11.router)
app.include_router(brain10.router)
app.include_router(shelf95.router)
app.include_router(knowledge11.router)
import material12
app.include_router(material12.router)
app.include_router(daily94.router)
app.include_router(ext.router)
app.include_router(mosaic93.routes(sys.modules[__name__]))
app.include_router(atlas.router)
import integrations, connections93, personal93
app.include_router(integrations.router)
app.include_router(connections93.router)
personal93.personal.infer = ai.private_summary
app.include_router(personal93.router)
import vidiq_bridge,video_local,creator
app.include_router(creator.router)
app.include_router(vidiq_bridge.router)
app.include_router(video_local.router)
import plugins6
import suite9
app.include_router(suite9.router)
import desk92
app.include_router(desk92.router)
import studio93
app.include_router(studio93.router)
import home93
app.include_router(home93.router)
app.include_router(plugins6.router)
import tripo11
app.include_router(tripo11.router)

@app.post('/agent/api/monitors/{key}/{action}')
async def change(key:str,action:Literal['pause','resume','run','delete']):
    m=get('monitor',key)
    if action=='run':return run_monitor(m)
    if action=='delete':
        if m.get('running'):raise Problem('Дождитесь конца проверки.')
        delete('monitor',key)
    else:
        m.update(active=action=='resume',next=next_at(m['config']['cron'],m['config'].get('zone','UTC')));save('monitor',m)
    return {'ok':True}



