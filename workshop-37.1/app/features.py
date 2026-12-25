"""Mango 36. Search only material in this project. Never run project commands."""
from project import *
import time,unicodedata,subprocess,sys,hashlib,struct,zlib,collections
from browser35 import alive

def lookup_key(s):
    return unicodedata.normalize('NFC',s).casefold().replace('ё','е')
def references(p,s,path):
    if path.startswith('@'):
        t=p.task(s,path[1:])
        for field,label in [('title','Задача'),('plan','План'),('criteria','Критерий'),('ocr','Снимок · OCR')]:
            if field=='ocr' and t.get('package') and not p.internal('packages/'+t['package']+'.mreview').is_file():continue
            yield label,t.get(field,'')
        for i,c in enumerate(t['comments'].values()):yield 'Комментарий '+str(i+1),c
    else:yield path,p.source(path)
class Index:
    def __init__(self):
        self.cache=collections.OrderedDict();self.weight=0
    def rows(self,p,path):
        f=p.file(path);st=f.stat()
        marker=(st.st_size,st.st_mtime_ns,st.st_ctime_ns,st.st_ino)
        prev=self.cache.pop(path,None)
        if prev:
            self.weight-=prev[0][0]
            if prev[0]==marker:
                self.cache[path]=prev;self.weight+=st.st_size
                return prev[1]
        b=f.read_bytes();check(len(b)<=2**21)
        raw=b.decode('utf-8-sig')
        lines=[(lookup_key(x),x) for x in redact(raw).splitlines()]
        self.cache[path]=(marker,lines);self.weight+=st.st_size
        while self.weight>8*1024**2:self.weight-=self.cache.popitem(last=False)[1][0][0]
        return lines
    def query(self,p,s,q):
        q=lookup_key(text(q,180))
        stopwords={'как','чем','какой','какая','какое','какие','сколько','каков','где','чего','для','что','про','этой','это','есть','когда','мне','покажи','найди','указано','на','из','по','ли'}
        keys={i for i in re.findall(r'[\w-]+',q) if len(i)>1 and i not in stopwords}
        hits=[];total=0
        names=p.files();visible=set(names)
        for item in list(self.cache):
            if item not in visible:self.weight-=self.cache.pop(item)[0][0]
        def visit(path,label,rows):
            for no,(line,src) in enumerate(rows,1):
                if not line or '[скрыто]' in line:continue
                equal=q in line
                if not equal and (not keys or not all(k in line for k in keys)):continue
                n=line.index(q) if equal else min(line.index(k) for k in keys)
                frag=src[max(0,n-55):n+190]
                hits.append(dict(path=path,label=label,line=no,quote=frag,hash=sha(src.encode()),exact=equal))
                if path.casefold().endswith('.csv'):
                    try:
                        parts=next(csv.reader([src],delimiter=';' if src.count(';')>src.count(',') else ',',strict=True))
                        for c,part in enumerate(parts[:702],1):
                            if q in lookup_key(part) or (keys and all(k in lookup_key(part) for k in keys)):
                                hits[-1]['cell']=(chr(64+(c-1)//26) if c>26 else '')+chr(65+(c-1)%26)+str(no);break
                    except (csv.Error,StopIteration):pass
                if len(hits)>=75:return
        for tid in s['tasks']:
            path='@'+tid
            for label,body in references(p,s,path):
                visit(path,label,((lookup_key(y),y) for y in redact(body).splitlines()))
                if len(hits)>=75:break
            if len(hits)>=75:break
        for f in names:
            if len(hits)>=75:break
            try:
                total+=p.file(f).stat().st_size
                if total>24*1024**2:break
                visit(f,f,self.rows(p,f))
            except (UnicodeError,OSError,ValueError):continue
        return sorted(hits,key=lambda hit:not hit['exact'])[:24]

def citation(p,s,d):
    path=text(d['path'],400)
    for label,body in references(p,s,path):
        if label!=d['label']:continue
        lines=redact(body.lstrip('\ufeff')).splitlines()
        i=int(d['line'])-1
        if 0<=i<len(lines) and sha(lines[i].encode())==d['hash']:
            return dict(path=path,label=label,line=i+1,rows=[[k+1,lines[k][:2000]] for k in range(max(0,i-2),min(len(lines),i+3))])
    raise ValueError('Источник изменился. Повторите поиск.')

def record(s,t,kind,details):
    t['events']=(t.get('events',[])+[dict(at=now(),kind=kind,detail=redact(details)[:3800])])[-60:]
def compare_plan(t,d):
    before={k:t.get(k) for k in ['plan','steps','files','route','criteria'] if k in d}
    after={k:d[k] for k in before}
    lines=lambda obj:json.dumps(obj,ensure_ascii=False,indent=1).splitlines()
    return '\n'.join(difflib.unified_diff(lines(before),lines(after),'До','После',lineterm=''))
def store_run(t,run,state):
    steps=run.get('steps',[])
    for item in steps:
        if item['state']=='waiting':item['state']='skipped'
        if item['state']=='current':item['state']='cancelled' if state=='cancelled' else 'failed'
    log=dict(id=run['key'],time=now(),action=run['action'],status=state,steps=steps)
    t['runs']=(t.get('runs',[])+[log])[-30:]

def safe_attachment(p,t,d):
    name=text(d['name'],100)
    check(re.fullmatch(r'[\w\- ()]+[.](png|glb|stl|3mf|pdf|onnx|gguf)',name,re.I),'Нужен PNG, GLB, STL, 3MF, PDF, ONNX или GGUF до 8 МиБ')
    b=base64.b64decode(d['body'],validate=True)
    check(0<len(b)<=8*1024**2,'До 8 МиБ на вложение')
    if name.lower().endswith('.png'):
        check(b.startswith(b'\x89PNG\r\n\x1a\n') and b[12:16]==b'IHDR')
        w,h=struct.unpack('>II',b[16:24]);check(0<w<=12000 and 0<h<=12000 and w*h<=18000000)
    digest=sha(b)
    if 'hash' in d:check(d['hash']==digest,'Проверьте сумму вложения')
    items=t.setdefault('attachments',{});versions=items.setdefault(name,[])
    if any(v['hash']==digest for v in versions):return digest
    check(sum(len(v) for v in items.values())<32,'Предел в 32 версии')
    atomic(p.internal('objects/'+digest+'.blob'),b)
    versions.append(dict(hash=digest,at=now(),size=len(b)))
    return digest
def binary(p,t,d):
    check(any(r['hash']==d['hash'] for r in t.get('attachments',{}).get(d['name'],[])))
    path=p.internal('objects/'+d['hash']+'.blob');check(path.stat().st_size<=8*1024**2)
    b=path.read_bytes();check(sha(b)==d['hash']);return b
def packet36(p,s,t):
    attachments=[]
    n=0
    for name,items in t.get('attachments',{}).items():
        for item in items:
            d=dict(name=name,hash=item['hash']);raw=binary(p,t,d);n+=len(raw)
            check(n<=10*1024**2,'Больше 10 МиБ. Передайте вложения по отдельности.')
            attachments.append(dict(d,body=base64.b64encode(raw).decode()))
    result=dict(format='MangoTask/2',id=t['id'],project=s['id'],comments=t['comments'],attachments=attachments,fields={k:t[k] for k in ['title','owner','criteria','due','plan']})
    check(len(dump(result))<17*1024**2)
    return dump(dict(result,integrity=sha(dump(result))))
def combine(p,s,t,d):
    other=dict(d['data']);version=other.get('format')
    check(version in ('MangoTask/1','MangoTask/2') and other['id']==t['id'] and other['project']==s['id'],'Карточка из другого проекта')
    if version=='MangoTask/2':
        supplied=other.pop('integrity')
        check(supplied==sha(dump(other)),'Целостность карточки нарушена')
        check(len(other['attachments'])<=32)
        for entry in other['attachments']:
            check('hash' in entry);safe_attachment(p,t,entry)
    check(len(other['comments'])<=2000)
    for k,v in other['comments'].items():
        check(re.fullmatch('[a-f0-9]{32}',k) and t['comments'].get(k,v)==v)
        t['comments'][k]=text(v,3000)
    conflict=t.setdefault('conflicts',{})
    for k,v in other['fields'].items():
        if k not in ('title','owner','criteria','due','plan') or t[k]==v:continue
        new=text(v,8000) if v else ''
        identifier=sha(dump([k,t[k],new]))[:32]
        if identifier in t.get('resolved',[]):continue
        conflict.setdefault(identifier,dict(field=k,local=t[k],other=new))
    check(len(conflict)<=80)
    p.log(s,t,'Сверены версии карточки')
    return conflict
def resolve(p,s,t,d):
    item=t['conflicts'].pop(d['conflict'])
    field=item['field']
    check(item['local']==t[field],'Поле изменилось. Обновите сравнение.')
    check(d['take'] in ('local','other','edit'))
    value=d['value'] if d['take']=='edit' else item[d['take']]
    t['resolved']=(t.get('resolved',[])+[d['conflict'],sha(dump([field,value.strip(),item['other']]))[:32]])[-160:]
    t['fieldHistory']=(t.get('fieldHistory',[])+[dict(at=now(),**item)])[-80:]
    record(s,t,'Сверка версий',field+' · '+d['take'])
    p.update(s,t,{field:value})
    return {}
def usage_mb():
    if sys.platform!='win32':
        import resource
        return round(resource.getrusage(resource.RUSAGE_SELF).ru_maxrss/(1024**2 if sys.platform=='darwin' else 1024),1)
    try:
        import ctypes as c
        counters=(c.c_size_t*12)()
        counters[0]=c.sizeof(counters)
        if c.windll.psapi.GetProcessMemoryInfo(c.windll.kernel32.GetCurrentProcess(),c.byref(counters),c.sizeof(counters)):
            return round(counters[1]/1024**2,1)
    except Exception:pass
    return None


def isolated(pair,stop):
    name,body=pair;start=time.monotonic();alive(stop)
    with tempfile.TemporaryDirectory(prefix='workshop-') as td:
        with subprocess.Popen([sys.executable,'-I','-B',str(Path(__file__).with_name('inspector.py').resolve())],cwd=td,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL) as proc:
            try:
                src=dump([name,body])
                while True:
                    alive(stop)
                    if time.monotonic()-start>=8:break
                    try:
                        out=proc.communicate(src,timeout=.15)[0]
                        if proc.returncode==0:
                            row=json.loads(out);check(row['sha']==sha(body.encode()))
                            return row
                        break
                    except subprocess.TimeoutExpired:src=None
            finally:
                if proc.poll() is None:proc.kill()
    return dict(file=name,test='Изолированная проверка',sha=sha(body.encode()),ok=False,log='Процесс превысил лимит или завершился с ошибкой',code=124)
def repair_attempts(model,invoke,context,filename,body,stop,progress,snapshot=None,memory=4096):
    import build36
    def trial(candidate):
        report=isolated((filename,candidate),stop)
        if snapshot:
            jobs=build36.parallel({**snapshot,filename:candidate},stop,{},progress)
            report['checks']=jobs
            failed=next((j for j in jobs if not j['ok']),None)
            if failed and report['ok']:report.update(ok=False,code=1,log=failed['log'])
        return report
    original=trial(body)
    check(not original['ok'],'Проверка уже проходит')
    deadline=time.monotonic()+90;rows=[];candidate=body
    for i in range(2):
        alive(stop);progress('Попытка '+str(i+1))
        remaining=deadline-time.monotonic()
        if remaining<1:break
        previous=rows[-1] if rows else original
        instruction=context+'\n'+previous['log']
        if i:instruction+='\nПредыдущая попытка не прошла. Предложи другое исправление.\n'+redact(candidate[:380])
        try:
            response=invoke(model,instruction,stop,seconds=min(35,remaining),limit=480,memory=memory)
            candidate=re.sub(r'^\x60{3}\w*\n?|\x60{3}$','',response['body']).strip()
            check(candidate and redact(candidate)==candidate,'Ответ пуст или содержит чувствительные данные')
            check(time.monotonic()<deadline,'Время истекло')
            outcome=trial(candidate)
            check(time.monotonic()<=deadline,'Время истекло')
            outcome['diff']=''.join(difflib.unified_diff(body.splitlines(True),candidate.splitlines(True),filename,filename))
        except ValueError as error:
            alive(stop);outcome=dict(ok=False,code=1,file=filename,log=redact(str(error)),diff='')
        rows.append(outcome)
        if outcome['ok']:break
    return dict(file=filename,original=original,attempts=rows,body=candidate if rows and rows[-1]['ok'] else '')
def summarize_result(t):
    return sha(dump({k:t.get(k) for k in ('id','title','criteria','revision','status','proof','checks','captures')}))
def finalise(p,s,t,contact):
    check(not t.get('problems') and t.get('shotRev')==p.revision(t) and p.verify(t),'Повторите проверку после исправления')
    version=summarize_result(t)
    for h,item in s['outbox'].items():
        if item.get('version')==version:
            f=p.internal('outbox/'+h+'.mreview')
            check(f.exists() and sha(f.read_bytes())==h,'Повреждён ранее сохранённый файл')
            return dict(hash=h,reused=True)
    raw=p.result(t);unpack(raw);h=sha(raw)
    atomic(p.internal('outbox/'+h+'.mreview'),raw)
    s['outbox'][h]=dict(id=t['id'],created=now(),received='',version=version,stage='ready',tries=0)
    p.log(s,t,'Сохранён пакет · '+h[:16]);return dict(hash=h,reused=False)
def active_view(s,t,role):
    if role=='owner':return t
    out={k:v for k,v in t.items() if k not in ('attachments','fieldHistory','runs','conflicts','undo','history','bench','models','resolved','planLog','events','targets','ticket')}
    out['undo']=[]
    return out


SUITE=[('Объяснение','Как называется поиск в отсортированном массиве, при котором каждый шаг сокращает область вдвое? Назови один русский термин.','бинарн'),('Код','Напиши одну строку Python, которая возвращает квадрат x из функции. Используй оператор **.','return x ** 2')]
def suite_prompt():return '\n\n'.join(kind+' · '+q for kind,q,_ in SUITE)
def preflight(m,limit):check(isinstance(m,Path) and m.is_file() and m.resolve()==m.absolute() and m.stat().st_size>0,'Файл модели отсутствует или пуст')


def score(kind,body):
    cleaned=body.strip().casefold()
    if kind=='Объяснение':
        return bool(re.search(r'(?:бинарн|двоичн)\w*\s+поиск|binary search',cleaned))
    for line in cleaned.splitlines():
        try:
            tree=ast.parse(line.strip()).body
            if len(tree)!=1 or not isinstance(tree[0],ast.Return):continue
            for value in ('x*x','x**2','pow(x,2)'):
                if ast.dump(tree[0].value)==ast.dump(ast.parse(value,mode='eval').body):return True
        except (SyntaxError,ValueError,TypeError,RecursionError):continue
    return False

def local_fix(filename,body):
    """Only edit punctuation outside JSON strings or at the exact Python syntax error."""
    if filename.lower().endswith('.json'):
        out=[];inside=escape=False
        for index,ch in enumerate(body):
            if inside:
                if escape:escape=False
                elif ch=='\\':escape=True
                elif ch=='"':inside=False
            elif ch=='"':inside=True
            elif ch==',' and re.match(r'\s*[\]}]',body[index+1:]) and ''.join(out).rstrip()[-1:] not in ('','[','{',',',':'):
                continue
            out.append(ch)
        candidate=''.join(out)
    else:
        candidate=body
        try:ast.parse(body)
        except SyntaxError as error:
            if error.msg=="expected ':'" and error.lineno and error.offset:
                lines=body.splitlines(keepends=True)
                i=error.lineno-1;line=lines[i];at=error.offset-1
                if line[:at].strip() and not line[at:].strip():
                    lines[i]=line[:at]+':'+line[at:];candidate=''.join(lines)
    check(candidate!=body,'Нет подходящей точечной правки. Проверьте файл вручную.')
    return candidate
def rule_repair(filename,body,stop):
    prev=isolated((filename,body),stop);check(not prev['ok'],'Проверка уже проходит')
    candidate=local_fix(filename,body)
    row=isolated((filename,candidate),stop)
    row['diff']=''.join(difflib.unified_diff(body.splitlines(True),candidate.splitlines(True),filename,filename))
    return dict(file=filename,original=prev,attempts=[row],body=candidate if row['ok'] else '')
