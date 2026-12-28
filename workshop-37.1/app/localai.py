"""Local, bounded GGUF inspection. Never interpret templates or execute model code here."""
import functools, hashlib, math, os, re, struct, sys, threading, time
from pathlib import Path
from project import check

MIB = 1 << 20
BUDGETS = (0,1024,2048,4096,6144,8192,12288,16384,20480,24576,32768,49152,65536,98304,131072)
CONTEXTS = (1024,2048,4096,8192,16384)
KNOWN = {
    'qwen2.5-1.5b-instruct-q4_k_m.gguf':(1117320736,'6a1a2eb6d15622bf3c96857206351ba97e1af16c30d7a74ee38970e434e9407e'),
    # HF LFS sha256, huihui-ai/Huihui-Qwen3.8-27B-abliterated-GGUF (24 Dec 2026)
    'huihui-qwen3.8-27b-abliterated-ud-dw-q4_k_s.gguf':
        (15624084384,'f10c26c7d07b056bccc60e09ec427a0861a7df554519e97ffd115f5f45900176')
}

def policy(d):
    mem,ctx,layers = (d.get(k,v) for k,v in [('budget',0),('ctx',2048),('layers',-1)])
    check(all(type(n) is int for n in (mem,ctx,layers)) and mem in BUDGETS and ctx in CONTEXTS and -1<=layers<=256,
          'Проверьте лимит ОЗУ, контекст и число слоёв')
    return mem,ctx,layers

def memory():
    """Bytes of physical memory. Respect Linux v2 cgroup headroom; never count swap."""
    if sys.platform=='win32':
        import ctypes as c
        d=(c.c_ulonglong*8)()
        d[0]=64
        if c.windll.kernel32.GlobalMemoryStatusEx(c.byref(d)):return d[1],d[2]
        return 0,0
    try:
        s=Path('/proc/meminfo').read_text()
        total,free=(int(re.search(k+r':\s+(\d+)',s)[1])*1024 for k in ('MemTotal','MemAvailable'))
    except Exception:return 0,0
    cg=Path('/sys/fs/cgroup')
    try:
        limit=int((cg/'memory.max').read_text())
        used=int((cg/'memory.current').read_text())
        # The inactive file cache can be reclaimed, shared memory cannot.
        stats=dict(line.split() for line in (cg/'memory.stat').read_text().splitlines())
        reclaim=min(used,int(stats.get('inactive_file',0)))
        total=min(total,limit)
        free=min(free,total,max(0,limit-used+reclaim))
    except (OSError,ValueError):pass
    return total,free

def stamp(p):
    check(p.is_absolute() and p.suffix.lower()=='.gguf' and p.resolve()==p and not p.is_symlink() and p.is_file(),
          'Выберите обычный файл GGUF без ссылок')
    st=p.stat()
    return (st.st_dev,st.st_ino,st.st_size,st.st_mtime_ns,st.st_ctime_ns)

def ident(sig):
    return hashlib.sha256(repr(sig).encode()).hexdigest()[:24]

def scan(root):
    if not root.is_dir() or root.resolve()!=root:return []
    found=[]
    for p in root.iterdir():
        if p.suffix.lower()!='.gguf' or p.name.startswith('.') or p.name.lower().startswith('mmproj'):continue
        try:stamp(p)
        except (ValueError,OSError,RuntimeError):continue
        found.append(p)
    return sorted(found,key=lambda p:(p.name.casefold(),p.name))

def scan_folders(folders,existing=()):
    """First directory wins at startup. A rescan must not invalidate prepared model indices."""
    models=list(existing)
    known={m.name.casefold() for m in models}
    for folder in folders:
        if len(models)>=64:break
        for model in scan(folder):
            name=model.name.casefold()
            if name in known:continue
            models.append(model)
            known.add(name)
            if len(models)>=64:break
    return models

def expected(p):
    ref=KNOWN.get(p.name.lower())
    if ref:check(p.stat().st_size==ref[0],'Размер модели не совпадает с опубликованным')
    side=p.with_name(p.name+'.sha256')
    if side.exists() or side.is_symlink():
        check(side.resolve()==side and side.is_file() and side.stat().st_size<=2048,'Некорректный файл .sha256')
        with side.open('rb') as f:line=f.read(2049).strip()
        check(len(line)<=2048 and re.fullmatch(rb'[0-9a-fA-F]{64}(?:[ \t]+[^\r\n]+)?',line),'Некорректный SHA-256 рядом с GGUF')
        val=line[:64].decode().lower()
        check(not ref or val==ref[1],'Конфликт контрольных сумм')
        return val
    return ref[1] if ref else ''

_hashes={}
_hash_lock=threading.Lock()
_progress={}

def progress():
    return _progress.copy()

def verify(p,stop,supplied='',force=False):
    """Block mismatching files, including subsequent loads of the same file revision."""
    global _progress
    check(isinstance(supplied,str) and re.fullmatch(r'(?:[A-Fa-f0-9]{64})?',supplied),'Нужно ровно 64 цифры SHA-256 в шестнадцатеричной записи')
    check(_hash_lock.acquire(False),'Проверка модели уже запущена')
    try:
        sig=stamp(p)
        ref=expected(p)
        prior=_hashes.get(p)
        if prior and prior[0]!=sig:prior=None
        goal=supplied.lower() or ref or (prior[2] if prior else '')
        if prior and not force:
            digest=prior[1]
        else:
            h=hashlib.sha256()
            total=sig[2];done=0
            with p.open('rb') as f:
                while done<total:
                    check(not stop.is_set(),'Проверка отменена')
                    block=f.read(min(4*MIB,total-done))
                    check(block,'Размер файла изменился')
                    h.update(block);done+=len(block)
                    _progress=dict(name=p.name,done=done,total=total)
            digest=h.hexdigest()
        check(sig==stamp(p) and not stop.is_set(),'Файл изменился или проверка отменена')
        ok=(not ref or digest==ref) and (not goal or digest==goal)
        _hashes[p]=(sig,digest,goal,ok)
        check(ok,'SHA-256 не совпал. Загрузка заблокирована. Проверьте файл и эталон.')
        return dict(digest=digest,matched=bool(goal),stamp=ident(sig))
    finally:
        _progress={}
        _hash_lock.release()

# GGUF fixed-size scalar entries; tensors use different ggml_type codes.
TYPES={0:'B',1:'b',2:'H',3:'h',4:'I',5:'i',6:'f',7:'?',10:'Q',11:'q',12:'d'}
BLOCKS={0:(1,4),1:(1,2),2:(32,18),3:(32,20),6:(32,22),7:(32,24),8:(32,34),
        10:(256,84),11:(256,110),12:(256,144),13:(256,176),14:(256,210),15:(256,292),30:(1,2)}
BAD='Файл GGUF повреждён или формат не поддерживается'

@functools.lru_cache(96)
def metadata(p,sig):
    """Skip tokenizer arrays in bounded memory. Use actual tensor offsets for layer estimates."""
    size=sig[2]
    with p.open('rb') as f:
        end=min(128*MIB,size)
        def read(n):
            check(0<=n<=4096 and f.tell()+n<=end,BAD)
            data=f.read(n)
            check(len(data)==n,BAD)
            return data
        def skip(n):
            check(0<=n<=end-f.tell(),BAD)
            f.seek(n,1)
        def num(t):
            return struct.unpack('<'+t,read(struct.calcsize('<'+t)))[0]
        def string(keep):
            n=num('Q')
            if keep:return read(n).decode('utf8')
            skip(n)
        magic,version,count,nkeys=struct.unpack('<4sIQQ',read(24))
        check(magic==b'GGUF' and version in (2,3) and 0<count<=100000 and 0<nkeys<=16384,BAD)
        props={};strings=0
        for _ in range(nkeys):
            key=string(True);kind=num('I')
            if kind in TYPES:props[key]=num(TYPES[kind])
            elif kind==8:
                val=string(key in ('general.architecture','general.name','general.type'))
                if val is not None:props[key]=val
            elif kind==9:
                sub,n=num('I'),num('Q')
                if sub==8:
                    strings+=n
                    check(strings<=1500000,BAD)
                    for _ in range(n):string(False)
                else:
                    check(sub in TYPES,BAD)
                    skip(n*struct.calcsize('<'+TYPES[sub]))
            else:raise ValueError(BAD)
        arch=props.get('general.architecture','')
        check(isinstance(arch,str) and re.fullmatch('[A-Za-z0-9_-]{1,64}',arch),BAD)
        check(arch!='clip' and props.get('general.type','model')=='model' and not p.name.lower().startswith('mmproj'),'Это отдельный компонент модели')
        check(props.get('split.count',1)==1,'Нужен единый GGUF без разбиения на части')
        def param(key,default=0):
            value=props.get(arch+'.'+key,default)
            return value if type(value)==int and 0<value<2**31 else default
        layers=param('block_count')
        check(1<=layers<=512,'Не определено число слоёв GGUF')
        align=props.get('general.alignment',32)
        check(type(align)==int and 1<=align<=4096 and not align&(align-1),BAD)
        tensors=[]
        for _ in range(count):
            name=string(True)
            dims=num('I')
            check(1<=dims<=4,BAD)
            shape=[num('Q') for _ in range(dims)]
            check(all(0<v<=2**32 for v in shape),BAD)
            fmt,offset=num('I'),num('Q')
            check(offset%align==0 and fmt<256,BAD)
            length=1
            if fmt in BLOCKS:
                block,width=BLOCKS[fmt]
                length=(math.prod(shape)+block-1)//block*width
            match=re.match(r'blk\.(\d+)\.',name)
            tensors.append((offset,length,int(match[1]) if match else -1))
        data=(f.tell()+align-1)//align*align
        tensors.sort()
        weights=[0]*layers
        for i,(off,length,layer) in enumerate(tensors):
            span=(tensors[i+1][0] if i+1<count else size-data)-off
            check(span>=length and layer<layers,BAD)
            if layer>=0:weights[layer]+=span
        check(stamp(p)==sig,'Файл был изменён')
        heads=param('attention.head_count',1)
        kv=param('attention.head_count_kv',heads)
        dim=param('embedding_length')//heads or 128
        perToken=2*kv*(param('attention.key_length',dim)+param('attention.value_length',dim))
        # Hybrid Qwen 3.5/3.8 uses a full attention layer every four blocks plus recurrent state.
        hybrid=arch in ('qwen35','qwen35moe')
        return dict(arch=arch,blocks=layers,context=param('context_length',2048),weights=tuple(weights),
                    kv=perToken*(math.ceil(layers/4) if hybrid else layers),hybrid=hybrid,
                    title=str(props.get('general.name',p.stem))[:150])

def inspect(p):
    sig=stamp(p)
    ref=expected(p)
    h=_hashes.get(p)
    if h and h[0]!=sig:h=None
    meta=metadata(p,sig)
    locked=bool(h and (not h[3] or ref and h[1]!=ref))
    return dict(**meta,stamp=ident(sig),size=sig[2],reference=ref,locked=locked,
                digest=h[1] if h else '',matched=bool(h and h[2] and not locked))

def plan(meta,free,budget=0,ctx=2048,layers=-1,cards=(),accelerated=False):
    """All budgets in MiB. Keep OS, load-time, KV and GPU scratch reserves separate."""
    n=meta['blocks']
    reserve=max(1024,min(4096,math.ceil(free*.12)))
    cap=min(budget or 131072,max(0,free-reserve))
    card=cards[0] if len(cards)==1 and accelerated else None
    if card and (card.get('source')!='nvidia-smi' or (card.get('temp') or 0)>=85):card=None
    vfree=int(card.get('free') or 0) if card else 0
    usable=max(0,vfree-max(768,math.ceil((card.get('total') or vfree)*.12) if card else 0))
    size=math.ceil(meta['size']/MIB)
    kv=math.ceil(meta['kv']*ctx/MIB)+(384 if meta['hybrid'] else 0)
    overhead=1024+kv+math.ceil(ctx/16)+min(2048,math.ceil(size*.055))
    cpu=size+overhead
    moved=0;count=0
    for weight in reversed(meta['weights']):
        if not weight or (layers>=0 and count>=layers):break
        if math.ceil((moved+weight)/MIB)+kv+768>usable:break
        count+=1;moved+=weight
    need=cpu-int(moved/MIB)+(512 if count else 0)
    if need>cpu and need>cap and layers==-1:count=0;need=cpu;moved=0
    vram=math.ceil(moved/MIB)+kv+768 if count else 0
    why=''
    if meta['locked']:why='Заблокировано после несовпадения SHA-256'
    elif ctx>meta['context']:why='Уменьшите контекст до '+str(meta['context'])+' токенов'
    elif layers>0 and count!=layers:why='Недоступно указанное число слоёв GPU. Укажите «Авто» или CPU.'
    elif cap<need:why=f'Не хватает {need-cap:,} МиБ ОЗУ с учётом лимита и резерва'.replace(',',' ')
    return dict(ready=not why,reason=why,need=need,cap=cap,cpuNeed=cpu,cpu=cpu<=cap and not meta['locked'] and ctx<=meta['context'],
                reserve=reserve,vram=vram,gpu=bool(count),layers=count,kvMiB=kv,ctx=ctx,
                route=f'GPU {count}/{n} + CPU' if count else 'CPU')

def catalog(paths,cards,ram,budget=0,ctx=2048,layers=-1,accelerated=False):
    models=[]
    for i,p in enumerate(paths):
        check(isinstance(p,Path),BAD)
        row=dict(index=i,name=p.name,valid=False,ready=False,cpu=False,gpu=False,need=0,mib=0,reason=BAD)
        try:
            row['mib']=round(p.stat().st_size/MIB,1)
            meta=inspect(p)
            settings=plan(meta,ram,budget,ctx,layers,cards,accelerated)
            row.update({k:v for k,v in meta.items() if k!='weights'},valid=True)
            row.update(settings)
        except (OSError,RuntimeError):row['reason']='Файл недоступен'
        except (ValueError,OverflowError,struct.error) as e:
            if type(e)==ValueError:row['reason']=str(e)[:160]
        models.append(row)
    best=max((x for x in models if x['ready']),key=lambda x:(x['gpu'],x['size']),default=None)
    return dict(models=models,selected=best['index'] if best else None,ram=ram,budget=budget)

