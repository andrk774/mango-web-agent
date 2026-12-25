"""Local task board. No URL providers, plugins, remote inference or code execution."""
import localai as ai, engine, sys, os
from pathlib import Path
import collections,json,re,threading,time,math
from project import check,guarded,atomic,dump,now,uid
from identity import filespace
from engine import available
from features import usage_mb
KINDS={'chat':'Ответь на вопрос','doc':'Кратко изложи документ, выдели факты','code':'Проверь код без его запуска'}
HELP=['Для связи откройте «Устройства», войдите через локальный Mango ID, разрешите домашнюю сеть и создайте QR.',
      'Для передачи файлов разрешите канал «Файлы» на ПК. Выберите файл до 4 МиБ и сравните SHA-256 на получателе.',
      'Буфер обмена передаётся только по кнопке. Канал «Буфер» открывается для каждого телефона отдельно.',
      'Для локальных моделей GGUF поместите файлы в GPU-Models и запустите Центр через Python с llama-cpp-python.',
      'Управление указкой работает на поле в разделе «Устройства». Перемещайте палец по панели телефона.',
      'Для примеров жестов, форм и состояний откройте Artex UI. Все примеры работают без сети.',
      'Для работы с документами добавьте UTF-8 файл в разделе «Документ», получите выдержки и сохраните результат.',
      'Код анализируется как текст. Для поиска символов, TODO и длинных строк выберите «Код».']
def words(s):
    return [w[:5] for w in re.findall(r'[\w-]+',s.casefold()) if len(w)>1 and w not in 'это как что где для так или при the and is на из по то'.split()]
def local(kind,q,body):
    if kind=='code':
        lines=body.splitlines()
        entries,notes=[],[]
        key=q.casefold().strip()
        for i,t in enumerate(lines,1):
            if re.match(r'^\s*(?:(?:async|export|public|private|static|pub)\s+)*(?:def|class|function|fn|fun|interface|struct|type)\s+\w+',t):
                entries.append(f'{i}  '+t.strip()[:100])
            if re.search(r'\b(TODO|FIXME|HACK)\b',t,re.I):notes.append(f'{i}  Пометка · '+t.strip()[:100])
            if len(t)>120:notes.append(f'{i}  Длинная строка · {len(t)}')
            if re.match(r'^(?: +\t|\t+ )',t):notes.append(f'{i}  Смешаны отступы')
        hits=[f'{i}  '+t.strip()[:110] for i,t in enumerate(lines,1) if key and key in t.casefold()]
        return f'{len(lines)} строк · {len(entries)} объявлений · {len(notes)} замечаний\n\n'+('\n'.join([f'Поиск · {len(hits)} совпадений',*hits[:15]])+'\n\n' if key else '')+'\n'.join(['Объявления',*entries[:24],'','Проверка стиля и пометок',*(notes[:24] or ['Замечаний по этим правилам нет.'])])
    src=body.strip() or '\n'.join(HELP)
    rows=[v.strip() for v in re.split(r'(?<=[.?!])\s+|\n+',src) if v.strip()]
    keys=set(words(q))
    tokens=[set(words(t)) for t in rows]
    counts=collections.Counter(x for r in tokens for x in r)
    def rank(i):
        r=tokens[i]
        return (len(r & keys),sum(math.log(1+counts[x]) for x in sorted(r))/max(1,len(r))**.65)
    best=sorted(range(len(rows)),key=rank,reverse=True)
    if kind=='chat':
        hits=[i for i in best if keys & tokens[i]]
        if not hits:return 'Совпадений нет. Уточните ключевое слово или добавьте свой текст. Для свободного диалога выберите локальную GGUF.'
        return '\n\n'.join('• '+rows[i][:1000] for i in hits[:4])
    return f'{len(src)} знаков · {len(src.split())} слов\n\n'+'\n\n'.join(f'[{i+1}] '+rows[i][:1200] for i in sorted(best[:5]))
def profile(app):
    s=app.sync.profile
    if not s.active:return 'guest'
    check(s.info()['kind']=='local','Для автономной панели выйдите из внешнего профиля')
    return s.authorize()['id']
def path(app,ident):
    return guarded(filespace(app.p),'tasks-'+ident+'.json')
def rows(p):
    if not p.exists():return []
    check(p.stat().st_size<=4*1024**2)
    data=json.loads(p.read_bytes())
    check(type(data)==list and len(data)<=30)
    for r in data:
        check(type(r)==dict and all(isinstance(r.get(k),str) for k in ('id','kind','answer','name','backend','at')))
        check(r['kind'] in KINDS and re.fullmatch('[0-9a-f]{32}',r['id']) and len(r['answer'])<=16000)
        check(type(r.get('seconds')) in (float,int) and math.isfinite(r['seconds']) and
              (r.get('peak') is None or type(r['peak']) in (int,float) and math.isfinite(r['peak'])))
    dump(data)
    return data

def options(app):
    models=[]
    for i,m in enumerate(app.models):
        try:
            if m.is_file() and m.resolve()==m.absolute():
                models.append(dict(index=i,name=m.name,size=m.stat().st_size//1048576))
        except (OSError,RuntimeError):continue
    return models

def remember(sync,key,state):
    # Small, in-memory cancellation window for requests arriving out of order.
    sync.task_marks[key]=(time.monotonic(),state)
    while len(sync.task_marks)>256:sync.task_marks.pop(next(iter(sync.task_marks)))

def library(app,d):
    mem,ctx,layers=ai.policy(d)
    sync=app.sync
    with sync.guard:
        epoch,owner=sync.task_epoch,profile(app)
        check(d.get('epoch')==epoch and d.get('profile')==owner[:12],'Откройте Центр заново')
        if d.get('scan') is True and getattr(app,'ai_folder',False):
            folder=Path(__file__).resolve().parents[1]/'GPU-Models'
            with app.p.lock:
                check(not app.running and not getattr(app,'studyAsk',None),'Дождитесь окончания задачи')
                # Existing indices remain stable for prepared actions in other tabs.
                app.models=list(app.models)
                for p in ai.scan(folder):
                    if p not in app.models and len(app.models)<64:app.models.append(p)
    report=app.gpu.plan(mem,ctx,layers)
    try:
        example=json.loads(Path(__file__).with_name('qwen368.json').read_bytes())
        report['qwen']=ai.plan(example,report['ram'],mem,ctx,layers,app.gpu.snapshot()['cards'],
                               report['runtime'].get('detail')=='GPU + CPU')
    except (OSError,ValueError,KeyError,TypeError):report['qwen']=None
    with sync.guard:
        check(epoch==sync.task_epoch and owner==profile(app),'Сеанс изменился')
        return dict(**report,profile=owner[:12],epoch=epoch,scan=getattr(app,'ai_folder',False),
                    full=len(app.models)>=64)

def checksum(app,d):
    sync=app.sync
    with sync.guard:
        owner=profile(app);epoch=sync.task_epoch
        check(d.get('epoch')==epoch and d.get('profile')==owner[:12],'Сеанс изменился')
        i=d['model'];key=d['id']
        check(isinstance(key,str) and re.fullmatch('[0-9a-f]{32}',key))
        check(type(i)==int and 0<=i<len(app.models))
        p=app.models[i]
        check(p.name==d.get('name') and ai.ident(ai.stamp(p))==d.get('stamp'),'Файл изменился')
        check((owner,key) not in sync.task_marks,'Проверка отменена')
        stop=threading.Event()
        state=dict(id='',owner=owner,job=key,action='SHA-256',last=p.name,stop=stop)
        with app.p.lock:
            check(not app.running and not getattr(app,'studyAsk',None),'Сначала завершите обработку')
            app.running=state
    try:
        out=ai.verify(p,stop,d.get('expected',''),force=True)
        with sync.guard:
            check(epoch==sync.task_epoch and owner==profile(app) and not stop.is_set(),'Проверка остановлена')
            remember(sync,(owner,key),'done')
            return out
    finally:
        with app.p.lock:
            if app.running is state:app.running=None

def command(app,d):
    act=d['action']
    if act=='library':return library(app,d)
    if act=='hash':return checksum(app,d)
    if act=='metrics':
        total,free=ai.memory()
        sample=app.gpu.snapshot()
        with app.sync.guard:
            return dict(free=free//ai.MIB,total=total//ai.MIB,process=usage_mb(),cpu=app.gpu.cpu_load(),
                        worker=engine._current.copy(),cards=sample['cards'],hash=ai.progress(),
                        profile=profile(app)[:12],epoch=app.sync.task_epoch)
    sync=app.sync
    with sync.guard:
        owner=profile(app)
        epoch=sync.task_epoch
        if act=='info':
            history=[];warning=''
            if owner!='guest':
                try:history=rows(path(app,owner))
                except (OSError,ValueError,RecursionError,OverflowError):
                    warning='История недоступна. Файл оставлен без изменений. Новые ответы можно сохранить как текст.'
            return dict(models=options(app),history=history,profile=owner[:12],epoch=epoch,warning=warning)
        check(d.get('profile')==owner[:12] and d.get('epoch',epoch)==epoch,'Сеанс изменился. Обновите панель.')
        check(isinstance(d.get('id'),str) and re.fullmatch('[0-9a-f]{32}',d['id']))
        if act=='forget':
            check(owner!='guest')
            p=path(app,owner)
            atomic(p,dump([v for v in rows(p) if v['id']!=d['id']]))
            return {}
        k=(owner,d['id'])
        mark=sync.task_marks.get(k)
        if mark and time.monotonic()-mark[0]>180:
            del sync.task_marks[k];mark=None
        if act=='stop':
            if mark and mark[1]=='done':return dict(stopped=False)
            with app.p.lock:
                run=app.running
                if run and run.get('job')==d['id'] and run.get('owner')==owner:run['stop'].set()
            remember(sync,k,'cancel')
            return dict(stopped=True)
        check(act=='run')
        check(not mark,'Задание уже завершено или отменено')
        kind,body,model=d['kind'],d['body'],d['model']
        check(isinstance(d.get('question'),str) and isinstance(body,str))
        q=d['question'].strip()
        check(kind in KINDS and len(body)<=100000 and len(q)<=1600 and '\0' not in q+body,'Проверьте размер и кодировку UTF-8')
        (q+body).encode()
        check(q if kind=='chat' else body.strip(),'Заполните задание')
        check(type(model)==int and -1<=model<len(app.models),'Модель недоступна')
        budget,ctx,layers=ai.policy(d)
        tokens=d.get('tokens',260)
        check(type(tokens)==int and tokens in (128,260,512,1024) and (model==-1 or tokens+192<ctx),'Выберите меньше токенов ответа или увеличьте контекст')
        style=d.get('style','short')
        check(style in ('short','facts','guide'))
        stop=threading.Event()
        state=dict(id='',owner=owner,job=d['id'],action='Центр',last=KINDS[kind],stop=stop)
        with app.p.lock:
            check(not app.running,'Другая задача выполняется. Повторите позже.')
            app.running=state
    start=time.monotonic()
    try:
        name='Встроенный анализ';extra={}
        if model==-1:
            reply=local(kind,q,body)
            peak=usage_mb()
            backend='CPU'
        else:
            check(len(q+body)<=ctx*3,'Увеличьте контекст или сократите материал до '+str(ctx*3)+' знаков')
            m=app.models[model]
            check(m.name==d['name'] and m.resolve()==m.absolute() and m.is_file(),'Состав моделей изменился')
            name=m.name
            prompt=KINDS[kind]+'\n'+q+('\nДанные пользователя\n'+body if body else '')
            if style=='facts':prompt='Опирайся только на приложенный текст. Укажи, каких данных не хватает.\\n'+prompt
            if style=='guide':prompt='Дай пошаговое объяснение с коротким примером.\\n'+prompt
            entry=app.gpu.route(m.absolute(),prompt,stop,seconds=900 if m.stat().st_size>4*ai.MIB*1024 else 300,
                                limit=tokens,memory=budget,ctx=ctx,layers=layers,stamp=d.get('stamp',''))
            extra=dict(context=ctx,limitMiB=entry.get('limitMiB'),generated=entry.get('tokens',{}).get('completion_tokens'),
                       layers=entry.get('layers'),digest=entry.get('digest',''),style=style)
            reply,backend,peak=entry['body'],entry['backend'],entry['peakMiB']
        check(reply.strip(),'Нет результата от модели')
        result=dict(id=d['id'],kind=kind,answer=reply[:16000],name=name,backend=backend,peak=peak,at=now(),seconds=round(time.monotonic()-start,2),**extra)
        with sync.guard:
            check(not stop.is_set() and epoch==sync.task_epoch and profile(app)==owner,'Задание остановлено или профиль изменился')
            if d.get('save') is True and owner!='guest':
                try:
                    p=path(app,owner)
                    atomic(p,dump(([v for v in rows(p) if v['id']!=result['id']]+[result])[-30:]))
                except (OSError,ValueError,RecursionError,OverflowError):
                    result['warning']='Ответ готов. Записать историю не удалось. Сохраните ответ в файл.'
            remember(sync,k,'done')
        return result
    finally:
        with app.p.lock:
            if app.running is state:app.running=None
