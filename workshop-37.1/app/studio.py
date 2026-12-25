"""Studio 36.6. Only a selected immutable brief tree can cross a pairing."""
import json, re
from project import check, atomic, guarded, dump
from identity import filespace

def ident(s):
    return isinstance(s,str) and re.fullmatch('[a-f0-9]{32}',s)

def string(s,n):
    check(isinstance(s,str) and len(s)<=n and '\0' not in s)

def validate(rows):
    check(type(rows)==list and len(rows)<=500)
    seen={}
    for r in rows:
        check(type(r)==dict and set(r)==set('id root parent name goal notes kind cost unit features at done'.split()))
        i=r['id']
        check(ident(i) and i not in seen and ident(r['root']))
        if r['parent']:
            check(ident(r['parent']) and seen.get(r['parent'])==r['root'])
        else:
            check(r['root']==i and r['parent']=='')
        seen[i]=r['root']
        for k,n in [('name',120),('goal',500),('notes',3000)]:string(r[k],n)
        check(r['name'].strip() and r['unit'] in ('BYN','RUB','USD','EUR'))
        for k,n in [('kind',3),('at',8640000000000000),('cost',1000000000)]:
            check(type(r[k])==int and 0<=r[k]<=n)
        for k,n in [('features',6),('done',9)]:
            a=r[k]
            check(type(a)==list and len(a)<=n and all(type(t)==int and 0<=t<n for t in a) and len(set(a))==len(a))
    return rows

def validate_data(d):
    check(type(d)==dict and set(d)=={'rows','jobs','baseline'})
    validate(d['rows'])
    check(type(d['jobs'])==list and len(d['jobs'])<=400)
    for j in d['jobs']:
        check(type(j)==dict and set(j)=={'title','due','status','missing'})
        string(j['title'],200);string(j['due'],10);string(j['missing'],4000)
        check(type(j['status'])==int and j['status'] in range(5))
    check(type(d['baseline'])==list and len(d['baseline'])<=16)
    for c in d['baseline']:
        check(type(c)==dict and set(c)=={'name','driver'})
        string(c['name'],150);string(c['driver'],60)
    check(len(dump(d))<=2*1024**2,'Лимит данных Студии 2 МиБ')

def path(sync,p):
    check(p=='guest' or re.fullmatch('[a-f0-9]{32,64}',p))
    return guarded(filespace(sync.p),'studio366-'+p+'.json')

def read(sync,p):
    f=path(sync,p)
    if not f.exists():return dict(version=0,data=dict(rows=[],jobs=[],baseline=[]))
    obj=json.loads(f.read_bytes())
    validate_data(obj['data'])
    return obj

def write(sync,p,obj):
    validate_data(obj['data'])
    obj['version']+=1
    atomic(path(sync,p),dump(obj))
    return {'version':obj['version']}

def choices(sync,p):
    return list({r['root']:dict(root=r['root'],name=r['name']) for r in read(sync,p)['data']['rows']}.values())

def exchange(sync,p,dev,d):
    root=dev.get('studio')
    check(ident(root),'Обмен брифом отключён')
    obj=read(sync,p)
    all_rows=obj['data']['rows']
    view={r['id']:r for r in all_rows if r['root']==root}
    check(view,'Проект недоступен')
    new=[]
    for r in validate(d.get('rows',[])):
        check(r['root']==root and dev['role']=='edit','Для отправки нужна роль редактора и выбранный бриф')
        old=view.get(r['id'])
        if old:check(r==old,'Конфликт идентификаторов')
        else:
            check(r['parent'] in view)
            view[r['id']]=r
            new.append(r)
    if new:
        all_rows.extend(new)
        write(sync,p,obj)
    return dict(rows=list(view.values()))

def command(app,d):
    sync=app.sync
    with sync.guard:
        user=sync.profile.authorize() if sync.profile.active else None
        p=user['id'] if user else 'guest'
        if d['op']=='choices':return choices(sync,p) if user else []
        if d['op']=='read':
            return dict(profile=p,name=user['name'] if user else 'Гость',**read(sync,p))
        check(d.get('profile')==p,'Сменился Mango ID. Откройте Студию заново.')
        if d['op']=='forma':
            check(user,'Для черновика Forma войдите в Mango ID через Мастерскую')
            return sync.drafts.issue(p,'Forma')
        if d['op']=='gpu':return app.gpu.snapshot()
        check(d['op']=='save')
        obj=read(sync,p)
        check(obj['version']==d['version'],'Появились изменения. Экспортируйте текущий вариант и обновите страницу.')
        data=d['data']
        validate_data(data)
        rows=data['rows']
        check(rows[:len(obj['data']['rows'])]==obj['data']['rows'],'Изменять сохранённые версии нельзя')
        obj['data']=data
        return write(sync,p,obj)
