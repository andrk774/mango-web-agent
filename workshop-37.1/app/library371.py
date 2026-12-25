"""Profile-scoped local knowledge, mail and course state. Caller holds Sync.guard."""
import base64,datetime,hashlib,json,os,re,secrets,shutil,time
from pathlib import Path
from urllib.parse import unquote
from project import text,guarded,check,dump,atomic,uid,sha,now
from identity import filespace
import tasks367,academy365
from packets371 import read,plain,attachment,CATS,M
def storage(root):
    p=guarded(root,'library371.json')
    if p.exists():return json.loads(p.read_bytes())
    return dict(node=uid(),notes=[],log=[],mail=[],contacts=[],calendar=[],rules=[],rooms=[],devices=[],courses=[],cards=[])
def commit(root,db,event=''):
    if event:db['log']=[dict(at=now(),message=event)]+db['log'][:499]
    data=dump(db)
    check(len(data)<=40*M,'Локальное хранилище записей заполнено, предел 40 МиБ')
    atomic(guarded(root,'library371.json'),data)
def require(seq,k):
    v=next((x for x in seq if x['id']==k),None)
    check(v,'Запись отсутствует. Обновите страницу.')
    return v
def short(db):
    return dict(db,mail=[dict(m,files=[{k:v for k,v in f.items() if k!='data'} for f in m.get('files',[])]) for m in db['mail']])
def cleanpath(path):
    path=text(path,240).replace('\\','/')
    if not path.lower().endswith('.md'):path+='.md'
    parts=path.split('/')
    check(len(parts)<=20 and not re.search(r'[:*?"<>|\r\n\t]',path) and all(p and not p.startswith('.') and not p.endswith((' ','.')) and
          p.casefold() not in ('private','secrets','приватное','личное','node_modules','__pycache__','секреты') and
          not re.match(r'(?i)^(?:aux|con|nul|prn|com\d|lpt\d)(?:\.|$)',p) for p in parts),'Укажите обычный путь Markdown без скрытых и приватных папок')
    return path
def note(db,d):
    path=cleanpath(d['path']);body=d['body'].replace('\r\n','\n')
    check(0<len(body.strip()) and len(body)<=120000 and '\0' not in body,'Нужен текст до 120 000 знаков')
    prev=next((n for n in db['notes'] if n['path'].casefold()==path.casefold()),None)
    rev=sha(body.encode())
    if prev and prev['rev']==rev:return prev,False
    collision=bool(prev and prev['rev']!=d.get('base'))
    if collision:
        tag=rev[:12]
        path=path[:-3][:210]+' (копия '+tag+').md'
        other=next((n for n in db['notes'] if n['path'].casefold()==path.casefold()),None)
        if other and other['rev']==rev:return other,True
        if other:path=path[:-3]+'-'+uid()[:8]+'.md'
        prev=None
    if not prev:
        check(len(db['notes'])<2000,'В хранилище уже 2 000 заметок')
        prev=dict(id=uid(),path=path);db['notes'].insert(0,prev)
    prev.update(rev=rev,body=body,at=now())
    return prev,collision
def room(db,name):
    name=plain(name,70)
    if not name:return ''
    existing=next((r for r in db['rooms'] if r.casefold()==name.casefold()),None)
    if existing:return existing
    check(len(db['rooms'])<300)
    db['rooms'].append(name)
    return name
def categorize(db,m):
    content='\n'.join([m.get(k,'') for k in ('title','sender','body','room')]).casefold()
    return next((f['cat'] for f in db['rules'] if f['word'].casefold() in content),'Проекты' if m.get('room') else 'Личные')
def inbound(db,x):
    for prev in db['mail']:
        if prev.get('source')!=x['source']:continue
        if x.get('proof'):check(prev.get('proof')==x['proof'],'Изменилось содержимое пакета с тем же идентификатором')
        if x.get('origin'):check(all(prev.get(k)==x.get(k) for k in ('title','body')) and prev.get('room','').casefold()==x.get('room','').casefold(),'С тем же номером пришло другое письмо')
        return False
    check(len(db['mail'])<3000)
    m=dict(x,id=uid(),state='in',at=now(),seen=False,cat=categorize(db,x),room=room(db,x.get('room')))
    db['mail'].insert(0,m)
    return True
def packet(m):
    return dict(id=m['id'],sender=m['sender'],to=m['to'],title=m['title'],room=m['room'],body=m['body'],files=m['files'])
def accept(db,rows,selected):
    check(type(selected)==list and selected and all(type(i)==int and 0<=i<len(rows) for i in selected))
    count=0
    for i in sorted(set(selected)):
        x=rows[i]
        if x['kind']=='event':
            if not any(e['source']==x['source'] for e in db['calendar']):
                db['calendar'].append(dict(x,id=uid()));count+=1
        elif x['kind']=='receipt':
            m=require(db['mail'],x['ref'])
            check(not m.get('device') and m['state'] in ('out','sent') and sha(dump(packet(m)))==x['proof'],'Квитанция не совпала с исходящим сообщением')
            if m['state']=='out':m.update(state='sent',delivered=now());count+=1
        else:count+=int(inbound(db,x))
    return count
def compose(db,d):
    cat=d.get('cat','Личные');check(cat in CATS)
    device=d.get('device','')
    if device:require(db['devices'],device)
    files=[]
    if d.get('file'):
        f=d['file'];files.append(attachment(f['name'],base64.b64decode(f['data'],validate=True)))
    if d.get('copyFiles'):
        old=require(db['mail'],d['copyFiles']);check(old['state']=='draft')
        files+=old['files']
    check(len(files)<=1 and (not device or not files),'На телефон отправляется текст. Для файлов используйте Mobile Bridge.')
    title=text(d['title'],200);body=text(d['body'],12000 if device else 120000)
    if device:check(len(title)<=150,'На телефон до 150 знаков в теме')
    fields=dict(title=title,body=body,files=files,room=room(db,d.get('room')),sender=text(d.get('sender') or 'Mango',160),
                to=plain(d.get('to')),device=device,cat=cat,at=now(),seen=True)
    check(len(db['mail'])<3000)
    if d.get('draft'):
        old=require(db['mail'],d['draft'])
        check(old['state']=='draft' and old['rev']==d.get('rev'),'Черновик изменился. Сохраните новую копию.')
        old.update(**fields,rev=uid());return old
    m=dict(**fields,id=uid(),state='draft',rev=uid());db['mail'].insert(0,m)
    return m
def exchange(app,a,d):
    check(a['rights'].get('mail') and type(d.get('generation'))==int and d['generation']==a['generation']['mail'],'Разрешите почту на ПК')
    user=tasks367.profile(app);check(user!='guest' and app.sync.enabled() and user==app.sync.deck.owner)
    root=filespace(app.p)/('hub37-'+sha(user.encode())[:32])
    check(root.resolve()==root and not root.is_symlink());root.mkdir(exist_ok=True,mode=0o700)
    secret=d['identity'];check(re.fullmatch('[0-9a-f]{64}',secret))
    device=sha(secret.encode())[:32]
    check(a.get('mailDevice',device)==device,'Устройство изменилось')
    a['mailDevice']=device
    batch=d.get('send');acks=d.get('ack')
    if d.get('probe') is not True:
        check(type(batch)==list and len(batch)<=12 and type(acks)==list and len(acks)<=100)
        check(all(type(k)==str and re.fullmatch('[0-9a-f]{32}',k) for k in acks))
        p=guarded(root,'library371.json')
        if not batch and not acks and p.exists():
            info=p.stat();stamp=(info.st_ino,info.st_mtime_ns,info.st_size)
            if a.get('emptyMail')==(stamp,d.get('node'),device):
                return dict(node=d['node'],ack=[],items=[])
    db=storage(root)
    found=next((v for v in db['devices'] if v['id']==device),None)
    changed=False
    if not found:
        check(len(db['devices'])<80)
        db['devices'].append(dict(id=device,label=a['label']));changed=True
    if d.get('probe') is True:
        if found and found['label']!=a['label']:
            found.update(label=a['label']);changed=True
        if changed:commit(root,db,'Подключена почта · '+a['label'])
        profile=app.sync.profile.info()
        return dict(node=db['node'],profile=user[:12],account=profile['name'],project=app.p.root.name)
    check(d.get('node')==db['node'],'Другой профиль на ПК')
    accepted=[]
    for req in batch:
        k=req['id'];check(re.fullmatch('[a-f0-9]{32}',k))
        msg=dict(source='phone-'+device+'-'+k,kind='mail',title=text(req['title'],150),body=text(req['body'],12000),
                 sender=a['label'],origin=device,room=plain(req.get('room'),70),files=[])
        changed=inbound(db,msg) or changed
        accepted.append(k)
    outgoing=[]
    for m in reversed(db['mail']):
        if m.get('device')!=device or m['state']!='out':continue
        if m['id'] in acks:
            m.update(state='sent',delivered=now());changed=True
        elif len(outgoing)<12:outgoing.append({k:m[k] for k in ('id','title','body','room','sender','at')})
    if changed:commit(root,db,'Обмен почтой · '+a['label'])
    if not outgoing:
        info=guarded(root,'library371.json').stat()
        a['emptyMail']=((info.st_ino,info.st_mtime_ns,info.st_size),db['node'],device)
    return dict(node=db['node'],ack=accepted,items=outgoing)

def command(h,d):
    op=d['op'];root=h.root
    if op=='preview':return read(d)
    if op.startswith('media'):return media(h,d)
    if op in ('state','changed'):
        p=guarded(root,'library371.json')
        stamp='empty'
        if p.is_file():
            info=p.stat();stamp=f'{info.st_ino}-{info.st_mtime_ns}-{info.st_size}'
        if op=='changed':return dict(changed=stamp!=d.get('stamp'))
        return dict(short(storage(root)),stamp=stamp)
    db=storage(root);event='';result={}
    if op=='note':
        n,conflict=note(db,d);result=dict(id=n['id'],conflict=conflict)
        event=('Сохранена вторая версия · ' if conflict else 'Заметка · ')+n['path']
    elif op=='vault':
        check(0<len(d['items'])<=500 and len(dump(d))<=12*M)
        total=conflicts=0
        before={n['path']:n['rev'] for n in db['notes']}
        for entry in d['items']:
            entry.pop('base',None)
            n,conflict=note(db,entry)
            if n['path'] not in before:total+=1;conflicts+=int(conflict);before[n['path']]=n['rev']
        event=f'Импорт Markdown · новых {total}, параллельных версий {conflicts}'
        result=dict(message=event)
    elif op=='import':
        count=accept(db,read(d),d['selected'])
        event=f'Импорт · принято {count}';result=dict(message=event,count=count)
    elif op=='submit':
        # Keep the draft and its envelope in the same atomic write. Retries never need a second draft.
        nonce=d['nonce'];check(type(nonce)==str and re.fullmatch('[0-9a-f]{32}',nonce))
        known=next((m for m in db['mail'] if m.get('nonce')==nonce),None)
        digest=sha(dump(d))
        if known:
            check(known['requestHash']==digest,'Изменён текст повторного запроса')
            return dict(id=known['id'])
        if d.get('requireConnected'):
            check(h.sync.enabled() and h.sync.deck.owner==h.user and any(
                a['device']==d['requireConnected'] and a['rights'].get('mail') and
                a.get('mailDevice')==d['device'] and time.monotonic()-a['last']<20
                for a in h.sync.deck.links.values()),'Телефон отключён. Проверьте разрешение почты.')
        m=compose(db,d);check(len(db['mail'])<3000,'Почтовый ящик заполнен')
        new=dict(m,id=uid(),state='out',at=now(),draftRev=m['rev'],nonce=nonce,requestHash=digest)
        db['mail'].insert(0,new);result=dict(id=new['id']);event='В исходящих · '+m['title']
    elif op=='draft':
        m=compose(db,d);result=dict(id=m['id'],rev=m['rev']);event='Черновик · '+m['title']
    elif op=='queue':
        m=require(db['mail'],d['id']);check(m['state']=='draft' and m['rev']==d['rev'],'Черновик изменён')
        if not d.get('again'):
            dup=next((v for v in db['mail'] if v.get('draftRev')==m['rev']),None)
            if dup:return dict(id=dup['id'],message='Эта версия уже поставлена в очередь')
        new=dict(m,id=uid(),state='out',at=now(),draftRev=m['rev'])
        check(len(db['mail'])<3000);db['mail'].insert(0,new);result=dict(id=new['id']);event='В исходящих · '+m['title']
    elif op=='dropDraft':
        m=require(db['mail'],d['id']);check(d.get('confirm') is True and m['state']=='draft' and d['rev']==m['rev'])
        db['mail'].remove(m);event='Удалён черновик'
    elif op=='export':
        ids=d['ids'];check(type(ids)==list and 0<len(ids)<=100)
        items=[]
        for k in dict.fromkeys(ids):
            m=require(db['mail'],k)
            if m['state']=='in' and m.get('ref'):
                items.append(dict(receipt=True,id=m['ref'],proof=m['proof']))
            else:
                check(m['state'] in ('out','sent') and not m.get('device'),'Телефон получает письма по защищённому каналу')
                items.append(packet(m))
        blob=dump(dict(format='MangoPost/1',items=items))
        check(len(blob)<=8*M,'Выберите для экспорта меньше писем')
        return blob
    elif op=='attachment':
        m=require(db['mail'],d['id']);i=d['index'];check(type(i)==int and 0<=i<len(m['files']))
        return m['files'][i]
    elif op=='mark':
        m=require(db['mail'],d['id']);check(m['state']=='in')
        if 'cat' in d:check(d['cat'] in CATS);m['cat']=d['cat']
        if 'seen' in d:check(type(d['seen'])==bool);m['seen']=d['seen']
    elif op=='room':room(db,text(d['name'],70))
    elif op=='contact':
        name=text(d['name'],100);address=text(d['address'],180)
        existing=next((x for x in db['contacts'] if x['address'].casefold()==address.casefold()),None)
        if existing:existing.update(name=name)
        else:db['contacts'].append(dict(id=uid(),name=name,address=address))
    elif op=='rule':
        check(d['cat'] in CATS and len(db['rules'])<100)
        db['rules'].insert(0,dict(id=uid(),word=text(d['word'],100),cat=d['cat']))
        if d.get('existing') is True:
            for m in db['mail']:
                if m['state']=='in' and db['rules'][0]['word'].casefold() in '\n'.join(m.get(k,'') for k in ('sender','title','room','body')).casefold():m['cat']=d['cat']
    elif op=='remove':
        check(d['list'] in ('rules','contacts','calendar') and d.get('confirm') is True)
        seq=db[d['list']];seq.remove(require(seq,d['id']))
    elif op=='event':
        date=datetime.datetime.fromisoformat(d['date'])
        db['calendar'].append(dict(id=uid(),date=date.strftime('%Y-%m-%d %H:%M'),title=text(d['title'],160),body=plain(d.get('body'),8000)))
    elif op=='course':
        check(len(db['courses'])<100)
        c=dict(id=uid(),name=text(d['name'],120),lessons=[]);db['courses'].insert(0,c);result=dict(id=c['id']);event='Курс · '+c['name']
    elif op=='reference':
        old=require(require(db['courses'],d['source'])['lessons'],d['original'])
        course=require(db['courses'],d['course'])
        key=old.get('blob',old['id'])
        file=guarded(root,key+'.media')
        check(len(course['lessons'])<200 and file.is_file() and file.stat().st_size==old['size'],'Проверьте доступность урока')
        item=dict(old,id=uid(),course=course['id'],blob=key,marks=[],position=int(old['kind']=='pdf'),done=False)
        course['lessons'].append(item)
        result=dict(id=item['id']);event='Добавлен материал из курса · '+item['name']
    elif op=='completion':
        lesson=require(require(db['courses'],d['course'])['lessons'],d['lesson'])
        check(type(d['done'])==bool)
        lesson['done']=d['done']
        event=('Завершён урок · ' if d['done'] else 'Возобновлён урок · ')+lesson['name']
    elif op in ('chapter','position','card','review','linkNote'):
        c=require(db['courses'],d['course']);lesson=require(c['lessons'],d['lesson'])
        pos=d['position'];check(type(pos)==int and (1 if lesson['kind']=='pdf' else 0)<=pos<=1000000)
        if op=='position':lesson['position']=pos
        elif op in ('linkNote','chapter'):
            check(len(lesson['marks'])<500)
            mark=dict(id=uid(),at=pos,title=text(d['title'],150))
            if op=='linkNote':
                n,_=note(db,dict(path='Курсы/'+mark['id'][:12]+'.md',body='# '+mark['title']+'\n\n'+text(d['body'],30000)+'\n\n#курс'))
                mark['note']=n['id'];event='Заметка к уроку · '+mark['title']
            lesson['marks'].append(mark)
        elif op=='card':
            check(len(db['cards'])<2500)
            card=dict(id=uid(),q=text(d['q'],1000),answer=text(d['answer'],1800),course=c['id'],lesson=lesson['id'],at=pos,level=0,due=0)
            db['cards'].insert(0,card);event='Карточка · '+c['name']
        else:
            card=require(db['cards'],d['id']);check(card['course']==c['id'] and card['lesson']==lesson['id'])
            check(card['due']==d['due'] and type(d['ok'])==bool,'Карточка уже обновлена')
            card['level']=min(card['level']+1,6) if d['ok'] else 0
            card['due']=int(time.time())+[600,86400,259200,604800,1209600,2592000,5184000][card['level']]
    elif op=='academy':
        c=require(db['courses'],d['course']);items=[a for a in db['cards'] if a['course']==c['id']]
        check(0<len(items)<=200,'Для колоды нужно от 1 до 200 карточек')
        cards=[]
        for a in items:
            opt=[dict(id=uid(),label=v) for v in ('Вспомнил','Нужно повторить')]
            cards.append(dict(id=uid(),prompt=a['q'],options=opt,correct=[],note=a['answer']))
        k=uid();deck=dict(id=k,name=c['name'][:100],parent='',root=k,cards=cards)
        academy365.update(h.sync,{'id':h.user},dict(data=dict(decks=[deck],tries=[])))
        event='Создана колода в Академии · '+c['name']
    else:raise ValueError('Такой операции нет')
    commit(root,db,event)
    return result

TYPES={'pdf':'application/pdf','mp4':'video/mp4','webm':'video/webm','m4v':'video/mp4','ogv':'video/ogg'}
def media(h,d):
    if not hasattr(h,'localUploads'):h.localUploads={};h.localTickets={}
    root=h.root;op=d['op'];uploads=h.localUploads
    if op=='mediaStart':
        db=storage(root);c=require(db['courses'],d['course'])
        name=text(d['name'],180);kind=name.rsplit('.',1)[-1].lower()
        n=d['size'];check(type(n)==int and kind in TYPES and 0<n<=(64*M if kind=='pdf' else 4*1024*M),'Видео до 4 ГиБ или PDF до 64 МиБ')
        check(len(uploads)<4 and len(c['lessons'])<200)
        check(shutil.disk_usage(root).free>n+16*M,'Недостаточно места')
        k=uid();p=guarded(root,k+'.part');p.touch(exist_ok=False)
        uploads[k]=dict(id=k,course=c['id'],name=name,size=n,kind=kind,marks=[],position=int(kind=='pdf'))
        # Compare during the existing chunk stream rather than re-reading gigabytes under the sync lock.
        matches={}
        for group in db['courses']:
            for item in group['lessons']:
                if item['size']==n and item['kind']==kind:
                    blob=item.get('blob',item['id'])
                    matches[blob]=item.get('digest')
        uploads[k]['pending']=(hashlib.sha256(),matches)
        return dict(id=k)
    if op=='mediaOpen':
        db=storage(root);lesson=require(require(db['courses'],d['course'])['lessons'],d['id'])
        blob=lesson.get('blob',lesson['id']);p=guarded(root,blob+'.media');check(p.is_file() and p.stat().st_size==lesson['size'],'Материал недоступен или изменён')
        if lesson['kind']=='pdf':return p.read_bytes()
        token=secrets.token_urlsafe(32)
        h.localTickets={k:v for k,v in list(h.localTickets.items())[-15:] if v[0]>time.monotonic()}
        h.localTickets[token]=(time.monotonic()+8*3600,blob,TYPES[lesson['kind']])
        return dict(url='/study-media/'+token)
    k=d['id'];check(k in uploads,'Загрузка закрыта')
    lesson=uploads[k];p=guarded(root,k+'.part')
    if op=='mediaCancel':
        p.unlink(missing_ok=True);del uploads[k];return {}
    if op=='mediaBlock':
        chunk=base64.b64decode(d['data'],validate=True)
        check(0<len(chunk)<=M and p.stat().st_size==d['offset'] and d['offset']+len(chunk)<=lesson['size'],'Неверный блок')
        with p.open('ab') as f:f.write(chunk)
        hasher,matches=lesson['pending']
        hasher.update(chunk)
        for blob in list(matches):
            try:
                other=guarded(root,blob+'.media')
                info=other.stat()
                stamp=info.st_ino,info.st_size,info.st_mtime_ns,info.st_ctime_ns
                prev=matches[blob]
                if isinstance(prev,tuple):
                    check(prev[1]==stamp)
                    prev=prev[0]
                with other.open('rb') as f:
                    f.seek(d['offset'])
                    check(info.st_size==lesson['size'] and f.read(len(chunk))==chunk)
                matches[blob]=(prev,stamp)
            except (ValueError,OSError):
                matches.pop(blob)
        return dict(offset=d['offset']+len(chunk))
    check(op=='mediaFinish' and p.stat().st_size==lesson['size'])
    with p.open('rb') as f:head=f.read(1024)
    check({'pdf':b'%PDF-' in head,'mp4':head[4:8]==b'ftyp','m4v':head[4:8]==b'ftyp','webm':head.startswith(b'\x1aE\xdf\xa3'),'ogv':head.startswith(b'OggS')}[lesson['kind']],'Формат не совпадает с расширением')
    db=storage(root);lessons=require(db['courses'],lesson['course'])['lessons']
    check(len(lessons)<200)
    hasher,matches=lesson['pending']
    record={key:value for key,value in lesson.items() if key!='pending'}
    record['digest']=hasher.hexdigest()
    lessons.append(record)
    for blob,(digest,stamp) in matches.items():
        try:
            info=guarded(root,blob+'.media').stat()
        except (ValueError,OSError):
            continue
        if (digest is None or digest==record['digest']) and stamp==(info.st_ino,info.st_size,info.st_mtime_ns,info.st_ctime_ns):
            record['blob']=blob
            commit(root,db,'Повторное использование · '+lesson['name'])
            del uploads[k]
            try:p.unlink(missing_ok=True)
            except OSError:return dict(id=k,reused=True,cleanup=False)
            return dict(id=k,reused=True)
    dest=guarded(root,k+'.media');check(not dest.exists());p.rename(dest)
    try:commit(root,db,'Урок · '+lesson['name'])
    except Exception:dest.rename(p);raise
    del uploads[k];return dict(id=k)
def close(h):
    for k in getattr(h,'localUploads',{}):
        try:guarded(h.root,k+'.part').unlink(missing_ok=True)
        except (OSError,ValueError):pass
    h.localTickets={};h.localUploads={}
def stream(handler):
    app=handler.server.app;token=handler.path.split('/')[-1]
    try:
        check(handler.headers.get('Host')==handler.server.host and handler.headers.get('Sec-Fetch-Site','same-origin')=='same-origin')
        with app.sync.guard:
            h=app.hub37;check(h.valid())
            expires,k,kind=h.localTickets[token];check(expires>time.monotonic())
            file=guarded(h.root,k+'.media');length=file.stat().st_size
        value=handler.headers.get('Range');start=0;end=length-1
        if value:
            m=re.fullmatch(r'bytes=(\d*)-(\d*)',value)
            if not m or not any(m.groups()):return handler.reply(b'',code=416)
            if not m[1]:start=max(0,length-int(m[2]))
            else:
                start=int(m[1])
                if m[2]:end=min(end,int(m[2]))
            if start>end:return handler.reply(b'',code=416)
    except (KeyError,AttributeError,ValueError,OSError):return handler.reply(b'',code=403)
    with file.open('rb') as src:
        handler.send_response(206 if value else 200)
        for name,v in [('Content-Type',kind),('Content-Length',str(end-start+1)),('Accept-Ranges','bytes'),('Cache-Control','no-store'),('X-Content-Type-Options','nosniff'),('Cross-Origin-Resource-Policy','same-origin')]:handler.send_header(name,v)
        if value:handler.send_header('Content-Range',f'bytes {start}-{end}/{length}')
        handler.end_headers();src.seek(start)
        try:
            while src.tell()<=end and not h.closed and token in h.localTickets:
                buf=src.read(min(256*1024,end-src.tell()+1))
                if not buf:break
                handler.wfile.write(buf)
        except (OSError,ConnectionError):pass
