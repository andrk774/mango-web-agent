"""Public-page automation, source reports, run events and collection jobs."""
import asyncio, base64, copy, hashlib, json, os, re, time, math
from datetime import date,datetime,timezone
from collections import OrderedDict,Counter
from typing import Literal
from urllib.parse import urlsplit
from fastapi import APIRouter,HTTPException,Response,Query,Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel,ConfigDict,Field,model_validator
from net import compact,Problem,address,norm
from browser import DEMO
import app as a
import extensions as ext

router=APIRouter(prefix='/agent/api')
cache=OrderedDict()
def init():
    cache.clear()
    a.db.executescript("""
    CREATE TABLE IF NOT EXISTS captures(job TEXT,step INTEGER,meta TEXT,image BLOB,html TEXT,PRIMARY KEY(job,step));
    CREATE TRIGGER IF NOT EXISTS clean_steps AFTER DELETE ON items WHEN OLD.kind='job'
    BEGIN DELETE FROM captures WHERE job=OLD.id; END;
    """)
    for d in a.listing('dataset'):
        if d.get('pending'):
            d.pop('pending',None);d['status']='interrupted';a.save('dataset',d)

def validate(c):
    if c.navigate and (c.mode!='agent' or not c.goal):raise Problem('Для переходов по сайту укажите искомую фразу.')
    if c.event_hook and not os.environ.get('MANGO_EVENT_URL'):raise Problem('Адрес уведомлений не настроен.')
    if c.mode=='agent' and c.q and re.search(r'\b(password|secret|token)\b|парол|api.key',c.q,re.I):raise Problem('Только публичные запросы без конфиденциальной информации.')
    if c.mode=='dataset':
        d=a.get('dataset',c.dataset_id)
        if d.get('pending'):raise Problem('Набор уже обновляется.')
    if c.mode=='agent' and (not c.urls or not (c.steps or c.q)):raise Problem('Нужны адрес и цель или команды.')
    if c.mode=='agent' and len(c.steps)>c.max_steps:raise Problem('Число команд превышает лимит.')
    if c.prior:
        j=a.get('job',c.prior)
        if c.mode!='deep' or j['mode'] not in ('deep','research') or j['state']!='done':raise Problem('Выберите завершённое исследование.')
    if c.output_schema:
        if c.mode not in ('agent','fetch','research','table','deep'):raise Problem('Схема требует чтения страниц.')
        validate_schema(c.output_schema)
    if c.if_none_match or c.if_modified_since:
        if c.mode!='fetch' or len(c.urls)!=1:raise Problem('Условный запрос работает с одним адресом.')
        if any(re.search(r'[^\x20-\x7e]',v) for v in (c.if_none_match,c.if_modified_since)):raise Problem('Некорректный заголовок.')
    if c.location and not re.fullmatch('[A-Za-z]{2}',c.location):raise Problem('Укажите двухбуквенный код страны.')
    if c.year and c.year_max and c.year>c.year_max:raise Problem('Проверьте годы публикации.')
    if c.after or c.before:
        try:
            for v in (c.after,c.before):
                if v and date.fromisoformat(v).isoformat()!=v:raise ValueError
        except ValueError:raise Problem('Укажите даты в формате ГГГГ-ММ-ДД.')
        if c.after and c.before and c.after>c.before:raise Problem('Начало периода позже окончания.')
    if sum([bool(c.days),bool(c.after or c.before),bool(c.recency)])>1:raise Problem('Выберите один способ задания периода.')
    if c.channel=='papers' and (c.recency or c.after or c.before or c.days):raise Problem('Для Crossref укажите годы публикации.')
    if (c.after or c.before or c.recency) and c.channel not in ('news','web'):raise Problem('Период доступен для веб-поиска и новостей.')
    if c.recency and c.channel!='news':raise Problem('Точность до минут доступна для новостей.')
    if c.page and c.channel not in ('web','news','papers','wiki','images','video'):raise Problem('Для страниц выберите отдельный источник.')

def highlights(text,question,n=4):
    words=set(re.findall(r'[\w-]{3,}',question.casefold()))
    if not words:return []
    scored=[]
    for i,line in enumerate(text.splitlines()):
        hits=[w for w in words if w in line.casefold()]
        if hits:
            offset=max(0,min(line.casefold().find(w) for w in hits)-110)
            scored.append((-len(hits),i,line[offset:offset+500]))
    return [s[2] for s in sorted(scored)[:n]]

async def fetch(url,c):
    ext.restrict(url)
    profile=a.profile(c)
    key=hashlib.sha256(a.dump([url,profile,c.lang,c.include,c.exclude,c.row,c.columns,c.format,c.node,a.net.allowed]).encode()).digest()
    use=c.ttl and not (c.visual or c.if_modified_since or c.if_none_match)
    now=time.monotonic()
    prev=cache.get(key)
    if use and prev and now-prev[0]<c.ttl:
        d=copy.deepcopy(prev[1]);d.update(cached=True,age=int(now-prev[0]))
    else:
        async with asyncio.timeout(c.timeout):
            if c.node:
                from browser import verify_content
                d=await a.pool4.fetch(url,c,profile,a.net.allowed)
                verify_content(d)
            else:d=await a.browser.fetch(url,c,profile)
        if use and len(a.dump(d).encode())<420000:
            cache[key]=(now,copy.deepcopy(d));cache.move_to_end(key)
            while len(cache)>40:cache.popitem(last=False)
        d['cached']=False
    if c.purpose:d['highlights']=highlights(d['text'],c.purpose)
    return d

def validate_schema(s,depth=0):
    if depth>5 or not isinstance(s,dict) or set(s)-{'type','properties','required','items','enum','nullable','minimum','maximum','minItems','maxItems','format','anyOf','propertyOrdering'}:
        raise Problem('Неподдерживаемая схема JSON.')
    t=s.get('type')
    if 'anyOf' in s:
        seq=s['anyOf']
        if not isinstance(seq,list) or not 1<=len(seq)<=8:raise Problem('Проверьте варианты anyOf.')
        for option in seq:validate_schema(option,depth+1)
        if not t and depth:return
    if t not in ('object','array','string','integer','number','boolean') or (not depth and t!='object'):raise Problem('Начните схему с объекта. Проверьте типы полей.')
    if t=='object':
        props=s.get('properties');req=s.get('required',[])
        if not isinstance(props,dict) or not 1<=len(props)<=35 or not isinstance(req,list) or any(not isinstance(k,str) or k not in props for k in req):raise Problem('Проверьте поля объекта.')
        for v in props.values():validate_schema(v,depth+1)
    if t=='array':validate_schema(s.get('items'),depth+1)
    for k in ['minimum','maximum','maxItems','minItems']:
        if k in s and type(s[k]) not in (int,float):raise Problem('Проверьте числовые пределы.')
    if 'enum' in s and (t!='string' or not isinstance(s['enum'],list)):raise Problem('Проверьте перечисление.')
    if 'format' in s and s['format'] not in ('date','date-time','time','duration'):raise Problem('Неизвестный формат поля.')

def shape(s,v):
    if v is None and s.get('nullable'):return None
    if 'anyOf' in s:
        for child in s['anyOf']:
            try:return shape(child,v)
            except ValueError:continue
        raise ValueError
    t=s['type']
    if t=='object':
        if not isinstance(v,dict):raise ValueError
        o={}
        for k,prop in s['properties'].items():
            try:o[k]=shape(prop,v.get(k))
            except (ValueError,TypeError):
                if k in s.get('required',[]):raise ValueError
        return o
    if t=='array':
        if not isinstance(v,list) or not s.get('minItems',0)<=len(v)<=s.get('maxItems',500):raise ValueError
        return [shape(s['items'],x) for x in v]
    if v is None:raise ValueError
    if t=='string':
        if not isinstance(v,str) or ('enum' in s and v not in s['enum']):raise ValueError
        fmt=s.get('format')
        if fmt=='date':date.fromisoformat(v)
        elif fmt=='time':datetime.fromisoformat('2000-01-01T'+v)
        elif fmt=='date-time':datetime.fromisoformat(v)
        elif fmt=='duration' and not re.fullmatch(r'P[0-9YMWDTHS.]+',v):raise ValueError
        return v
    if t=='boolean':
        if str(v).lower() not in ['true','false','да','нет']:raise ValueError
        return str(v).lower() in ['true','да']
    if type(v)==bool:raise ValueError
    x=float(v)
    if not math.isfinite(x) or x<s.get('minimum',x) or x>s.get('maximum',x) or t=='integer' and not x.is_integer():raise ValueError
    return int(x) if t=='integer' else x

async def structure(c,d):
    values={**d,**d.get('fields',{})}
    try:
        result=shape(c.output_schema,values)
        if result or not c.ai:return result
    except (ValueError,TypeError):pass
    if c.ai:
        raw=await a.ai.ask('Верни только JSON по схеме '+a.dump(c.output_schema)+' из буквальных данных страницы.',d['text'],460)
        try:
            obj=json.loads(raw[raw.index('{'):raw.rindex('}')+1])
            for k in c.output_schema['properties']:
                if k in values:obj[k]=values[k]
            return shape(c.output_schema,obj)
        except (TypeError,KeyError,ValueError):pass
    raise Problem('Нет обязательных данных для схемы. Проверьте поля и селекторы.')

async def capture(j,tab,what,url):
    pos=a.db.execute('SELECT count(*) FROM captures WHERE job=?',(j,)).fetchone()[0]
    if pos>=12: return False
    if a.db.execute('SELECT coalesce(sum(length(image)+length(html)),0) FROM captures').fetchone()[0]>96*1024**2:return False
    screen=await tab.snap()
    previous=tab.cmd
    tab.cmd=previous.model_copy(update={'format':'html'})
    try:doc=await tab.extract()
    finally:tab.cmd=previous
    meta={'index':pos,'action':what,'url':screen['url'] or url,'at':a.now()}
    a.db.execute('INSERT INTO captures VALUES(?,?,?,?,?)',(j,pos,a.dump(meta),base64.b64decode(screen['image']),doc.get('html','')))

async def automate(c,progress,ident):
    docs=[];warnings=[];log=[]
    for idx,url in enumerate(c.urls):
        progress('Страница '+str(idx+1)+' из '+str(len(c.urls)))
        try:
            async with a.browser.slots:
                async with a.browser.page(c,a.profile(c)) as tab:
                    await tab.goto(url)
                    if c.capture:await capture(ident,tab,'Открыть',url)
                    tasks=c.steps or [x.strip() for x in re.split(r'\n|;\s*|,?\s+(?:затем|потом|then)\s+',c.q) if re.match(r'^\s*(нажми|открой|кликни|перейди|введ|набери|вниз|вверх|open |type |fill |click |scroll )',x,re.I)]
                    if len(tasks)>c.max_steps:raise Problem('Число команд превышает лимит шагов.')
                    for n,task in enumerate(tasks):
                        progress('Действие '+str(n+1)+' из '+str(len(tasks)))
                        op=await tab.instruction(task,a.ai,c.ai and not c.strict)
                        await tab.act(*op)
                        log.append(task)
                        if c.capture:await capture(ident,tab,task,url)
                    if c.navigate:await navigate(tab,c,len(tasks),progress,log,ident)
                    doc=await tab.extract()
                    if c.strict and c.goal and not ext.contains({'docs':[doc]},c.goal):raise Problem('Ожидаемая фраза не найдена.')
                    docs.append(doc)
        except Exception as e:
            if c.strict:raise
            warnings.append(dict(url=url,message=a.human(e)))
    if not docs:raise Problem(warnings[0]['message'] if warnings else 'Нет данных.')
    out=dict(docs=docs,sources=[dict(title=d['title'],url=d['url'],summary=d['description']) for d in docs],log=log,warnings=warnings)
    if c.ai and c.q and not c.output_schema:
        progress('Модель анализирует результат')
        out['answer']=await a.ai.ask(c.q,a.clipdocs(docs))
    return out

async def research(c,progress):
    previous=a.payload('job',c.prior) if c.prior else {}
    sources=[];seen=set();limit=20 if c.depth=='max' else 10
    errors=[]
    def merge(items):
        for x in items:
            url=x['url']
            if url not in seen and len(sources)<limit:
                ext.restrict(url);seen.add(url);sources.append(x)
    merge([dict(url=u,title=u,source='URL') for u in c.urls])
    if not c.urls:
        progress('Поиск источников')
        queries=list(dict.fromkeys([c.q]+[t.strip() for t in re.split(r'[?\n;]',c.q) if len(t.strip())>6]))
        if c.depth=='max' and len(queries)==1:queries.extend([c.q+' обзор',c.q+' research'])
        groups=await asyncio.gather(*(ext.discover(c.model_copy(update={'q':x,'limit':10})) for x in queries[:3]),return_exceptions=True)
        for g in groups:
            if isinstance(g,list):merge(g)
            else:errors.append(dict(message=a.human(g)))
    prior_sources=previous.get('sources',[])
    if prior_sources and not c.urls and len(sources)>=limit:sources=sources[:limit-2];seen={x['url'] for x in sources}
    merge(prior_sources)
    evidence=[];docs=[];refs=[]
    for start in range(0,len(sources),5):
        batch=sources[start:start+5]
        progress('Исследование · '+str(start+len(batch))+' из '+str(len(sources)))
        pages=await asyncio.gather(*(fetch(x['url'],c) for x in batch),return_exceptions=True)
        for entry,page in zip(batch,pages):
            if isinstance(page,Exception):
                errors.append(dict(url=entry['url'],message=a.human(page)));continue
            quotes=highlights(page['text'],c.q,3) or [page['text'][:420]]
            if not quotes[0]:continue
            refs.append(dict(url=page['url'],title=page['title'],source=entry.get('source','URL'),summary=quotes[0]))
            evidence.append(dict(number=len(refs),url=page['url'],quotes=quotes))
            docs.append(page)
    if not refs:raise Problem('Не удалось прочитать источники исследования.')
    report='\n\n'.join('['+str(e['number'])+'] '+refs[e['number']-1]['title']+'\n'+'\n'.join(e['quotes']) for e in evidence)
    out=dict(prior=c.prior,depth=c.depth,evidence=evidence,report=report,sources=refs,docs=docs,warnings=errors)
    if c.ai:
        progress('Модель сопоставляет источники')
        prompt='Ответь по вопросу '+c.q+'. После каждого вывода укажи номера [1], [2] соответствующих источников. Не заполняй пробелы предположениями.'
        excerpts='\n'.join('['+str(e['number'])+'] '+e['quotes'][0][:max(100,3300//len(refs))] for e in evidence)
        if c.prior:excerpts+='\nКонтекст прошлого исследования:\n'+(previous.get('answer') or previous.get('report',''))[:500]
        try:out['answer']=await a.ai.ask(prompt,excerpts,470)
        except Problem as e:errors.append(dict(message=str(e)))
    return out


class DataColumn(BaseModel):
    model_config=ConfigDict(extra='forbid',str_strip_whitespace=True)
    name:str=Field(min_length=1,max_length=55)
    type:Literal['string','number','url','boolean','date']='string'
    selector:str=Field('@text',max_length=180,min_length=1)
    is_primary_key:bool=False
    is_unique:bool=False

class Spec(BaseModel):
    model_config=ConfigDict(extra='forbid',str_strip_whitespace=True)
    name:str=Field(min_length=1,max_length=90)
    description:str=Field('',max_length=600)
    row:str=Field('',max_length=180)
    columns:list[DataColumn]=Field(min_length=1,max_length=10)
    keep_when:str=''
    @model_validator(mode='after')
    def check(self):
        keys=[c for c in self.columns if c.is_primary_key]
        names={c.name for c in self.columns}
        if len(names)!=len(self.columns) or names&{'__proto__','prototype','constructor','URL'}:raise ValueError('Названия должны быть уникальными. URL зарезервировано для источника.')
        if len(keys)!=1 or keys[0].type=='boolean':raise ValueError('Выберите один ключ, кроме логического столбца.')
        if self.keep_when and not any(c.name==self.keep_when and c.type=='boolean' for c in self.columns):raise ValueError('Для фильтра выберите логический столбец.')
        return self

class Populate(BaseModel):
    model_config=ConfigDict(extra='forbid')
    target_rows:int=Field(25,ge=1,le=250)
    urls:list[str]=Field(default_factory=list,max_length=10)
    q:str=Field('',max_length=600)
    instruction:str=Field('',max_length=450)
    reset:bool=False
    preview:bool=False
class Create(Populate):
    spec:Spec
class Plan(BaseModel):
    prompt:str=Field(min_length=3,max_length=600)

@router.post('/datasets/plan')
async def plan(req:Plan):
    q=req.prompt
    cols=[DataColumn(name='Название',selector='@title',is_primary_key=True),DataColumn(name='Ссылка',type='url',selector='@url',is_unique=True),DataColumn(name='Описание',selector='@summary')]
    if re.search('новост|стат[ьи]|дат|publication|paper|date',q,re.I):cols.append(DataColumn(name='Дата',selector='@date',type='date'))
    if re.search('цен[аы]|стоимост|price',q,re.I):cols.append(DataColumn(name='Цена',type='number',selector='[itemprop=price],.price'))
    if re.search('компани|сайт|domain|compan',q,re.I):cols.append(DataColumn(name='Домен',selector='@host'))
    return Spec(name=compact(q,80),description=q,columns=cols)

def start_dataset(d,req):
    if d.get('pending'):raise Problem('Набор уже обновляется.')
    if d.get('proposal'): raise Problem('Сначала примите или отклоните подготовленную замену.')
    if sum(1 for x in a.listing('dataset') if x.get('pending'))>=3:raise Problem('Выполняются три обновления.')
    urls=req.urls or ([] if req.q or req.instruction else d['urls'])
    text=req.q or d.get('q','')
    if req.instruction:text=compact(text+' '+req.instruction,600)
    cmd=a.Command(mode='dataset',dataset_id=d['id'],q=text,urls=urls,name=d['spec']['name'],target_rows=req.target_rows,reset=req.reset)
    cmd.validate_task()
    job=a.persist_job(cmd)
    d['preview']=req.preview
    d.update(pending=job['id'],status='running',job=job['id']);a.save('dataset',d)
    return job
@router.post('/datasets')
async def create(req:Create):
    if len(a.listing('dataset'))>=40:raise Problem('Лимит 40 наборов.')
    d=dict(id=a.uid(),spec=req.spec.model_dump(),urls=req.urls,q=req.q or req.spec.description,created=a.now(),count=0)
    a.save('dataset',d)
    try:return start_dataset(d,req)
    except Exception:a.delete('dataset',d['id']);raise
@router.get('/datasets')
async def datasets():return {'items':a.listing('dataset')}
@router.get('/datasets/{sid}')
async def dataset(sid:str):return a.get('dataset',sid)
@router.get('/datasets/{sid}/rows')
async def rows(sid:str,offset:int=Query(0,ge=0),limit:int=Query(50,ge=1,le=250),q:str=Query('',max_length=120)):
    d=a.get('dataset',sid)
    rows=a.payload('dataset',sid).get('rows',[])
    if q:rows=[r for r in rows if any(q.casefold() in str(v).casefold() for v in r.values())]
    return dict(total=len(rows),rows=rows[offset:offset+limit],spec=d['spec'],offset=offset)
@router.post('/datasets/{sid}/populate')
async def populate(sid:str,req:Populate):return start_dataset(a.get('dataset',sid),req)
@router.delete('/datasets/{sid}')
async def remove(sid:str):
    d=a.get('dataset',sid)
    if d.get('pending'):raise Problem('Сначала остановите обновление.')
    a.delete('dataset',sid);return dict(ok=True)

def convert(v,t):
    if v is None or not str(v).strip():return None
    s=compact(str(v),900)
    try:
        if t=='url':return norm(s) or (s if s==DEMO else None)
        if t=='number':
            x=float(re.sub(r'[\s\u00a0]','',s).replace(',','.'))
            return x if math.isfinite(x) else None
        if t=='boolean':
            return {'true':True,'да':True,'1':True,'есть':True,'yes':True,'false':False,'нет':False,'0':False,'no':False}.get(s.casefold())
        if t=='date':return date.fromisoformat(s[:10]).isoformat()
        return s
    except ValueError:return None

async def collect(c,progress):
    d=a.get('dataset',c.dataset_id);spec=Spec(**d['spec'])
    previous=a.payload('dataset',d['id']).get('rows',[])
    output=[] if c.reset else list(previous)
    key=next(col.name for col in spec.columns if col.is_primary_key)
    unique={col.name:set() for col in spec.columns if col.is_primary_key or col.is_unique}
    for row in output:
        for k in unique:
            if row.get(k)!=None:unique[k].add(str(row[k]).casefold())
    selectors={col.name:(spec.row or 'body') if col.selector=='@text' else col.selector for col in spec.columns if not col.selector.startswith('@') or col.selector=='@text'}
    if spec.row and not selectors:selectors={'_present':spec.row}
    opts=c.model_copy(update={'mode':'fetch','row':spec.row,'columns':selectors,'limit':10})
    seen=set();sources=[];errors=[];rejected=0
    for i in range(1 if c.urls else 11):
        if len(output)>=c.target_rows:break
        progress('Поиск данных · '+str(len(output))+' из '+str(c.target_rows))
        try:links=c.urls or [x['url'] for x in await ext.discover(opts.model_copy(update={'page':i}))]
        except Problem as e:errors.append(dict(message=str(e)));break
        urls=[u for u in dict.fromkeys(links) if u not in seen]
        if not urls:break
        seen.update(urls)
        for offset in range(0,len(urls),3):
            if len(output)>=c.target_rows:break
            batch=urls[offset:offset+3]
            docs=await asyncio.gather(*(fetch(u,opts) for u in batch),return_exceptions=True)
            for url,doc in zip(batch,docs):
                if isinstance(doc,Exception):
                    errors.append(dict(url=url,message=a.human(doc)));continue
                sources.append(dict(url=doc['url'],title=doc['title']))
                data={'@title':doc['title'],'@url':doc['url'],'@host':urlsplit(doc['url']).hostname,'@summary':doc['description'] or doc['text'][:320],'@date':doc['published'],'@heading':doc['heading']}
                for values in (doc['rows'] if spec.row else [doc['fields']]):
                    if len(output)>=c.target_rows:break
                    row={col.name:convert(data.get(col.selector,values.get(col.name)),col.type) for col in spec.columns}
                    if row[key] is None or (spec.keep_when and row[spec.keep_when] is not True) or any(row[k]!=None and str(row[k]).casefold() in v for k,v in unique.items()):
                        rejected+=1;continue
                    for k,v in unique.items():
                        if row[k]!=None:v.add(str(row[k]).casefold())
                    row['URL']=doc['url'];output.append(row)
                progress('Собрано · '+str(len(output))+' из '+str(c.target_rows))
    if not sources and errors and len(output)<c.target_rows:raise Problem(errors[0]['message'])
    if not output:raise Problem('Нет подходящих строк. Проверьте источник и ключевое поле.')
    if len(output)<c.target_rows:errors.append({'message':'Источники исчерпаны. Получено '+str(len(output))+' из '+str(c.target_rows)+' строк.'})
    result = dict(rows=output,sources=sources,warnings=errors,dataset_id=c.dataset_id,discarded=rejected)
    if c.reset and previous and (d.get('preview') or errors):
        before = {str(x[key]).casefold() for x in previous}
        after = {str(x[key]).casefold() for x in output}
        result['preview'] = dict(before=len(previous), after=len(output), added=len(after-before),
                                 removed=len(before-after), warnings=len(errors), job=d['pending'])
        result['notice'] = 'Ожидает решения. Исходные строки сохранены.'
    return result

def finish_dataset(j,output=None):
    if j['mode']!='dataset':return
    d=a.get('dataset',j['config']['dataset_id'],False)
    if not d or d.get('pending')!=j['id']:return
    d.pop('pending');d.update(status=j['state'],updated=a.now())
    d.pop('preview',None)
    if j['state']=='done' and output:
        stored=a.payload('dataset',d['id'])
        if output.get('preview'):
            d.update(proposal=output['preview'],status='review')
            stored['candidate']=output['rows']
            a.save('dataset',d,stored)
        else:
            commit_rows(d,stored,output['rows'])
    else:a.save('dataset',d)

def commit_rows(d,stored,rows):
    prior=stored.get('rows',[])
    if prior!=rows and prior:
        stored['previous']=prior
        d['rollback']={'count':len(prior),'token':a.uid()}
    stored['rows']=rows
    d.update(count=len(rows),status='done',updated=a.now())
    a.save('dataset',d,stored)

class Decision(BaseModel):
    token:str=Field(min_length=1,max_length=40)
    action:Literal['accept','reject','rollback']

@router.post('/datasets/{sid}/decision')
async def decide(sid:str,req:Decision):
    d=a.get('dataset',sid)
    stored=a.payload('dataset',sid)
    if d.get('pending'):raise Problem('Дождитесь завершения обновления.')
    if req.action=='rollback':
        if d.get('proposal') or d.get('rollback',{}).get('token')!=req.token:
            raise Problem('Версия изменилась. Обновите список наборов.')
        commit_rows(d,stored,stored['previous'])
    else:
        if d.get('proposal',{}).get('job')!=req.token:
            raise Problem('Это предложение уже недоступно.')
        d.pop('proposal')
        candidate=stored.pop('candidate')
        commit_rows(d,stored,candidate if req.action=='accept' else stored['rows'])
    return d

class Edit(BaseModel):
    model_config=ConfigDict(extra='forbid')
    name:str|None=Field(None,max_length=100)
    cron:str|None=Field(None,max_length=60)
    zone:str|None=Field(None,max_length=80)
    purpose:str|None=Field(None,max_length=300)
    event_hook:bool|None=None
@router.get('/monitors/{key}')
async def monitor(key:str):return a.get('monitor',key)
@router.post('/monitors/{key}/edit')
async def edit_monitor(key:str,req:Edit):
    m=a.get('monitor',key)
    if m.get('running'):raise Problem('Дождитесь конца проверки.')
    config=a.Command(**{**m['config'],**req.model_dump(exclude_none=True)}).validate_task()
    m.update(name=config.name or config.q or config.urls[0],config=config.model_dump(),next=a.next_at(config.cron,config.zone))
    a.save('monitor',m);return m

class Batch(BaseModel):
    tasks:list[a.Command]=Field(min_length=1,max_length=10)
class Group(BaseModel):
    ids:list[str]=Field(min_length=1,max_length=40)
@router.post('/batch')
async def batch(req:Batch):
    if len(a.workers)+len(req.tasks)>15:raise Problem('Не хватает места в очереди.')
    for c in req.tasks:
        if c.mode in ('dataset','monitor','browser'):raise Problem('Выберите разовые задания без сохранения вкладок.')
        c.validate_task()
    return dict(ids=[a.persist_job(c)['id'] for c in req.tasks])
@router.post('/runs/get')
async def group(req:Group):return dict(jobs=[a.get('job',x) for x in req.ids])
@router.post('/runs/cancel')
async def cancel(req:Group):
    for x in req.ids:a.get('job',x)
    for x in req.ids:await a.cancel(x)
    return await group(req)
@router.get('/usage')
async def usage():
    modes,states=Counter(),Counter()
    for mode,state,n in a.db.execute("""SELECT json_extract(body,'$.mode'),json_extract(body,'$.state'),count(*)
            FROM items WHERE kind='job' GROUP BY 1,2"""):
        modes[mode]+=n
        states[state]+=n
    return dict(runs=sum(modes.values()),modes=dict(modes),states=dict(states),
                cached=len(cache),captures=a.db.execute('SELECT count(*) FROM captures').fetchone()[0],
                datasets=len(a.listing('dataset')),hook=bool(os.environ.get('MANGO_EVENT_URL')))
@router.get('/jobs/{key}/steps/{index}/{fmt}')
async def step(key:str,index:int,fmt:Literal['image','html']):
    a.get('job',key)
    row=a.db.execute('SELECT image,html FROM captures WHERE job=? AND step=?',(key,index)).fetchone()
    if not row:raise HTTPException(404,'Шаг не найден.')
    return Response(row[0] if fmt=='image' else row[1],media_type='image/jpeg' if fmt=='image' else 'text/plain')
def captures(key):
    return [json.loads(t[0]) for t in a.db.execute('SELECT meta FROM captures WHERE job=? ORDER BY step',(key,))]
@router.get('/jobs/{key}/events')
async def events(key:str,request:Request):
    a.get('job',key)
    async def stream():
        old=''
        for i in range(320):
            if request.app.state.stopping() or await request.is_disconnected():break
            j=a.get('job',key,False)
            if not j:break
            d={k:j.get(k) for k in ('id','state','message','percent')}
            done=j['state'] not in ('running','queued')
            if old!=d or i%20==0:
                yield 'event: '+('complete' if done else 'progress')+'\ndata: '+a.dump(d)+'\n\n'
                old=d
            if done:break
            await asyncio.sleep(.5)
    return StreamingResponse(stream(),media_type='text/event-stream',headers={'X-Accel-Buffering':'no'})

async def delivery(key):
    """Only the owner-configured fixed public HTTPS endpoint. No page content or identifiers from accounts."""
    from net import check_dns
    j=a.get('job',key,False)
    if not j or not j['config'].get('event_hook'):return
    try:
        url=address(os.environ.get('MANGO_EVENT_URL',''))
        ext.restrict(url)
        if urlsplit(url).query:raise Problem('URL с параметрами не поддерживается.')
        await check_dns(urlsplit(url).hostname)
        data={k:j.get(k) for k in ('id','state','mode','monitor','finished')}
        data['changed']=a.payload('job',key).get('comparison')=='Есть изменения'
        async with a.net.http.post(url,json=data,allow_redirects=False,timeout=10) as res:
            status='ok' if 200<=res.status<300 else 'failed'
    except Exception:status='failed'
    row=a.get('job',key,False)
    if row:row['delivery']=status;a.save('job',row)


async def navigate(tab,c,n,progress,log,job_id):
    """Goal-directed reading of same-host links or disclosure controls."""
    seen=set()
    def words(text):return {w[:6] for w in re.findall(r'[\w-]{3,}',text.casefold())}
    target=words(c.q+' '+c.goal)
    for i in range(n,c.max_steps):
        doc=await tab.extract()
        if ext.contains({'docs':[doc]},c.goal):return
        choices=[]
        for x in await tab.controls():
            if x['kind']!='click' or not x.get('reading'):continue
            key=(doc['url'],x['label'])
            if key in seen:continue
            choices.append((len(target & words(x['label'])),x))
        if not choices:break
        choices.sort(key=lambda v:-v[0])
        best=choices[0][1] if choices[0][0] and (len(choices)==1 or choices[0][0]>choices[1][0]) else None
        if best is None and c.ai and not c.strict:
            candidates='\n'.join(x['id']+' '+x['label'] for _,x in choices[:35])
            result=await a.ai.ask('Найди переход для чтения по теме '+c.q+' с целью найти '+c.goal+'. Ответь только номером элемента или -1.',candidates,10)
            best=next((x for _,x in choices[:35] if x['id']==result.strip()),None)
        if not best:break
        progress('Переход по теме · '+str(i+1)+' из '+str(c.max_steps))
        seen.add((doc['url'],best['label']))
        await tab.act('click',best['id'])
        log.append(best['label'])
        if c.capture:await capture(job_id,tab,best['label'],doc['url'])

