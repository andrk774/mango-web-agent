import sqlite3
from contextlib import closing
import asyncio,base64,hashlib,io,json,re,shutil,time,zipfile,heapq,itertools
from pathlib import Path
from urllib.parse import urlsplit
from zoneinfo import available_timezones
from fastapi import APIRouter,File,UploadFile,Form,HTTPException,Response
from pydantic import BaseModel,Field,ValidationError
from typing import Literal
import psutil
from net import Problem,address,compact,search
from browser import DEMO
import documents as docs
import app as a
router=APIRouter(prefix='/agent/api')
ROOT=Path(__file__).resolve().parent
steel=json.loads((ROOT/'assets/steel.json').read_text())
DEFAULTS=dict(theme='auto',lang='ru',memory='',allowed=[],model='qwen.gguf',zone='UTC',notify=False,retention=30)
service_lock=asyncio.Semaphore(2)

class Capacity:
    """Higher priority first, FIFO within a priority. Running tasks keep their slot."""
    def __init__(self,n):
        self.free=n;self.waiting=[];self.seq=itertools.count()
    async def take(self,p):
        if self.free:self.free-=1;return
        fut=asyncio.get_running_loop().create_future()
        heapq.heappush(self.waiting,(-p,next(self.seq),fut))
        try:await fut
        except asyncio.CancelledError:
            if fut.done() and not fut.cancelled():self.release()
            raise
    def release(self):
        while self.waiting:
            f=heapq.heappop(self.waiting)[2]
            if not f.done():f.set_result(True);return
        self.free+=1
from contextlib import asynccontextmanager
gate=Capacity(3)
@asynccontextmanager
async def slot(priority):
    await gate.take(priority)
    try:yield
    finally:gate.release()

def settings():return {**DEFAULTS,**(a.get('pref','prefs',False) or {})}
def models():return sorted(p.name for p in (ROOT/'models').glob('*.gguf') if p.is_file())
def restrict(url):
    if url==DEMO:return
    host=urlsplit(address(url)).hostname
    if not a.net.allowed:return
    if not any(host==s or host.endswith('.'+s) for s in a.net.allowed):raise Problem('Домен не входит в разрешённый список.')
def init():
    a.db.execute('CREATE TABLE IF NOT EXISTS files(id TEXT PRIMARY KEY, raw BLOB NOT NULL)')
    cfg=settings()
    a.net.allowed=cfg['allowed'];a.ai.memory=cfg['memory'];a.ai.choice=cfg['model']
    a.ai.available=cfg['model'] in models()
    pending = a.db.execute("""SELECT body FROM items WHERE kind='job'
                              AND json_extract(body,'$.recover')=1 ORDER BY updated DESC LIMIT 15""").fetchall()
    for (body,) in pending:
        v=json.loads(body)
        if len(a.workers)<15:
            v.pop('recover',None)
            try:
                c=a.Command(**v['config']).validate_task()
                v.update(state='queued',message='Возобновление',percent=0)
                a.save('job',v);a.workers[v['id']]=asyncio.create_task(a.run(v['id'],c,''))
            except (ValueError,Problem):v.update(state='error',message='Не удалось возобновить');a.save('job',v)
    cleanup()

def cleanup():
    days=settings()['retention']
    if not days:return
    a.db.execute("""DELETE FROM items WHERE kind='job'
        AND coalesce(json_extract(body,'$.pinned'),0)=0
        AND json_extract(body,'$.state') IN ('done','error','cancelled')
        AND json_extract(body,'$.created') < ?""",(a.now()-days*86400,))
def resource():
    def read(p,default):
        try:return int(Path('/sys/fs/cgroup/'+p).read_text())
        except Exception:return default
    cap=read('memory.max',psutil.virtual_memory().total)
    return dict(cpu=psutil.cpu_percent(),memory=read('memory.current',psutil.virtual_memory().used),capacity=cap,free=shutil.disk_usage(ROOT).free,threads=len(a.workers),tabs=len(a.tabs))
def prompts():
    return [dict(id=s['code'],name=s['name'],prompt=s['prompt'],area=s['area'],slot=s['slot'],qa=s['qa'],state='pending')| (a.get('steel',s['code'],False) or {}) for s in steel]+a.listing('prompt')
def setprompt(pid,status):
    kind='steel' if any(s['code']==pid for s in steel) else 'prompt'
    p=a.get(kind,pid,kind=='prompt') or {'id':pid}
    p.update(state=status,updated=a.now());a.save(kind,p);return p

@router.get('/studio')
async def studio():
    return dict(settings=settings(),files=a.listing('file'),flows=a.listing('flow'),resources=resource(),prompts=prompts(),models=models(),
                zones=sorted(available_timezones()),ocr=bool(shutil.which('tesseract')),voice=(ROOT/'models/ggml-tiny.bin').is_file())
@router.get('/resources')
async def resources():return resource()
class Settings(BaseModel):
    theme:Literal['auto','dark','light']='auto'
    lang:Literal['en','ru']='ru'
    memory:str=Field('',max_length=600)
    allowed:list[str]=Field(default_factory=list,max_length=40)
    zone:str='UTC'
    model:str='qwen.gguf'
    notify:bool=False
    retention:int=Field(30,ge=0,le=365)
@router.post('/theme/{theme}')
async def set_theme(theme:Literal['auto','light','dark']):
    # A quick theme toggle must not overwrite preferences edited elsewhere.
    pref = settings()
    pref.update(id='prefs', theme=theme)
    a.save('pref', pref)
    return {'theme': theme}

@router.post('/settings')
async def configure(s:Settings):
    if s.model not in models() and s.model!='qwen.gguf':raise Problem('Файл модели не найден.')
    if s.zone not in available_timezones():raise Problem('Неверный часовой пояс.')
    if s.model!=a.ai.choice and a.workers:raise Problem('Дождитесь завершения задач.')
    d=s.model_dump();d['allowed']=[urlsplit(address(k)).hostname for k in s.allowed]
    a.net.allowed=d['allowed'];a.ai.memory=s.memory;a.ai.choice=s.model;a.ai.available=bool(a.ai.ollama) or s.model in models()
    a.save('pref',dict(id='prefs',**d));return d

class Prompt(BaseModel):
    name:str=Field(min_length=1,max_length=90)
    prompt:str=Field(min_length=1,max_length=5000)
class Update(BaseModel):
    state:Literal['pending','waiting','ready','retry','pause']
@router.post('/prompts')
async def newprompt(p:Prompt):
    if len(a.listing('prompt'))>=90:raise Problem('Библиотека заполнена.')
    d=dict(id=a.uid(),**p.model_dump(),state='pending',area='Mango');a.save('prompt',d);return d
@router.post('/prompts/{pid}')
async def update_prompt(pid:str,u:Update):return setprompt(pid,u.state)
@router.delete('/prompts/{pid}')
async def remove_prompt(pid:str):
    a.get('prompt',pid);a.delete('prompt',pid);return {'ok':True}

def raw(key):
    row=a.db.execute('SELECT raw FROM files WHERE id=?',(key,)).fetchone()
    if row is None:raise HTTPException(404,'Файл не найден.')
    return row[0]
def store_file(name,data,typ,text,dims,code=''):
    used=a.db.execute("SELECT coalesce(sum(length(raw)),0) FROM files").fetchone()[0]
    free=shutil.disk_usage(ROOT).free
    if free<256*1024**2:
        raise Problem(f'На диске сервера свободно {free//1024**2} МиБ. Для загрузки нужно не менее 256 МиБ.')
    if len(a.listing('file'))>=100:raise Problem('Достигнут лимит библиотеки в 100 файлов.')
    if used+len(data)>100*1024**2:raise Problem('Превышен лимит библиотеки в 100 МиБ.')
    key=a.uid()
    f=dict(id=key,name=name,size=len(data),type=typ,dims=dims,code=code,created=a.now(),sha256=hashlib.sha256(data).hexdigest())
    a.db.execute('BEGIN')
    try:
        a.db.execute('INSERT INTO files VALUES (?,?)',(key,data));a.save('file',f,dict(text=text))
        if code:setprompt(code,'ready')
        a.db.execute('COMMIT')
    except Exception:
        a.db.execute('ROLLBACK');raise
    return f

@router.post('/files')
async def upload(file:UploadFile=File(...),code:str=Form(''),shelf:bool=Form(False),title:str=Form('')):
    if code and code not in {v['id'] for v in prompts()}:raise Problem('Промпт не найден.')
    name=Path((file.filename or '').replace('\\','/')).name[:160]
    data=await file.read(12*1024**2+1)
    if not 0<len(data)<=12*1024**2:raise Problem('Разрешены файлы до 12 МБ.')
    if shelf:
        import shelf95
        return await shelf95.add_image(data,name,title.strip())
    async with service_lock:typ,text,dims=await asyncio.to_thread(docs.parse,name,data)
    if code and not dims:raise Problem('К промпту прикрепляется только изображение.')
    return store_file(name,data,typ,text,dims,code)
@router.get('/files/{key}')
async def download(key:str):
    f=a.get('file',key)
    from urllib.parse import quote
    return Response(raw(key),media_type=f['type'],headers={'Content-Disposition':"attachment; filename*=UTF-8''"+quote(f['name'])})
@router.get('/files/{key}/text')
async def file_text(key:str):
    a.get('file',key);return a.payload('file',key)
@router.delete('/files/{key}')
async def remove(key:str):
    f=a.get('file',key);a.db.execute('DELETE FROM files WHERE id=?',(key,));a.delete('file',key)
    if f['code'] and not any(x['code']==f['code'] for x in a.listing('file')) and f['code'] in {v['id'] for v in prompts()}:setprompt(f['code'],'pending')
    return dict(ok=True)
@router.post('/files/{key}/ocr')
async def ocr(key:str):
    f=a.get('file',key)
    if not f['dims']:raise Problem('Выберите изображение.')
    async with service_lock:t=await asyncio.to_thread(docs.ocr,raw(key))
    a.save('file',f,{'text':t});return dict(text=t)
@router.post('/speech')
async def listen(file:UploadFile=File(...)):
    data=await file.read(1200001)
    if len(data)>1200000:raise Problem('Длина записи до 35 секунд.')
    async with service_lock:return dict(text=await asyncio.to_thread(docs.speech,data))

class Query(BaseModel):
    query:str=Field('',max_length=650)
    key:str=Field('',max_length=40)
    value:str=Field('',max_length=500)
class HistoryPage(BaseModel):
    query:str=Field('',max_length=200)
    page:int=Field(0,ge=0,le=10000000)

def history_page(database, q):
    size=50
    with closing(sqlite3.connect(database)) as db:
        db.execute("BEGIN")
        where="kind='job'"
        args=()
        if q.query.strip():
            db.create_function('fold',1,lambda text:(text or '').casefold())
            where+=" AND instr(fold(json_extract(body,'$.title')),?)>0"
            args=(q.query.strip().casefold(),)
        total=db.execute('SELECT count(*) FROM items WHERE '+where,args).fetchone()[0]
        page=min(q.page,max(0,total-1)//size)
        rows=db.execute("""SELECT id, json_extract(body,'$.title'),json_extract(body,'$.mode'),
            json_extract(body,'$.created'),json_extract(body,'$.state'),coalesce(json_extract(body,'$.pinned'),0) AS pinned
            FROM items WHERE """+where+" ORDER BY pinned DESC,rowid DESC LIMIT ? OFFSET ?",args+(size,size*page))
        jobs=[dict(zip(('id','title','mode','created','state','pinned'),row)) for row in rows]
        return dict(total=total,page=page,size=size,jobs=jobs,retention=settings_in_db(db))

def settings_in_db(db):
    record=db.execute("SELECT body FROM items WHERE kind='pref' AND id='prefs'").fetchone()
    return (json.loads(record[0]) if record else {}).get('retention',DEFAULTS['retention'])

@router.post('/history-page')
async def history(q:HistoryPage):
    async with service_lock:
        return await asyncio.to_thread(history_page,a.DB,q)

def search_library(database,query):
    matches=[]
    with closing(sqlite3.connect(database)) as db:
        for kind in ('job','file'):
            records=db.execute('SELECT body,result FROM items WHERE kind=? ORDER BY updated DESC,rowid DESC',(kind,))
            for metadata,result in records:
                x=json.loads(metadata)
                title=x.get('name') or x.get('title') or ''
                d=json.loads(result) if result else {}
                body=title+'\n'+(docs.report(x,d) if kind=='job' else d.get('text',''))
                i=body.lower().find(query)
                if i>=0:
                    matches.append(dict(id=x['id'],kind=kind,title=title,snippet=body[max(0,i-65):i+180]))
                    if len(matches)==50:return {'matches':matches}
    return {'matches':matches}

@router.post('/library')
async def library(q:Query):
    if not q.query.strip():return {'matches':[]}
    async with service_lock:
        return await asyncio.to_thread(search_library,a.DB,q.query.strip().lower())

@router.post('/assistant/{task}')
async def assistant(task:Literal['translate','ask','plan','check','summary','post'],q:Query):
    j=a.get('job',q.key,False) if q.key else None
    if j:body=docs.report(j,a.payload('job',q.key))
    elif q.key:body=a.payload('file',q.key).get('text','')
    else:body=q.query
    if not body.strip():raise Problem('Нет текста для анализа.')
    prompts={'translate':'Переведи приведённый текст на '+(q.value or 'русский')+'. Переводи только предоставленный фрагмент.',
      'ask':'Ответь по документу на вопрос: '+q.query,'plan':'Предложи 3–5 коротких шагов по задаче. Не выполняй их.',
      'check':'Сопоставь утверждения источников. Укажи противоречия и что нужно проверить. Отметь, если независимых подтверждений нет.',
      'summary':'Сделай краткое резюме документа на русском языке.','post':'Напиши короткий черновик публикации для сообщества по приведённым данным. Без вымышленных фактов.'}
    return dict(text=await a.ai.ask(prompts[task],body,400,task='documents'),truncated=len(body)>3200)

@router.get('/jobs/{key}/export/{ext}')
async def export(key:str,ext:Literal['xlsx','docx','pdf']):
    j=a.get('job',key)
    async with service_lock:b=await asyncio.to_thread(docs.export,j,a.payload('job',key),ext)
    return Response(b,media_type=docs.TYPES[ext],headers={'Content-Disposition':'attachment; filename=Mango-'+key+'.'+ext})
@router.post('/jobs/{key}/pin')
async def pin(key:str):
    j=a.get('job',key)
    if key in a.workers:raise Problem('Подождите завершения.')
    if not j.get('pinned') and a.db.execute("SELECT count(*) FROM items WHERE kind='job' AND json_extract(body,'$.pinned')=1").fetchone()[0]>=15:raise Problem('Сначала снимите одно из 15 закреплений.')
    j['pinned']=not j.get('pinned');a.save('job',j);return j
@router.post('/jobs/{key}/draft')
async def draft(key:str):
    j=a.get('job',key)
    return dict(text='Mango Web Agent\n'+docs.report(j,a.payload('job',key))[:3300])
backup_lock=asyncio.Lock()
@router.get('/backup')
async def backup(captures:bool=False):
    import backup7
    async with backup_lock:
        payload=await asyncio.to_thread(backup7.build,a.DB,captures)
    return Response(payload,media_type='application/zip',headers={'Content-Disposition':'attachment; filename=Mango-Backup.zip'})

@router.get('/health-panel')
async def health_panel():
    import pool4,recent6
    files,used=a.db.execute("SELECT count(*),coalesce(sum(length(raw)),0) FROM files").fetchone()
    return dict(files=files,used=used,captures=a.db.execute('SELECT count(*) FROM captures').fetchone()[0],
                free=shutil.disk_usage(ROOT).free,queued=len(gate.waiting),workers=len(a.workers),
                model=a.ai.ollama or a.ai.choice,available=a.ai.available,nodes=await pool4.status(),
                sources=[dict(name=name,**recent6.last_status.get(k,{})) for k,name in recent6.PROVIDERS.items()])

@router.get('/jobs/{key}/frame')
async def frame(key:str):
    tab=a.tabs.get(key)
    if not tab:raise Problem('Вкладка закрыта.')
    if tab.lock.locked():return a.screens.get(key,{})
    async with tab.lock:
        tab.streaming=True
        try:
            snap=await tab.snap()
            if a.tabs.get(key) is not tab:raise Problem('Вкладка закрыта.')
            a.screens[key]=snap
            return snap
        finally:tab.streaming=False
@router.post('/jobs/{key}/vision')
async def vision(key:str,q:Query):
    screen=a.screens.get(key)
    if not screen:raise Problem('Вкладка закрыта.')
    data=base64.b64decode(screen['image'])
    if q.value=='save':return store_file('Mango-'+key+'.jpg',data,'image/jpeg','',list(screen['viewport'].values()))
    async with service_lock:t=await asyncio.to_thread(docs.ocr,data)
    return dict(text=t)
@router.post('/jobs/{key}/verify')
async def verify(key:str,q:Query):
    a.get('job',key)
    d=a.payload('job',key)
    tab=a.tabs.get(key)
    if tab:
        async with tab.lock:d={'docs':[await tab.extract()]}
    lines=[line for doc in d.get('docs',[]) for line in doc['text'].splitlines()]
    value=q.value.strip().casefold()
    if not value:raise Problem('Введите фразу.')
    matches=[]
    for t in lines:
        i=t.casefold().find(value)
        if i>=0:matches.append(t[max(0,i-90):i+len(value)+190])
        if len(matches)==5:break
    return dict(matches=matches)

class Flow(BaseModel):
    name:str=Field(min_length=1,max_length=100)
    steps:list[dict]=Field(min_length=1,max_length=6)
def validate_flow(steps):
    if not 1<=len(steps)<=6:raise Problem('Нужно от одного до шести шагов.')
    for i,data in enumerate(steps):
        if not isinstance(data,dict) or data.get('mode') not in ('research','table','browser','fetch','search') or 'flow' in data:raise Problem('Выберите поддерживаемый тип шага.')
        try:
            cmd=a.Command(**data)
            if i==0 or cmd.q or cmd.urls:cmd.validate_task()
        except (ValidationError,ValueError):raise Problem('Проверьте параметры шага.')
@router.post('/flows')
async def save_flow(f:Flow):
    validate_flow(f.steps)
    if len(a.listing('flow'))>=90:raise Problem('Лимит 90 сценариев.')
    d=dict(id=a.uid(),**f.model_dump());a.save('flow',d);return d
@router.delete('/flows/{key}')
async def del_flow(key:str):
    a.delete('flow',key);return {'ok':True}
@router.post('/jobs/{key}/record')
async def record(key:str,p:dict):
    j=a.get('job',key);ops=a.payload('job',key).get('recording',[])
    if not ops:raise Problem('Сначала выполните действие во вкладке.')
    return await save_flow(Flow(name=compact(p.get('name') or j['title'],90),steps=[dict(mode='browser',urls=j['config']['urls'],steps=j['config'].get('steps',[]),actions=ops)]))

async def replay(tab,ops):
    for op in ops:
        if op['kind'] in ('back','down','up'):
            await tab.act(op['kind']);continue
        opts=await tab.controls()
        choices=[x for x in opts if x['kind']==op['kind'] and x['label']==op.get('label')]
        if len(choices)!=1:raise Problem('Страница изменилась. Точное совпадение элемента не найдено.')
        await tab.act(op['kind'],choices[0]['id'],op.get('value',''))
async def flow(c,progress):
    stages=[];out={}
    for i,data in enumerate(c.flow):
        step=a.Command(**data)
        if i and not step.urls and step.mode!='search':
            step.urls=[s['url'] for s in out['sources'][:1 if step.mode=='browser' else step.limit]]
        step.validate_task()
        progress('Шаг '+str(i+1)+' из '+str(len(c.flow)))
        if step.mode=='browser':
            async with a.browser.slots:
                async with a.browser.page(step,a.profile(step)) as tab:
                    await tab.goto(step.urls[0])
                    for cmd in step.steps:await tab.act(*await tab.instruction(cmd,a.ai,step.ai))
                    await replay(tab,step.actions)
                    d=await tab.extract()
                    out={'docs':[d],'sources':[dict(title=d['title'],url=d['url'],summary=d['description'])]}
        else:out=await a.content(step,progress)
        stages.append(dict(mode=step.mode,urls=[s['url'] for s in out['sources']],answer=out.get('answer','')[:1600],rows=len(out.get('rows',[]))))
    out['stages']=stages;return out


async def discover(c):
    network=a.net.reader if c.mode=="search" else a.net
    if c.channel=='all':
        results=await asyncio.gather(*(search(network,c.model_copy(update={'channel':k})) for k in ('web','wiki','papers','news')),return_exceptions=True)
        seen=set();items=[]
        for n in range(c.limit):
            for group in results:
                if isinstance(group,list) and len(group)>n:
                    row=group[n];key=row['url'].split('?utm_')[0].rstrip('/')
                    if key not in seen:items.append(row);seen.add(key)
        if not items:raise Problem('Нет результатов из доступных источников.')
        return items[:c.limit]
    if c.channel not in ('images','video'):return await search(network,c)
    from urllib.parse import urlencode,quote
    media='image' if c.channel=='images' else 'movies'
    params={'q':'('+c.q+') AND mediatype:'+media,'fl[]':['identifier','title','description'],'rows':c.limit,'page':c.page+1,'output':'json'}
    try:
        res=await network.read('https://archive.org/advancedsearch.php?'+urlencode(params,doseq=True))
        items=json.loads(res['body'])['response']['docs']
        if items:
            filt=[v.strip().lower() for v in c.domains.split(',') if v.strip()]
            if '-archive.org' in filt or (any(not x.startswith('-') for x in filt) and 'archive.org' not in filt):raise Problem('Домен Archive.org исключён.')
            return [dict(title=compact(r.get('title') or r['identifier'],250),url='https://archive.org/details/'+quote(r['identifier'],safe=''),source='Internet Archive',summary=compact(re.sub('<[^>]*>',' ',str(r.get('description',''))),320)) for r in items]
    except (ValueError,KeyError,TypeError,Problem):pass
    fallback=await search(network,c.model_copy(update={'channel':'web','q':c.q+(' images' if media=='image' else ' video')}))
    for x in fallback:x['source']+=' · веб-страница'
    return fallback

def contains(out,goal):
    # A user-entered task name or model answer cannot prove a match.
    fields=(('title','text') if out.get('docs') else ('title','summary'))
    items=out.get('docs') or out.get('sources',[])
    return any(goal.casefold() in str(s.get(k,'')).casefold() for k in fields for s in items)

@router.post('/propose')
async def propose(q:Query):
    text=q.query.strip()
    if not text:raise Problem('Опишите задачу.')
    urls=list(dict.fromkeys(u.rstrip('.,;!?)]') for u in re.findall(r'https://[^\s<>«»]+',text)))
    for u in urls:restrict(u)
    if len(urls)>10:raise Problem('Укажите не более десяти ссылок.')
    topic=re.sub(r'https://\S+','',text).strip()[:600]
    table=bool(re.search(r'таблиц|цен[ыау]|csv|список|xlsx|compare prices|table',topic,re.I))
    read=bool(re.search(r'прочти|прочитай|извлеки|read|extract',topic,re.I))
    steps=[]
    if not urls:
        query=re.sub(r'^(?:найди|покажи|собери таблицу|найти|search for|find)\s+(?:по |про )?', '',topic,flags=re.I)
        steps.append(dict(mode='search',q=query or topic,limit=4,channel='all'))
    step=dict(mode='table' if table else 'fetch' if read or not topic else 'research',urls=urls)
    if step['mode']=='research':step.update(q=topic,ai=a.ai.available)
    steps.append(step)
    validate_flow(steps)
    return dict(name=compact(text,85),steps=steps)

@router.get('/studio/archive')
async def studio_archive():
    data=io.BytesIO()
    rows=prompts()
    with zipfile.ZipFile(data,'w',zipfile.ZIP_STORED) as out:
        for p in rows:
            p['images']=[]
            for f in a.listing('file'):
                if f['code']!=p['id']:continue
                path='images/'+p['id']+'/'+f['id']+'-'+f['name']
                out.writestr(path,raw(f['id']))
                p['images'].append(dict(path=path,sha256=f['sha256'],dims=f['dims']))
        out.writestr('prompts.json',json.dumps(rows,ensure_ascii=False,indent=2))
    return Response(data.getvalue(),media_type='application/zip',headers={'Content-Disposition':'attachment; filename=Mango-Studio.zip'})
