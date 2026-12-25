"""Account exchange in dedicated directories. No program or database files are executed."""
from pathlib import Path
import json,os,time,threading,base64,hashlib,shutil,re,stat,contextlib
from project import check,atomic,sha,dump,uid,safe,now

SPACES='Shared Web-Agent Forma Robotics-Lab Mobile-Bridge Control-Deck Artex Mango-IDE Mango-Code Steel-Warden SocialNet Messenger Docs Memory Devices Browser Live Skills PC Desktop Direct Review Workshop Office Mobile-Service Portal CloudBox'.split()
TYPES=set('txt md csv tsv json jsonl xml pdf docx xlsx pptx odt ods odp rtf png jpg jpeg webp gif svg glb gltf obj mtl stl step stp 3mf dxf gcode fbx blend mp3 m4a ogg opus flac wav mp4 webm mov srt vtt note parts mclip mreview mroute mango forma mforma yaml yml py js ts html css go kt java rs cpp c'.split())
BIG=128*1024**2
BLOCK=1024**2
MAX_COUNT=5000
EMPTY=''
def directories(home,ident,copy=False):
    check(re.fullmatch('[a-f0-9]{32,64}',ident))
    branch='copies' if copy else 'libraries'
    base=home/branch/('Mango-'+ident[:20])
    for path in [base,base/'data',base/'archive',base/'staging']:
        check(path.resolve()==path and not path.is_symlink(),'Промежуточная ссылка в пути')
        path.mkdir(mode=0o700,exist_ok=True,parents=True)
    return base
def valid(name,allowed):
    if not isinstance(name,str) or not safe(name) or len(name)>230 or name.count('/') not in range(1,10):return False
    if name.split('/')[0] not in allowed or name.rsplit('.',1)[-1].lower() not in TYPES:return False
    if re.search(r'(?i)(?:^|/)(?:(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:$|\.|/)|(?:identity|session|cookies?|login|accounts?|auth|oauth|config|settings|profile|keyring|keys?|wallet|backup|service.account)(?:[-_.]|/))|[<>?"*|]',name):return False
    return True
def file_at(base,name,allowed):
    check(valid(name,allowed),'Выберите обычный файл в доступной папке')
    p=base/'data'/name
    check(p.resolve()==p and not p.is_symlink(),'Ссылки не передаются')
    if p.exists():
        st=p.stat()
        check(stat.S_ISREG(st.st_mode) and st.st_nlink==1 and st.st_size<=BIG,'Ссылка или файл больше 128 МиБ')
    return p
def stamp(path):
    if not path.exists():return EMPTY
    h=hashlib.sha256()
    with path.open('rb') as f:
        for block in iter(lambda:f.read(BLOCK),b''):h.update(block)
    return h.hexdigest()

def identfile(p):
    s=p.stat()
    return [s.st_ino,s.st_mtime_ns,s.st_ctime_ns,s.st_size]
class Tree:
    def __init__(self,base,allowed):
        self.base=base;self.allowed=allowed;self.memo={}
        for name in allowed:
            check(name in SPACES)
            target=base/'data'/name
            check(target.resolve()==target and not target.is_symlink())
            target.mkdir(mode=0o700,exist_ok=True)
    def path(self,k):return file_at(self.base,k,self.allowed)
    def scan(self):
        result={};fold=set();skips=0;blocked=[]
        for name in self.allowed:
            root=self.base/'data'/name
            check(root.resolve()==root and root.is_dir() and not root.is_symlink(),'Папка приложения недоступна')
            def fail(exc):raise exc
            for folder,dirs,files in os.walk(root,onerror=fail):
                for x in dirs:
                    f=Path(folder)/x
                    if safe(x) and (f.is_symlink() or f.resolve()!=f):
                        blocked.append(f.relative_to(self.base/'data').as_posix()+'/')
                dirs[:]=[x for x in dirs if safe(x) and (Path(folder)/x).resolve()==Path(folder)/x]
                for f in sorted(files):
                    k=(Path(folder)/f).relative_to(self.base/'data').as_posix()
                    try:p=self.path(k)
                    except ValueError:
                        if valid(k,self.allowed):blocked.append(k)
                        skips+=1;continue
                    check(len(result)<MAX_COUNT,'Предел 5000 файлов')
                    check(k.casefold() not in fold,'Имена различаются только регистром')
                    fold.add(k.casefold())
                    a=identfile(p);old=self.memo.get(k)
                    h=old[1] if old and old[0]==a else stamp(p)
                    check(identfile(p)==a and h,'Файл меняется')
                    self.memo[k]=(a,h)
                    result[k]=[h,a[3]]
        self.memo={k:self.memo[k] for k in result}
        return dict(items=result,skips=skips+len([k for k in blocked if k.endswith("/")]),blocked=blocked)
    def archived(self):
        result=[]
        for path in (self.base/'archive').glob('*.json'):
            if not path.is_symlink():
                row=json.loads(path.read_bytes())
                if valid(row['name'],self.allowed):result.append(row)
        return sorted(result,key=lambda x:x['time'],reverse=True)[:100]
    def restore(self,key):
        check(re.fullmatch('[a-f0-9]{32}',key))
        hist=self.base/'archive'
        row=json.loads((hist/(key+'.json')).read_bytes())
        name=row['name'];p=self.path(name)
        if p.exists():name=alternate(name,key);p=self.path(name)
        check(not p.exists(),'Копия уже восстановлена')
        body=hist/(key+'.bin')
        check(not body.is_symlink() and stamp(body)==row['hash'])
        p.parent.mkdir(mode=0o700,parents=True,exist_ok=True)
        copy=self.base/'staging'/uid();shutil.copyfile(body,copy)
        try:os.link(copy,self.path(name))
        finally:copy.unlink(missing_ok=True)
        return dict(name=name)
    def install(self,name,old,new,src=None):
        p=self.path(name)
        check(stamp(p)==old,'Файл уже изменился. Повторите сверку.')
        if old==new:return
        if new:check(src and stamp(src)==new,'Сумма файла не совпадает')
        p.parent.mkdir(mode=0o700,parents=True,exist_ok=True)
        if not old:
            os.link(src,self.path(name));src.unlink();return
        # Retain the previous version before an atomic replacement, with no missing-file interval.
        key=uid();hist=self.base/'archive';back=hist/(key+'.bin')
        meta=hist/(key+'.json')
        if new:
            try:
                with self.path(name).open('rb') as f,back.open('xb') as out:
                    shutil.copyfileobj(f,out,BLOCK);out.flush();os.fsync(out.fileno())
                check(stamp(back)==old,'Файл изменился во время копирования')
                atomic(meta,dump(dict(time=now(),key=key,name=name,hash=old)))
                check(stamp(self.path(name))==old,'Файл уже изменился')
                os.replace(src,p)
            except Exception:
                meta.unlink(missing_ok=True);back.unlink(missing_ok=True)
                raise
            return
        os.replace(self.path(name),back)
        try:
            actual=stamp(back)
            atomic(meta,dump(dict(time=now(),key=key,name=name,hash=actual)))
            check(actual==old,'Файл уже изменился')
        except Exception:
            if not p.exists():os.link(back,p);back.unlink();meta.unlink(missing_ok=True)
            raise
    def exchange(self,d,actor,write):
        op=d['op']
        if op=='catalog':return self.scan()
        name=d['name'];p=self.path(name)
        if op=='fetch':
            check(p.exists())
            off=d.get('offset',0);check(type(off)==int and 0<=off<=p.stat().st_size)
            with p.open('rb') as f:
                f.seek(off);b=f.read(BLOCK)
            return dict(data=base64.b64encode(b).decode())
        check(write,'Эта роль доступна только для чтения')
        old=d['base'];new=d['hash']
        check(all(isinstance(h,str) and (not h or re.fullmatch('[0-9a-f]{64}',h)) for h in (old,new)))
        if op=='archive':
            check(old and not new)
            if p.exists():self.install(name,old,'')
            return dict(ok=True)
        check(op=='publish' and new)
        off=d['offset'];size=d['size']
        check(type(off)==type(size)==int and 0<=off<=size<=BIG)
        stage=self.base/'staging'/sha(dump([actor,name]))
        if off==0:
            current=stamp(p)
            if current==new:return dict(ok=True)
            check(current==old,'На другой стороне есть новая версия')
        b=base64.b64decode(d['data'],validate=True)
        check(len(b)==min(BLOCK,size-off))
        check(not stage.is_symlink())
        if off:check(stage.is_file() and stage.stat().st_size==off)
        check(shutil.disk_usage(self.base).free>len(b)+8*1024**2,'Не хватает места')
        with stage.open('ab' if off else 'wb') as f:f.write(b)
        if off+len(b)==size:
            try:self.install(name,old,new,stage)
            finally:stage.unlink(missing_ok=True)
            return dict(ok=True)
        return dict(offset=off+len(b))
def alternate(name,h):
    stem,ext=name.rsplit('.',1)
    return stem+' (копия '+h[:10]+').'+ext

class Mirror:
    def __init__(self,tree,call,device,write):
        self.tree=tree;self.call=call;self.write=write
        self.book=tree.base/('mirror-'+sha(device.encode())+'.json')
    def pull(self,name,before,digest,size):
        if not digest:
            self.tree.install(name,before,'');return
        check(0<=size<=BIG and shutil.disk_usage(self.tree.base).free>size+8*1024**2,'Нет места для файла')
        stage=self.tree.base/'staging'/uid()
        try:
            with stage.open('xb') as f:
                while f.tell()<size:
                    v=self.call(dict(op='fetch',name=name,offset=f.tell()))
                    b=base64.b64decode(v['data'],validate=True)
                    check(len(b)==min(BLOCK,size-f.tell()))
                    f.write(b)
            self.tree.install(name,before,digest,stage)
        finally:stage.unlink(missing_ok=True)
    def push(self,key,before,digest,size):
        req=dict(name=key,base=before,hash=digest)
        if not digest:
            check(self.call(dict(op='archive',**req))['ok']);return
        with self.tree.path(key).open('rb') as f:
            off=0
            while True:
                r=self.call(dict(op='publish',offset=off,size=size,data=base64.b64encode(f.read(BLOCK)).decode(),**req))
                if r.get('ok'):break
                off+=BLOCK;check(off==r['offset'] and off<size)
    def tick(self):
        state=json.loads(self.book.read_bytes()) if self.book.exists() else {}
        report=self.tree.scan();local=report['items'];listing=self.call(dict(op='catalog'));remote=listing['items']
        blocked=set(report['blocked']+listing.get('blocked',[]))
        count=conflicts=0;needs=False;before=dict(state)
        for k in sorted(set(state)|set(local)|set(remote)):
            check(valid(k,self.tree.allowed))
            a,sz=local.get(k,('',0));b,rsize=remote.get(k,('',0));base=state.get(k,'')
            if k in blocked or any('/'.join(k.split('/')[:i])+'/' in blocked for i in range(1,k.count('/')+1)):
                continue
            if a==b:pass
            elif not self.write and a and a!=base:
                # Do not publish a reader's private changes, or recursively copy them.
                conflicts+=1
                continue
            elif a==base or (not self.write and not a):
                self.pull(k,a,b,rsize);count+=1
            elif b==base and self.write:
                if not a:check(not self.tree.path(k).exists(),'Локальный файл изменился')
                self.push(k,b,a,sz);b=a;count+=1
            else:
                if a:
                    other=alternate(k,a);p=self.tree.path(other)
                    if not p.exists():
                        p.parent.mkdir(parents=True,exist_ok=True)
                        with self.tree.path(k).open('rb') as src,p.open('xb') as dst:shutil.copyfileobj(src,dst)
                    check(stamp(p)==a,'Совпадение имён копий')
                    if self.write:self.push(other,'',a,sz)
                self.pull(k,a,b,rsize);conflicts+=1
            if b:state[k]=b
            else:state.pop(k,None)
            if count+conflicts>=100:needs=True;break
        if state!=before:atomic(self.book,dump(state))
        return dict(changed=count,conflicts=conflicts,more=needs,skips=report['skips'],path=str(self.tree.base/'data'),files=len(state))

