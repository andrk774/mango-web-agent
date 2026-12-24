"""Free creator analytics. Every metric is computed from the supplied rows."""
import csv,io,re,math,statistics,collections,asyncio,zipfile
from typing import Literal
from datetime import date
from lxml import etree
from fastapi import APIRouter,UploadFile,File,Form
from pydantic import BaseModel,Field,ConfigDict
import app as a
from net import Problem

router=APIRouter(prefix='/agent/api/creator')
HEAD={
 'id':'video id|content|контент|идентификатор видео|video|id|видео',
 'channel':'channel|канал|название канала|channel name',
 'title':'title|video title|название видео|название|заголовок|название ролика',
 'views':'views|просмотры|просмотров|view count|количество просмотров|engaged views|заинтересованные просмотры',
 'likes':'likes|лайки|отметки нравится|отметки "нравится"|отметки «нравится»',
 'comments':'comments|комментарии|comments added|добавленные комментарии|количество комментариев',
 'duration':'duration|продолжительность|длительность|duration seconds',
 'watch':'watch time (hours)|время просмотра (часы)|время просмотра (в часах)|время просмотра ч|часы просмотра',
 'avg':'average view duration|средняя продолжительность просмотра',
 'retention':'average percentage viewed (%)|средний процент просмотра (%)|средний процент просмотра|удержание|retention',
 'ctr':'impressions click-through rate (%)|ctr значков видео (%)|ctr для значков видео (%)|ctr (%)|ctr|показатель ctr (%)',
 'impressions':'impressions|показы|количество показов',
 'subs':'subscribers|подписчики|новые подписчики|subscribers gained',
 'published':'video publish time|время публикации видео|дата публикации видео|published|date|дата',
 'revenue':'your estimated revenue (usd)|расчетный доход (usd)|расчётный доход (usd)|revenue (usd)'}
STOP=set('this then that with into your from these about what they have some youtube shorts video или мой без под это как его она что чем для все где еще наш про при если так вот можно очень было только обзор видео ролик когда почему такой есть для меня and the are you for how not our but who was'.split())
def numeric(value,clock=False):
    if value is None:return None
    v=str(value).strip().replace('−','-')
    if not v or v in ('—','-','N/A'):return None
    if clock and ':' in v:
        parts=v.split(':')
        if 2<=len(parts)<=3 and all(k.isdigit() and len(k)<=5 for k in parts):
            return sum(int(x)*60**i for i,x in enumerate(reversed(parts)))
    v=re.sub(r'[\s%$]','',v)
    if ',' in v and '.' in v:
        v=v.replace(',','') if v.index(',')<v.index('.') else v.replace('.','')
    try:n=float(v.replace(',','.'))
    except ValueError:return None
    return n if math.isfinite(n) and abs(n)<1e14 else None
def parse_export(raw):
    if not raw.startswith(b'PK'):return parse(raw)
    # Read only small CSV entries in memory. YouTube exports include both totals and per-video tables.
    with zipfile.ZipFile(io.BytesIO(raw)) as archive:
        items=[x for x in archive.infolist() if x.filename.lower().endswith('.csv') and not x.is_dir()]
        if len(items)>20 or sum(x.file_size for x in items)>12000000:raise Problem('Выберите файл с таблицей по видео отдельно.')
        tables=[]
        for item in items:
            if item.file_size>4000000 or item.flag_bits&1:continue
            try:
                rows,skipped=parse(archive.read(item))
            except (Problem,csv.Error):continue
            if not rows:continue
            # Prefer the summary table over the daily chart (one row per video per day).
            names={r['id'] or r['title'] for r in rows}
            fields=sum(rows[0].get(k)!=None for k in ['ctr','watch','avg','subs','retention','impressions'])
            tables.append(((fields,len(names)/len(rows),len(names)),rows,skipped))
        if not tables:raise Problem('В архиве нет CSV с данными по роликам.')
        _,rows,skipped=max(tables,key=lambda t:t[0])
        return rows,skipped

def parse(data):
    try:text=data.decode('utf-8-sig')
    except UnicodeError:
        try:text=data.decode('cp1251')
        except UnicodeError:raise Problem('Сохраните CSV в кодировке UTF-8.')
    if '\x00' in text:raise Problem('Нужен распакованный файл CSV.')
    first=text.partition('\n')[0]
    delim=max((',',';','\t'),key=lambda c:first.count(c))
    reader=csv.reader(io.StringIO(text),delimiter=delim)
    names=[n.strip().lower() for n in next(reader,[])]
    fields={k:next((names.index(v) for v in options.split('|') if v in names),-1) for k,options in HEAD.items()}
    if fields['views']==-1 or fields['title']==fields['id']==-1:raise Problem('Нужна таблица по видео с названием или ID и столбцом просмотров.')
    out=[];skipped=0
    for i,values in enumerate(reader):
        if i>=5002:raise Problem('За один раз можно обработать до 5000 видео.')
        def get(k):
            ix=fields[k]
            return values[ix].strip() if 0<=ix<len(values) else ''
        title=get('title') or get('id')
        if not title or title.lower() in ('total','итого','всего','общий итог') or get('id').lower() in ('total','итого','всего'):continue
        row={k:get(k)[:220] if k in ('title','channel','published','id') else numeric(get(k),k in ('avg','duration')) for k in fields}
        if row['views'] is None or row['views']<0:skipped+=1;continue
        row.update(title=title[:220],channel=row['channel'] or 'Мой канал')
        out.append(row)
    if len(out)>5000:raise Problem('Сократите таблицу до 5000 видео.')
    return out,skipped

def words(text):
    return [w for w in re.findall(r'[\w-]{3,48}',text.lower()) if w not in STOP and not w.isnumeric()]
def total(rows,key):
    numbers=[r[key] for r in rows if r.get(key)!=None]
    return round(sum(numbers),3) if numbers else None
def audit(rows,skipped=0):
    if not rows:raise Problem('Нет видео с известным числом просмотров.')
    channels=collections.defaultdict(list)
    keywords=collections.defaultdict(list)
    for r in rows:
        channels[r['channel']].append(r)
        for w in dict.fromkeys(words(r['title'])):keywords[w].append(r['views'])
    if len(channels)>100:raise Problem('Разделите таблицу на группы до 100 каналов.')
    series=[]
    for name,group in channels.items():
        med=statistics.median(r['views'] for r in group)
        for r in group:
            views=r['views']
            r['ratio']=round(views/med,2) if med and len(group)>1 else None
            r['engagement']=round((r['likes']+r['comments'])*100/views,2) if views and r.get('likes')!=None and r.get('comments')!=None else None
            if r.get('avg') is None and r.get('watch')!=None and views:r['avg']=round(r['watch']*3600/views,2)
            if r.get('retention') is None and r.get('avg')!=None and r.get('duration'):r['retention']=round(r['avg']*100/r['duration'],1)
        series.append(dict(name=name,count=len(group),views=total(group,'views'),median=med))
    top=sorted(rows,key=lambda r:r['views'],reverse=True)
    impressions=[r for r in rows if r.get('impressions') and r.get('ctr')!=None]
    ctr=round(sum(r['ctr']*r['impressions'] for r in impressions)/sum(r['impressions'] for r in impressions),2) if impressions else None
    topics=sorted([dict(word=k,videos=len(v),views=sum(v),median=statistics.median(v)) for k,v in keywords.items()],
                  key=lambda t:(-t['videos'],-t['views'],t['word']))[:40]
    return dict(count=len(rows),views=total(rows,'views'),hours=total(rows,'watch'),subscriptions=total(rows,'subs'),ctr=ctr,
                outliers=sum((r['ratio'] or 0)>=2 for r in rows),channels=series,rows=top,topics=topics,skipped=skipped)

@router.post('/csv')
async def upload(file:UploadFile=File(...)):
    raw=await file.read(4000001)
    if len(raw)>4000000:raise Problem('Объём CSV должен быть до 4 МБ.')
    try:return await asyncio.to_thread(lambda:audit(*parse_export(raw)))
    except (csv.Error,zipfile.BadZipFile,ValueError,NotImplementedError,RuntimeError):raise Problem('Проверьте формат CSV или ZIP.')

def parse_feed(body):
    try:root=etree.fromstring(body,parser=etree.XMLParser(no_network=True,resolve_entities=False,load_dtd=False))
    except etree.XMLSyntaxError:raise Problem('Вместо ленты получен другой ответ.')
    rows=[]
    for x in root.findall('{*}entry')[:50]:
        stats=x.find('.//{*}statistics')
        views=numeric(stats.get('views')) if stats is not None else None
        if views is None:continue
        rows.append(dict(channel=x.findtext('{*}author/{*}name','Канал')[:120],id=x.findtext('{*}videoId','')[:20],
                         title=x.findtext('{*}title','')[:220],views=views,published=x.findtext('{*}published','')[:10]))
    return rows

class Channels(BaseModel):
    ids:list[str]=Field(min_length=1,max_length=5)

@router.post('/channels')
async def channels(p:Channels):
    if not all(re.fullmatch(r'UC[\w-]{22}',i,re.ASCII) for i in p.ids):raise Problem('Укажите ID каналов YouTube из 24 знаков, начиная с UC.')
    async def fetch(i):
        d=await a.net.read('https://www.youtube.com/feeds/videos.xml?channel_id='+i,origin_host='www.youtube.com')
        return parse_feed(d['body'])
    results=await asyncio.gather(*(fetch(i) for i in dict.fromkeys(p.ids)),return_exceptions=True)
    rows=[x for r in results if isinstance(r,list) for x in r]
    if not rows:raise Problem('Нет доступных данных ленты YouTube. Загрузите CSV из YouTube Studio.')
    return dict(**audit(rows),unavailable=[i for i,r in zip(dict.fromkeys(p.ids),results) if not isinstance(r,list) or not r])

class Draft(BaseModel):
    model_config=ConfigDict(extra='forbid',str_strip_whitespace=True)
    title:str=Field(min_length=1,max_length=180)
    body:str=Field('',max_length=12000)
    tags:str=Field('',max_length=500)
    day:date|None=None
    platform:Literal['YouTube','Shorts','TikTok','Instagram','SocialNet']='YouTube'
    state:Literal['idea','draft','ready']='draft'

@router.get('/drafts')
async def drafts():return a.listing('video-plan')
@router.post('/drafts')
async def add(p:Draft):
    if len(a.listing('video-plan'))>=75:raise Problem('План заполнен. Скачайте и удалите ненужные черновики.')
    item=dict(id=a.uid(),updated=a.now(),**p.model_dump(mode='json'));a.save('video-plan',item);return item
@router.post('/drafts/{key}')
async def update(key:str,p:Draft):
    a.get('video-plan',key)
    item=dict(id=key,updated=a.now(),**p.model_dump(mode='json'));a.save('video-plan',item);return item
@router.delete('/drafts/{key}')
async def remove(key:str):
    a.get('video-plan',key);a.delete('video-plan',key);return dict(ok=True)

