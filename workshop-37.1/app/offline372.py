"""Offline library, protected duplicate review, local search and data packs for the owner."""
import base64
import collections
import hashlib
import json
import math
import os
import re
import shutil
import stat
import subprocess
import sys
import threading
from pathlib import Path

import atlas372
import depot372 as depot
import library371
import office37
from project import atomic, check, dump, guarded, now, safe, sha, text, uid

M = 1024*1024
PROTECTED = re.compile(r'(?i)(models?|модел|archive|архив|backup|резерв|project|проект|копия проекта|исходник|\.bak\b|\.gguf\b|\.zip\b|\.rar\b|\.7z\b|\.tar\b|\.safetensors\b|\.onnx\b|\.ckpt\b|checkpoint|\.git\b|node_modules|private|секрет|личное|windowsapps|appdata|system volume information|windows|program files)')
MARKERS = {'.git','.svn','.hg','pyproject.toml','package.json','cargo.toml','go.mod','pom.xml','.idea','.vscode','build.gradle','cmakelists.txt','setup.py','requirements.txt','library371.json'}
STATES = ['Без совпадений','Точная копия','Разные версии','Защищён','Ошибка проверки']


def subdir(root, name):
    p = root/name
    check(p.resolve()==p and not p.is_symlink() and not getattr(p,'is_junction',lambda:False)())
    p.mkdir(exist_ok=True,mode=0o700)
    return p


def stamp(p):
    s = p.lstat()
    check(stat.S_ISREG(s.st_mode) and s.st_nlink==1 and not getattr(s,'st_file_attributes',0)&0x400)
    return [s.st_dev,s.st_ino,s.st_size,s.st_mtime_ns,s.st_ctime_ns]


def identified(root,row):
    p = guarded(root,row['path'])
    check(stamp(p)==row['stamp'],'Файл изменился. Повторите проверку.')
    return p


def digest(p,running):
    h = hashlib.sha256()
    with p.open('rb') as f:
        while block:=f.read(M):
            check(running(),'Проверка остановлена')
            h.update(block)
    return h.hexdigest()


def equal(a,b,running):
    with a.open('rb') as f,b.open('rb') as g:
        while True:
            check(running(),'Проверка остановлена')
            part = f.read(M)
            if part != g.read(M):
                return False
            if not part:
                return True


def project(folder):
    return any(p.name.casefold() in MARKERS or p.suffix.lower() in ('.sln','.csproj','.blend','.uproject') for p in folder.iterdir())


def move(src,dest):
    check(not dest.exists() and not dest.is_symlink(), 'Имя уже занято')
    if sys.platform=='win32':
        src.rename(dest)
    else:
        os.link(src,dest,follow_symlinks=False)
        src.unlink()


def synonyms():
    sets = ('автомобиль авто машина транспорт car', 'гпу gpu видеокарта видеопамять vram',
            'озу ram память', 'процессор cpu', 'обучение урок курс лекция учебник',
            'backup копия резервирование бэкап', 'смартфон телефон android', 'карта атлас география map',
            'нейросеть модель ии llm ai qwen', 'энергия электричество питание аккумулятор батарея',
            'вода питьевой водоснабжение', 'ориентирование маршрут навигация компас')
    return {stem(word):str(i) for i,s in enumerate(sets) for word in s.split()}


def stem(word):
    return re.sub('(иями|ами|ями|ого|ему|ому|ыми|ий|ый|ая|ое|ые|ой|ов|ам|ах|ям|ях|ию|ия|ие|ей|ы|а|у|и|е|я|ю|ом|ой)$','',word) if len(word)>4 else word


CONCEPT = synonyms()


def words(value):
    return [stem(w) for w in re.findall(r'[\w-]{2,}',value.lower().replace('ё','е')) if w not in ('как','это','для','по','что','на','из','или','при','где')]


def score(q,sources):
    """BM25 with a small bilingual concept dictionary, plus exact-phrase boosting."""
    keys = set(words(q))
    concepts = {CONCEPT[k] for k in keys if k in CONCEPT}
    freq = collections.Counter()
    docs = []
    for item in sources:
        body = item.pop('text','')
        content = item['title']+'\n'+body
        tokens = words(content[:120000])
        terms = collections.Counter(tokens)
        hits = keys.intersection(terms)
        related = [k for k in terms if k not in keys and CONCEPT.get(k) in concepts]
        literal = q.casefold() in content.casefold()
        if not (hits or related or literal):
            continue
        freq.update(hits)
        spot = next((m.start() for m in re.finditer(r'[\w-]+',body.lower().replace('ё','е')) if stem(m[0]) in hits or stem(m[0]) in related),0)
        item['snippet'] = body[max(0,spot-100):spot+340]
        docs.append((item,{k:terms[k] for k in hits},len(tokens),len(related),literal))
    out = []
    for item,terms,count,related,literal in docs:
        weight = sum(math.log(1+(len(sources)-freq[k]+.5)/(freq[k]+.5))*v*2.2/(v+1.2*(.25+.75*count/350)) for k,v in terms.items())
        out.append(dict(item,score=round(weight+.6*min(3,related)+4*literal,3)))
    return sorted(out,key=lambda x:-x['score'])[:40]


def readtext(path,kind):
    if kind in ('txt','md','csv'):
        with path.open('rb') as f:
            return f.read(512*1024).decode('utf-8-sig','replace')
    if kind in ('docx','pptx','xlsx'):
        check(path.stat().st_size<=8*M,'Документ превышает 8 МиБ')
        rows,_=office37.process(path.read_bytes(),kind,{})
        return '\n'.join(r['value'] for r in rows)[:200000]
    return ''


class Shelf:
    def __init__(self,h):
        self.h = h
        self.home = subdir(h.root,'Library')
        self.roots = {'library':self.home}
        other = os.environ.get('MANGO_SHELF')
        if other and getattr(h.app,'collection_owner',h.user)==h.user:
            h.app.collection_owner=h.user
            other = Path(other).absolute()
            check(other.is_dir() and other.resolve()==other and other.parent!=other and
                  not self.home.is_relative_to(other) and not other.is_relative_to(self.home)
                  and not str(other).startswith(('//','\\\\')), 'Выберите отдельную локальную папку с материалами')
            self.roots['folder'] = other
        self.logfile = guarded(h.root,'catalog372.json')
        self.meta = json.loads(self.logfile.read_bytes()) if self.logfile.exists() else dict(events=[],vault={},pins=[])
        self.lock = threading.RLock()
        self.stop = threading.Event()
        self.shutdown = threading.Event()
        self.watch = False
        self.running = False
        self.error = ''
        self.checked = 0
        self.skipped = 0
        self.rows = {}
        self.revision = 0
        self.last = ''
        self.timer = None
        self.again = False
        self.cache = {}
        self.rank_stop = threading.Event()
        self.ranking = dict(status='idle')

    def close(self):
        self.rank_stop.set()
        self.shutdown.set()
        self.stop.set()

    def active(self):
        return not self.shutdown.is_set() and self.h.valid()

    def scanning(self):
        return self.active() and not self.stop.is_set()

    def event(self,msg):
        self.meta['events'] = [dict(at=now(),message=msg)]+self.meta['events'][:199]
        atomic(self.logfile,dump(self.meta))

    def collect(self):
        rows = {}
        skipped = 0
        for source,root in self.roots.items():
            check(root.resolve()==root and root.is_dir(),'Папка недоступна')
            for folder,dirs,files in os.walk(root,followlinks=False):
                check(self.scanning(),'Проверка остановлена')
                base = Path(folder)
                prefix = base.relative_to(root)
                if base.resolve()!=base or len(prefix.parts)>24 or project(base):
                    skipped += 1
                    dirs.clear()
                    continue
                dirs[:] = [n for n in sorted(dirs) if safe(n) and not PROTECTED.search(n) and
                           not (base/n).is_symlink() and (base/n).resolve()==base/n]
                for name in sorted(files):
                    rel = (prefix/name).as_posix()
                    if not safe(rel) or not name.isprintable():
                        skipped += 1
                        continue
                    try:
                        info = stamp(guarded(root,rel))
                    except (ValueError,OSError):
                        skipped += 1
                        continue
                    i = sha(dump([source,rel]))[:32]
                    ext = Path(name).suffix.lower()[1:]
                    protect = bool(ext not in depot.PREVIEW or PROTECTED.search(rel) or
                                   (source=='folder' and PROTECTED.search(str(root))) or
                                   prefix.parts and prefix.parts[0].casefold()=='packs')
                    rows[i] = dict(id=i,source=source,name=('Папка/' if source=='folder' else 'Библиотека/')+rel,
                                   path=rel,kind=ext,size=info[2],stamp=info,state=STATES[3 if protect else 0],
                                   protected=protect)
                    self.checked = len(rows)
                    check(len(rows)<=30000,'Выберите папку до 30 000 файлов')
        self.skipped = skipped
        return rows

    def classify(self,rows):
        sizes = collections.defaultdict(list)
        names = collections.defaultdict(list)
        for r in rows.values():
            if not r['protected']:
                if r['size']:
                    sizes[r['size']].append(r)
                names[Path(r['path']).name.casefold()].append(r)
        number = 0
        for same in sizes.values():
            if len(same)<2:
                continue
            hashed = collections.defaultdict(list)
            for r in same:
                try:
                    path = self.path(r)
                    before = self.rows.get(r['id'])
                    if before and before['stamp']==r['stamp'] and before.get('digest'):
                        r['digest'] = before['digest']
                    else:
                        r['digest'] = digest(path,self.scanning)
                    self.path(r)
                    hashed[r['digest']].append(r)
                except (ValueError,OSError):
                    r['state'] = STATES[4]
            for items in hashed.values():
                if len(items)<2:
                    continue
                kept = items[0]
                for r in items[1:]:
                    try:
                        if equal(self.path(kept),self.path(r),self.scanning):
                            self.path(r)
                            self.path(kept)
                            if 'group' not in kept:
                                number+=1
                                kept.update(group=number,state=STATES[1],keep=True)
                            r.update(group=number,state=STATES[1],original=kept['id'])
                    except (ValueError,OSError):
                        r['state']=STATES[4]
        for same in names.values():
            if len({(r['size'],r.get('digest')) for r in same})>1:
                for r in same:
                    r['version']=True
                    if 'group' not in r and r['state']!=STATES[4]:
                        r['state']=STATES[2]

    def scan(self):
        try:
            rows = self.collect()
            if self.revision and self.rows.keys()==rows.keys() and all(
                    self.rows[i]['stamp']==r['stamp'] and self.rows[i]['state']!=STATES[4] for i,r in rows.items()):
                self.last = now()
                return
            self.classify(rows)
            with self.lock:
                check(self.scanning(),'Проверка остановлена')
                old = self.rows
                self.rows = rows
                self.last = now()
                self.revision += 1
                if self.revision > 1:
                    removed = {tuple(r['stamp'][:2]):r['name'] for i,r in old.items() if i not in rows}
                    changes = []
                    for i,r in rows.items():
                        if i not in old:
                            src = removed.pop(tuple(r['stamp'][:2]),'')
                            changes.append((src+' → ' if src else 'Добавлен · ')+r['name'])
                        elif r['stamp']!=old[i]['stamp']:
                            changes.append('Изменён · '+r['name'])
                    changes.extend('Вне списка · '+v for v in removed.values())
                    self.meta['events'] = [dict(at=now(),message=c) for c in changes[:100]]+self.meta['events']
                self.event('Проверено файлов · '+str(len(rows)))
        except Exception as exc:
            self.error = str(exc) if isinstance(exc,ValueError) else 'Проверьте доступ и свободное место для журнала'
        finally:
            with self.lock:
                self.running = False
                if self.again and self.scanning():
                    self.again = False
                    self.start()

    def start(self,changed=False):
        with self.lock:
            if self.running:
                self.again |= changed
                return
            self.again = False
            self.stop.clear()
            self.running = True
            self.checked = 0
            self.error = ''
            threading.Thread(target=self.scan,daemon=True).start()

    def monitor(self):
        while not self.shutdown.wait(30):
            if not self.active():
                return
            if self.watch:
                self.start()

    def path(self,r):
        return identified(self.roots[r['source']],r)

    def resolve(self,d):
        with self.lock:
            row = self.rows.get(d.get('id'))
            check(row and d.get('rev')==self.revision,'Список изменился. Обновите результаты.')
            return row,self.path(row)

    def quarantine(self,d):
        with self.lock:
            check(not self.running and self.active() and d.get('confirm') is True)
            r,p = self.resolve(d)
            check(r.get('original') and not r['protected'],'Разрешена только подтверждённая дополнительная копия')
            keep = self.rows[r['original']]
            other = self.path(keep)
            first=self.roots[r['source']]
            ancestor=p.parent
            while True:
                check(not project(ancestor),'Защищённая папка проекта')
                if ancestor==first:
                    break
                check(ancestor.is_relative_to(first))
                ancestor=ancestor.parent
            check(digest(p,self.active)==r['digest'] and
                  equal(p,other,self.active),'Содержимое изменилось')
            root = self.roots[r['source']]
            directory = subdir(root,'.mango-quarantine')
            ident = uid()
            dest = guarded(directory,ident)
            self.path(keep)
            self.path(r)
            check(self.active())
            self.meta['vault'][ident]=dict(root=str(root),source=r['source'],path=r['path'],size=r['size'],digest=r['digest'])
            self.event('Подготовлено перемещение · '+r['name'])
            try:
                move(p,dest)
            except Exception:
                del self.meta['vault'][ident]
                self.event('Перемещение отменено · '+r['name'])
                raise
            self.event('Карантин · '+r['name'])
            self.start()
        return {}

    def restore(self,d):
        with self.lock:
            check(not self.running and d.get('confirm') is True)
            key = d['id']
            item = self.meta['vault'][key]
            root = self.roots.get(item['source'])
            check(root and str(root)==item['root'],'Снова подключите исходную папку')
            src = guarded(root,'.mango-quarantine/'+key)
            dst = guarded(root,item['path'])
            check(dst.parent.is_dir() and not dst.exists(),'Проверьте исходную папку и имя')
            check(digest(src,self.active)==item['digest'] and self.active(),'Содержимое изменилось')
            move(src,dst)
            del self.meta['vault'][key]
            self.event('Восстановлено · '+item['path'])
            self.start()
        return {}

    def state(self,d):
        with self.lock:
            rows = list(self.rows.values())
            group = d.get('group','all')
            term = str(d.get('term','')).casefold()[:130]
            def show(r):
                if term not in r['name'].casefold():
                    return False
                return (group=='all' or group=='copies' and r.get('group') or
                        group=='versions' and r.get('version') or group=='protected' and r['protected'] or
                        group=='atlas' and r['kind'] in ('geojson','pmtiles') or
                        group=='books' and r['kind'] in depot.PREVIEW|{'zim'} or
                        group=='packages' and r['kind']=='mango-pack')
            subset = [r for r in rows if show(r)]
            if group=='copies':
                subset.sort(key=lambda x:x['group'])
            if group=='versions':
                subset.sort(key=lambda x:Path(x['path']).name.casefold())
            page = min(max(0,int(d.get('page',0))),max(0,(len(subset)-1)//50))
            return dict(rows=[{k:v for k,v in r.items() if k not in ('stamp','path')} for r in subset[50*page:50*page+50]],
                        count=len(rows),total=len(subset),page=page,revision=self.revision,
                        copies=sum(1 for r in rows if r.get('original')),potential=sum(r['size'] for r in rows if r.get('original')),
                        watch=self.watch,scanned=self.checked,running=self.running,last=self.last,skipped=self.skipped,
                        locations=[str(p) for p in self.roots.values()],errorText=self.error,
                        free=shutil.disk_usage(self.home).free,events=self.meta['events'][:100],
                        vault=[dict(id=k,name=v['path'],size=v['size']) for k,v in self.meta['vault'].items()],
                        packs=depot.inventory(self.home),pins=list(self.meta['pins']),windows=sys.platform=='win32')

    def search(self,d):
        query = text(d['query'],180)
        db = library371.storage(self.h.root)
        sources=[dict(title=x['path'],text=x['body'],source='Заметка') for x in db['notes']]
        for c in db['courses']:
            for lesson in c['lessons']:
                sources.append(dict(title=c['name']+' / '+lesson['name'],source='Курс',
                                    text='\n'.join(mark['title'] for mark in lesson['marks'])))
        with self.lock:
            rows = list(self.rows.values())
            revision = self.revision
        budget = 12*M
        skipped = 0
        books = []
        for r in rows:
            if not self.active():
                raise ValueError('Сеанс закрыт')
            content=''
            try:
                if r['kind']=='zim':
                    if len(books)<80:
                        with self.path(r).open('rb') as f:
                            hits = atlas372.Book(f).find(query)
                            for entry in hits[:8]:
                                books.append(dict(source=r['name'],id=r['id'],snippet='Статья ZIM',**entry))
                elif r['kind'] in ('md','txt','csv','docx','xlsx','pptx'):
                    if budget >= min(r['size'],512*1024):
                        content = readtext(self.path(r),r['kind'])[:100000]
                        budget -= max(1024,len(content.encode()))
                    else:
                        skipped += 1
                elif r['kind']=='pdf':
                    content = self.cache.get((r['id'],tuple(r['stamp'])),'')
            except Exception:
                skipped += 1
            sources.append(dict(title=r['name'],text=content,source='Файл',id=r['id']))
        fallback=[]
        for source in sources:
            if source.get('text'):
                fallback.append(dict(title=source['title'],source=source['source'],snippet=source['text'][:340]))
                if len(fallback)==12:
                    break
        return dict(results=books[:12]+score(query,sources),fallback=fallback,skipped=skipped,revision=revision)

    def rank(self,query,items,index):
        from engine import call_model
        import localai
        try:
            path=self.h.app.models[index]
            stamp=localai.ident(localai.stamp(path))
            values=[query]+[(v['title'][:90]+' '+v['snippet'][:240]).strip() for v in items]
            result=call_model(path,dump(values).decode(),self.rank_stop,seconds=240,limit=1,
                              gpu=dict(rank=True,stamp=stamp,accelerated=False,layers=0,ctx=2048,
                                       batch=128,threads=2))
            ranked=[dict(r,similarity=s) for r,s in zip(items,result['scores'])]
            out=dict(status='done',items=sorted(ranked,key=lambda r:-r['similarity']),model=path.name)
        except Exception as exc:
            out=dict(status='failed',message=str(exc)[:180] if isinstance(exc,ValueError) else 'Модель не поддерживает сравнение фрагментов')
        with self.lock:
            self.ranking=out if not self.rank_stop.is_set() else dict(status='cancelled')

    def command(self,d):
        op = d['action']
        if op=='state':
            if not self.revision and not self.running and not self.error:
                self.start()
            return self.state(d)
        if op=='scan':
            self.start()
            return {}
        if op=='stop':
            self.watch=False
            self.again=False
            self.stop.set()
            return {}
        if op=='watch':
            self.watch=d.get('on') is True
            if self.watch and not self.timer:
                self.timer=threading.Thread(target=self.monitor,daemon=True)
                self.timer.start()
            return {}
        if op=='quarantine':
            return self.quarantine(d)
        if op=='restore':
            return self.restore(d)
        if op=='export':
            return depot.export(list(self.rows.values()),d.get('excel') is True)
        if op in ('rank','rankStatus','rankCancel'):
            with self.lock:
                if op=='rankCancel':
                    self.rank_stop.set()
                if op=='rank':
                    check(self.ranking['status']!='running','Дождитесь завершения поиска')
                    index=d['model']
                    check(type(index) is int and 0<=index<len(self.h.app.models))
                    items=d['items']
                    check(type(items) is list and 1<=len(items)<=12)
                    query=text(d['query'],180)
                    check(all(isinstance(r,dict) and type(r.get('title'))==str and type(r.get('snippet'))==str
                              for r in items) and len(dump(items))<100000)
                    self.rank_stop.clear()
                    self.ranking=dict(status='running')
                    threading.Thread(target=self.rank,args=(query,items,index),daemon=True).start()
                return self.ranking
        if op=='search':
            return self.search(d)
        if op=='pin':
            lat,lon = float(d['lat']),float(d['lon'])
            check(-90<=lat<=90 and -180<=lon<=180)
            with self.lock:
                check(len(self.meta['pins'])<500)
                self.meta['pins'].append(dict(id=uid(),lat=lat,lon=lon,name=text(d['name'],80)))
                self.event('Добавлена точка на карте')
            return {}
        if op=='unpin':
            with self.lock:
                self.meta['pins']=[v for v in self.meta['pins'] if v['id']!=d['id']]
                self.event('Снята отметка')
            return {}
        if op=='receive':
            name = text(d['name'],110)
            if name.lower().endswith('.mango-pack'):
                check(re.fullmatch(r'[\w -]+\.mango-pack',name,re.I) and safe(name))
            else:
                name = depot.component(name)
            raw = base64.b64decode(d['data'],validate=True)
            check(0<len(raw)<=12*M and shutil.disk_usage(self.home).free>len(raw)+16*M,'Проверьте размер и место на диске')
            office37.check_import(raw,Path(name).suffix.lower()[1:])
            path=guarded(self.home,name)
            check(not path.exists(),'Файл уже существует')
            with path.open('xb') as f:
                f.write(raw)
            self.start(changed=True)
            return {}
        if op=='package':
            files=[]
            size=0
            check(type(d['ids']) is list and 0<len(d['ids'])<=128)
            for key in d['ids']:
                row,p=self.resolve(dict(id=key,rev=d['rev']))
                size+=row['size']
                check(size<=11*M,'Для переносного пакета выберите до 11 МиБ')
                files.append((p.name,p.read_bytes()))
            return depot.archive(files,d['title'],d['version'])
        if op=='folder':
            check(sys.platform=='win32')
            path=self.resolve(d)[1].parent if d.get('id') else self.home
            subprocess.Popen([str(Path(os.environ['SystemRoot'])/'explorer.exe'),str(path)])
            return {}
        if op=='send':
            value=text(d['value'],12000)
            with self.h.sync.guard:
                check(self.active())
                a=self.h.device(d['device'])
                return self.h.sync.deck.desktop(dict(action='put',cap='clip',value=value,
                            device=d['device'],generation=a['generation']['clip']))
        r,p=self.resolve(d)
        kind=r['kind']
        if op=='sendFile':
            check(kind in depot.EXT and r['size']<=4*M)
            raw=p.read_bytes()
            self.path(r)
            with self.h.sync.guard:
                check(self.active() and self.h.sync.enabled() and self.h.sync.live and self.h.sync.deck.owner==self.h.user)
                a=next((x for x in self.h.sync.deck.links.values() if x['device']==d['device']),None)
                check(a and a['rights']['file'],'Разрешите передачу файлов на устройство')
                return self.h.sync.deck.desktop(dict(action='put',cap='file',device=d['device'],
                            generation=a['generation']['file'],name=p.name,hash=sha(raw),body=base64.b64encode(raw).decode()))
        if op=='install':
            check(kind=='mango-pack' and r['size']<=8*1024*M and d.get('confirm') is True)
            result=depot.install(p,self.home,self.active)
            with self.lock:
                self.event('Установлен пакет · '+result['name']+' · '+result['version'])
                self.start(changed=True)
            return result
        if op=='preview':
            if kind in ('png','jpg','jpeg','webp','pdf','geojson'):
                check(r['size']<= (64 if kind=='pdf' else 8)*M,'Материал слишком большой для просмотра')
                return p.read_bytes()
            check(kind in depot.PREVIEW)
            return dict(body=readtext(p,kind))
        if op=='pdf':
            check(kind=='pdf')
            value=text(d['body'],120000)
            if len(self.cache)>=64:
                self.cache.pop(next(iter(self.cache)))
            self.cache[(r['id'],tuple(r['stamp']))]=value
            return {}
        if op=='book':
            check(kind=='zim')
            with p.open('rb') as f:
                book=atlas372.Book(f)
                if 'index' in d:
                    return book.article(d['index'])
                return dict(matches=book.find(str(d.get('query',''))[:140]))
        if op in ('map','tile'):
            check(kind=='pmtiles')
            with p.open('rb') as f:
                tiles=atlas372.Tiles(f)
                return tiles.info if op=='map' else tiles.tile(d['z'],d['x'],d['y'])
        raise ValueError('Неизвестная операция')
