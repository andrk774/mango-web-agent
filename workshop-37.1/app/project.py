"""Portable projects, local data and file history."""
from pathlib import Path
from urllib.parse import quote
from hashlib import sha256
import ast,base64,concurrent.futures,csv,datetime as dt,difflib,html,io,json,os,re,secrets,stat,tempfile,threading,uuid
MAX=128*1024*1024
TEXT=set('.py .js .jsx .ts .tsx .css .html .htm .json .txt .md .csv .go .java .kt .rs .xml .yml .yaml .c .cpp .vue .svelte .sql'.split())
def check(ok,msg='Проверьте данные'):
    if not ok:raise ValueError(msg)
def sha(b):return sha256(b).hexdigest()
def dump(o):return json.dumps(o,ensure_ascii=False,separators=(',',':'),allow_nan=False).encode()
def now():return dt.datetime.now(dt.timezone.utc).isoformat(timespec='seconds')
def uid():return uuid.uuid4().hex
def text(s,n=500):
    if type(s)==str:s=s.replace('\r\n','\n')
    check(type(s)==str and 0<len(s.strip())<=n and not re.search(r'[\0-\x08\x0b-\x1f\u202a-\u202e\u2066-\u2069\ud800-\udfff]',s))
    return s.strip()
def safe(name):
    if not isinstance(name,str) or not 0<len(name)<=400 or re.search(r'[\\:\x00-\x1f]',name):return False
    for p in name.split('/'):
        if not p or p.startswith('.') or p.endswith((' ','.')) or p.casefold() in ('node_modules','venv','__pycache__','target','vendor','dist','build','tmp','temp','cache','coverage'):return False
        if re.search(r'(?i)(secret|passwd|password|credential|token|private.key|id_rsa|\.pem$|\.key$|^con\.|^prn\.|^nul\.|^aux\.|^(com|lpt)\d\.)',p):return False
    return True
def guarded(root,name):
    p=root/name
    check(p.is_relative_to(root) and p.resolve()==p and '..' not in p.parts and not p.is_symlink(),'Выберите обычный файл внутри проекта')
    if p.exists():check(p.is_file() and p.stat().st_nlink==1,'Ссылки и специальные файлы не поддерживаются')
    return p
def atomic(p,b):
    p.parent.mkdir(parents=True,exist_ok=True)
    fd,f=tempfile.mkstemp(dir=p.parent,prefix='.35-')
    try:
        with os.fdopen(fd,'wb') as s:
            s.write(b);s.flush();os.fsync(s.fileno())
        if p.exists():os.chmod(f,stat.S_IMODE(p.stat().st_mode)&0o777)
        os.replace(f,p)
    finally:Path(f).unlink(missing_ok=True)
def unpack(raw):
    check(len(raw)<=MAX,'Предел 128 МиБ')
    s=raw.decode('utf-8')
    def obj(pairs):
        d=dict(pairs);check(len(d)==len(pairs),'Повторяющиеся поля');return d
    a=json.loads(s,object_pairs_hook=obj)
    check(isinstance(a,dict) and set(a)=={'document','sha256'} and isinstance(a['document'],dict))
    m=re.match(r'^\{"sha256":"[a-f0-9]{64}","document":',s)
    d=a['document']
    encoded=s[m.end():-1].encode() if m and s.endswith('}') else dump(d)
    check(sha(encoded)==a['sha256'],'Контрольная сумма пакета не совпадает')
    check(d['format']=='MangoReview/1' and 0<len(d['pages'])<=80)
    ids=set()
    def ident(x):
        check(isinstance(x,str) and re.fullmatch('[a-f0-9]{18}',x) and x not in ids)
        ids.add(x)
    ident(d['id']);text(d['name'],120)
    for p in d['pages']:
        ident(p['id']);text(p['name'],120);check(re.fullmatch('[a-f0-9]{18}',p['group']))
        check(type(p['version'])==int and p['version']>0 and len(p['notes'])<=1000)
        w,h=p['w'],p['h']
        check(type(w)==type(h)==int and min(w,h)>0 and max(w,h)<=16000 and w*h<=18000000 and p['img'].startswith('data:image/png;base64,'))
        png=base64.b64decode(p['img'][22:],validate=True)
        check(png[:8]==b'\x89PNG\r\n\x1a\n' and png[12:16]==b'IHDR' and int.from_bytes(png[16:20],'big')==w and int.from_bytes(png[20:24],'big')==h,'Проверьте размеры PNG')
        for n in p['notes']:
            ident(n['id']);text(n['text'],4000)
            check(n['kind'] in ['box','global','pen','arrow','pin','text'] and n['status'] in [0,1,2])
            if n.get('target'):check(n['kind']=='box')
            if n['kind']=='pen':
                check(len(n['points'])<=8000)
                for x,y in n['points']:check(type(x)==type(y)==int and 0<=x<w and 0<=y<h)
            for rect in [n['r'],n.get('target',n['r'])]:
                x,y,a,b=rect
                check(n['kind']=='arrow' or min(a,b)>=0)
                check(all(type(v)==int for v in rect) and 0<=x<w and 0<=y<h and 0<=x+a<=w and 0<=y+b<=h)
    return d
def picks(doc):
    for page in doc['pages']:
        for n in page['notes']:
            ident=sha(dump([doc['id'],page['id'],page['version'],n['id']]))[:24]
            yield dict(id=ident,title=n['text'],page=page['name'],note=n['id'],pid=page['id'],version=page['version'],r=n['r'],target=n.get('target'),doc=doc['id'])
def parse_skill(raw):
    s=raw.lstrip('\ufeff').replace('\r\n','\n').strip()
    units=lambda v:len(v.encode('utf-16-le'))//2
    check(0<units(s)<=260000 and '\0' not in s and not s.startswith('{'),'Нужен текст SKILL.md')
    header=re.match(r'^---\n([\s\S]*?)\n---(?:\n|$)',s)
    body=s[header.end():].strip() if header else s
    meta={}
    for field in ('name','version','source','license','author'):
        m=re.search('^'+field+r':\s*(.+)$',header[1],re.M) if header else None
        if m:meta[field]=re.sub('^[\'"]|[\'"]$','',m[1]).strip()[:250]
    title=re.search(r'^#\s+(.+)$',body,re.M)
    name=meta.get('name') or (title[1].strip() if title else '')
    check(0<units(name)<=90 and 0<units(body)<=16000,'Проверьте имя (до 90) и текст (до 16 000) в SKILL.md')
    return dict(name=name,body=body,meta=meta,hash=sha(s.encode()),warning=bool(re.search(r'(?im)(^scripts?:|\x60\x60\x60|https?://|\.sh\b|\.exe\b)',s)))
def redact(s):
    s=re.sub(r'(?is)-----BEGIN [^\n]{0,80}PRIVATE KEY-----.*?(?:-----END [^\n]{0,80}PRIVATE KEY-----|\Z)','[скрыто]',s)
    return re.sub(r"""(?ix)(?:password|passwd|пароль|authorization|api[_-]?key|access[_-]?token|token|secret|otp|pin\b|cvv|cvc|код(?:\s+подтверждения)?)["']?\s*[:=]\s*[^\r\n]+|\bbearer\s+\S+|(?:\d[ -]?){13,19}\b|(?:ghp_|sk-)[\w-]{10,}|(?:код|otp|pin|cvv|cvc)\s+\d{3,8}\b|(?<!\w)\d{6}(?!\w)""", '[скрыто]',s)

class Project:
    def __init__(self,root):
        self.root=Path(root).resolve()
        check(self.root.is_dir() and self.root.parent!=self.root and self.root!=Path.home(),'Выберите отдельную папку проекта')
        self.lock=threading.RLock()
        self.db=self.internal('state.json')
        ignore=self.internal('.gitignore')
        if not ignore.exists():atomic(ignore,b'*\n')
        if not self.db.exists():self.save(dict(format=35,id=uid(),name=self.root.name,tasks={},skills={},audit=[],outbox={},roles={}))
        self.load()
    def internal(self,path):return guarded(self.root,'.mango35/'+path)
    def file(self,name):
        check(safe(name) and Path(name).suffix.lower() in TEXT,'Файл недоступен для просмотра')
        p=guarded(self.root,name)
        check(p.exists() and p.stat().st_size<=2*1024*1024,'Нужен файл до 2 МиБ');return p
    def source(self,name):return self.file(name).read_bytes().decode('utf-8')
    def files(self):
        names=[]
        for folder,dirs,files in os.walk(self.root):
            rel=Path(folder).relative_to(self.root)
            dirs[:]=sorted(d for d in dirs if safe((rel/d).as_posix()) and not (Path(folder)/d).is_symlink())
            for name in sorted(files):
                f=(rel/name).as_posix()
                try:self.file(f)
                except (ValueError,OSError):continue
                names.append(f)
                if len(names)>=1500:return names
        return names
    def load(self):
        s=json.loads(self.internal('state.json').read_bytes())
        check(s['format']==35 and re.fullmatch('[0-9a-f]{32}',s['id']))
        return s
    def save(self,s):atomic(self.internal('state.json'),dump(s))
    def task(self,s,id):
        check(re.fullmatch('[0-9a-f]{24}',id) and id in s['tasks'],'Карточка не найдена')
        return s['tasks'][id]
    def revision(self,t):
        names=set(t.get('files',[]))
        if t.get('route'):names.add(t['route'])
        return sha(dump([(n,sha(self.file(n).read_bytes())) for n in sorted(names)]))
    def verify(self,t):
        if not t.get('revision'):return False
        try:return self.revision(t)==t['revision']
        except (ValueError,OSError):return False
    def listing(self):
        s=self.load();s.pop('roles',None);s.pop('replication',None)
        for t in s['tasks'].values():
            t['stale']=bool(t.get('revision')) and not self.verify(t)
            if t['stale']:t['status']='outdated'
        s['files']=self.files();return s
    def log(self,s,t,msg):
        s['audit']=(s['audit']+[dict(time=now(),id=t.get('id',''),action=redact(msg))])[-500:]
        if t:t['at']=now()
        self.save(s)
    def create(self,s,row):
        t=dict(**row,status='open',at=now(),created=now(),owner='',due='',plan='',criteria='',files=[],route='',steps=[],comments={},rev=0,history=[],captures={},checks=[],undo=[])
        s['tasks'][t['id']]=t;return t
    def review(self,raw,selected=None):
        doc=unpack(raw);notes=list(picks(doc))
        check(0<len(notes)<=1500,'Выберите пакет с 1–1500 замечаниями')
        if selected is None:return dict(notes=notes,name=doc['name'])
        s=self.load();added=changed=0;key=sha(raw)
        check(0<len(selected)<=len(notes) and set(selected)<={n['id'] for n in notes})
        atomic(self.internal('packages/'+key+'.mreview'),raw)
        for row in notes:
            if row['id'] not in selected:continue
            t=s['tasks'].get(row['id'])
            if t is None:t=self.create(s,row);added+=1
            elif t.get('package')==key or all(t.get(k)==v for k,v in row.items()):continue
            else:
                t['history'].append({k:t.get(k) for k in ['package','title','target','r']})
                t.update(row);t.pop('ocr',None);self.invalidate(t);changed+=1
            t['package']=key
        self.log(s,{},f'Пакет Review · новых {added}, изменено {changed}')
        return dict(added=added,changed=changed)
    def invalidate(self,t):
        t.update(status='open',revision='',checks=[],captures={},rev=t['rev']+1,proof='',dryRev='',preview={},targets=[],problems=[],shotRev='')
    def update(self,s,t,d,persist=True):
        for k,n in [('title',4000),('owner',90),('plan',8000),('criteria',1200),('due',10)]:
            if k in d:
                v=text(d[k],n) if d[k] or k=='title' else ''
                if k=='due' and v:dt.date.fromisoformat(v)
                if k in ('plan','criteria','title') and v!=t[k]:self.invalidate(t)
                t[k]=v
        if 'files' in d:
            check(len(d['files'])<=24)
            for f in d['files']:self.file(f)
            route=d.get('route','')
            if route:check(self.file(route).suffix.lower() in ('.html','.htm'))
            if route!=t['route'] or t['files']!=d['files']:self.invalidate(t)
            t.update(files=d['files'],route=route)
        if 'priority' in d:check(d['priority'] in ('normal','high','low'));t['priority']=d['priority']
        if 'ocr' in d:t['ocr']=redact(text(d['ocr'],24000)) if d['ocr'] else ''
        if 'steps' in d:
            steps=d['steps'];check(type(steps)==list and len(steps)<=12)
            for item in steps:
                check(item['op'] in ['click','fill'] and item['role'] in ('button','textbox','link','checkbox'))
                check(redact(text(item['name'],120))==item['name'],'Недопустимая подпись')
                if 'which' in item:check(type(item['which'])==int and 1<=item['which']<=50)
                if 'expected' in item:check(redact(text(item['expected'],160))==item['expected'])
                if item['op']=='click':check('value' not in item)
                if item['op']=='fill':check(item['role']=='textbox' and redact(text(item['value'],180))==item['value'])
                check(set(item)<=set(['name','value','role','op','which','expected']))
            if steps!=t['steps']:self.invalidate(t);t['steps']=steps
        for key,item in list(t.get('conflicts',{}).items()):
            k=item['field']
            if t[k]!=item['local']:
                del t['conflicts'][key]
                if item['other']!=t[k]:
                    item['local']=t[k]
                    t['conflicts'][sha(dump([k,t[k],item['other']]))[:32]]=item
        if persist:self.log(s,t,'Изменена карточка')
    def search(self,s,q):
        q=text(q,120).casefold();result=[]
        def add(path,body):
            for i,line in enumerate(body.splitlines(),1):
                index=line.casefold().find(q)
                if index!=-1:
                    result.append([path,i,redact(line)[max(0,index-45):index+150]])
                    if len(result)>=60:break
        for t in s['tasks'].values():
            add('@'+t['id'],'\n'.join([t['title'],t['plan'],t['criteria'],t.get('ocr',''),*t['comments'].values()]))
            if len(result)>=60:return result
        total=0
        for f in self.files():
            try:
                body=self.source(f);total+=len(body)
                if total>20_000_000:break
                add(f,body)
                if len(result)>=60:break
            except (OSError,ValueError):continue
        return result
    def capture_path(self,entry):return self.internal('frames/'+entry['hash']+'.png')
    def picture(self,t,key):
        if key=='original':
            d=unpack(self.internal('packages/'+t['package']+'.mreview').read_bytes())
            return next(p['img'] for p in d['pages'] if p['id']==t['pid'])
        side,w=key.split('-');e=t['captures'][side][w];b=self.capture_path(e).read_bytes()
        check(sha(b)==e['hash'])
        return 'data:image/png;base64,'+base64.b64encode(b).decode()


    def patch(self,s,t,files,preview=False,undo=False):
        check(0<len(files)<=12)
        staged=[];diffs=[];conflicts=[]
        for f,item in files.items():
            check(f in t['files'])
            p=self.file(f);b=p.read_bytes()
            if sha(b)!=item['from']:
                if undo:conflicts.append(f);continue
                raise ValueError('Файл уже изменён · '+f)
            new=item['body'].encode()
            check(len(new)<=2**21 and b'\0' not in new)
            if b==new:continue
            diffs.append(''.join(difflib.unified_diff(b.decode().splitlines(True),item['body'].splitlines(True),f,f+' (правка)')))
            staged.append((f,p,b,new))
        if preview:return dict(diff='\n'.join(diffs),conflicts=conflicts)
        if staged:
            journal={f:dict(body=b.decode(),**{'from':sha(new)}) for f,p,b,new in staged}
            if not undo:
                marker=uid();atomic(self.internal('undo/'+marker+'.json'),dump(journal))
                t['undo']=(t['undo']+[marker])[-20:];self.save(s)
            for f,p,b,new in staged:
                check(p.read_bytes()==b,'Изменение на диске. Проверьте журнал отката.')
                atomic(p,new)
            t['captures'].pop('after',None)
            t.update(rev=t['rev']+1,status='active',revision='',checks=[],proof='',dryRev='',preview={},shotRev='')
        if undo and not conflicts:t['undo'].pop()
        elif undo and staged:atomic(self.internal('undo/'+t['undo'][-1]+'.json'),dump({k:files[k] for k in conflicts}))
        self.log(s,t,('Откат' if undo else 'Запись')+f' · {len(staged)} файлов, конфликтов {len(conflicts)}')
        return dict(changed=len(staged),conflicts=conflicts)
    def report(self):
        s=self.listing();esc=html.escape;rows=[];counts={}
        for t in s['tasks'].values():
            label={'open':'Открыто','active':'В работе','review':'На проверке','verified':'Проверено','outdated':'Устарело'}[t['status']]
            counts[label]=counts.get(label,0)+1
            pics=[]
            for side,widths in t['captures'].items():
                for w in widths:
                    try:pics.append('<figure><img src="'+self.picture(t,side+'-'+w)+'"><figcaption>'+('До' if side=='before' else 'После')+' · '+esc(w)+' px</figcaption></figure>')
                    except (KeyError,ValueError,OSError):pics.append('<p>Снимок недоступен</p>')
            files=' '.join('<a download href="./'+quote(name)+'">'+esc(name)+'</a>' for name in t['files'] if safe(name))
            rows.append('<section id="card-'+esc(t['id'])+'"><h2>'+esc(redact(t['title']))+'</h2><p>'+files+'</p><b>'+label+' · '+esc(redact(t['owner']+' '+t['due']))+'</b><p>'+esc(redact(t['criteria']))+'</p><p>'+esc(redact(t.get('proof','')))+'</p><pre>'+esc(json.dumps(t['checks'],ensure_ascii=False,indent=1))+'</pre><div>'+''.join(pics)+'</div></section>')
        return ('<!doctype html><meta charset=utf-8><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; img-src data:"><style>body{font:16px system-ui;max-width:1100px;margin:3% auto;background:#f2f6f7;color:#192f32;padding:2%}section{background:white;border-radius:20px;padding:24px;margin:20px 0;overflow-wrap:anywhere}pre{white-space:pre-wrap}div{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px}figure{margin:0}img{width:100%}</style><h1>Mango · '+esc(s['name'])+'</h1>'+esc(' · '.join(k+' '+str(v) for k,v in counts.items()))+''.join(rows)).encode()
    def result(self,t):
        check(t.get('captures') and 'after' in t['captures'] and self.verify(t),'Нужна актуальная проверка «После»')
        pages=[];groups={}
        for side in ('before','after'):
            for w,e in t['captures'].get(side,{}).items():
                n=dict(id=uid()[:18],kind='global',r=[0]*4,status=0,text=('Mango · '+t['id']+' · '+t['status']+'\n'+t['revision']+'\n'+redact(t['title'][:850]+'\n'+t['criteria'][:800]+'\n'+t.get('proof','')[:300]+'\n'+str(t['checks'])[:1450]))[:4000])
                pages.append(dict(id=uid()[:18],name=('До' if side=='before' else 'После')+' · '+w,group=groups.setdefault(w,uid()[:18]),version=1 if side=='before' else 2,w=int(w),h=e['height'],notes=[n],img=self.picture(t,side+'-'+w)))
        d=dict(format='MangoReview/1',name=redact(t['title'])[:100],id=uid()[:18],pages=pages)
        b=dump(dict(sha256=sha(dump(d)),document=d));check(len(b)<=MAX)
        return b

def static_test(pair):
    name,body=pair;ext=Path(name).suffix.lower();method='Чтение UTF-8'
    try:
        if ext=='.py':method='Python · синтаксис';ast.parse(body)
        elif ext=='.json':method='JSON · разбор';json.loads(body)
        elif ext=='.csv':method='CSV · разбор';list(csv.reader(io.StringIO(body),strict=True))
        elif ext in ('.html','.htm'):method='HTML · наличие разметки';check(re.search('<[a-zA-Z]',body),'Нет тегов')
        check(not re.search('^(<<<<<<< |=======\n|>>>>>>> )',body,re.M),'Конфликт слияния')
        return dict(file=name,test=method,ok=True,code=0,log='OK',sha=sha(body.encode()))
    except (ValueError,SyntaxError,csv.Error) as e:
        return dict(file=name,test=method,ok=False,code=1,log=redact(str(e))[:260],sha=sha(body.encode()))

def spreadsheet(project,files):
    from html.parser import HTMLParser
    class Table(HTMLParser):
        def __init__(self):super().__init__();self.rows=[];self.current=None
        def handle_starttag(self,k,a):
            if k=='tr':self.rows.append([])
            if k in ('td','th') and self.rows:self.current=''
        def handle_endtag(self,k):
            if k in ('td','th') and self.current is not None:self.rows[-1].append(self.current.strip());self.current=None
        def handle_data(self,s):
            if self.current is not None:self.current+=s
    out=[['Файл','Строка','Изменено (UTC)','Данные в исходных единицах']]
    check(1<=len(files)<=12)
    for f in files:
        body=project.source(f);date=dt.datetime.fromtimestamp(project.file(f).stat().st_mtime,dt.timezone.utc).isoformat()
        if f.lower().endswith('.csv'):rows=csv.reader(io.StringIO(body),delimiter=max([',',';','\t'],key=(body.splitlines() or [''])[0].count))
        else:
            check(f.lower().endswith(('.html','.htm')),'Нужны CSV или HTML')
            p=Table();p.feed(body);rows=p.rows
        for i,row in enumerate(rows,1):
            check(len(out)<=10000);out.append([f,str(i),date,*row])
    return to_csv(out)
def to_csv(rows):
    f=io.StringIO()
    csv.writer(f,delimiter=';',quoting=csv.QUOTE_ALL).writerows([["'"+s if re.match(r'^\s*[=+@\-]',s) else s for s in row] for row in rows])
    return f.getvalue().encode('utf-8-sig')

