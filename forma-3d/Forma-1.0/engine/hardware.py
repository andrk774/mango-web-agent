"""Hardware inventory and the offline image model policy. No Torch needed in launcher."""
# The portable interpreter points at the base engine in python313._pth.
# Put the side-by-side update first, including in spawned workers.
if __name__ == '__main__':
    import sys
    from pathlib import Path
    sys.path.insert(0, str(Path(__file__).resolve().parent))
from pathlib import Path
import csv, ctypes, json, os, re, shutil, subprocess, sys
HERE=Path(__file__).resolve().parent
HOME=Path.home()/'.mango-forma'/'gpu'
LABELS={'trellis':'TRELLIS.2','hunyuan':'Hunyuan3D 2.1','triposg':'TripoSG','triposr':'TripoSR','shap-e':'Shap-E'}
# MiB. A nominal 24 GB board may report slightly less physical memory.
LIMITS={'trellis':(24000,22000),'hunyuan':(10000,10000),'triposg':(8000,7600)}
WIN=os.name=='nt'
def system_exe(name):
    if WIN:
        for d in (Path(os.environ.get('SystemRoot',r'C:\Windows'))/'System32',
                  Path(os.environ.get('ProgramFiles',r'C:\Program Files'))/'NVIDIA Corporation'/'NVSMI'):
            p=d/(name+'.exe')
            if p.is_file():return str(p)
        return None
    if name=='nvidia-smi' and Path('/usr/lib/wsl/lib/nvidia-smi').is_file():
        return '/usr/lib/wsl/lib/nvidia-smi'
    return shutil.which(name)

def parse_smi(text):
    cards=[]
    for row in csv.reader(text.splitlines(),skipinitialspace=True):
        if len(row) not in (4,5):continue
        uid,name,total,free,*cap=[i.strip() for i in row]
        if not re.fullmatch(r'GPU-[a-fA-F0-9-]+',uid):continue
        if not total.isdecimal():continue
        available=min(int(total),int(free)) if free.isdecimal() else None
        level=cap[0] if cap and re.fullmatch(r'\d+\.\d+',cap[0]) else None
        cards.append(dict(uid=uid,name=name,total=int(total),free=available,cuda=True,cap=level))
    return cards

def display_adapters():
    """DXGI_ADAPTER_DESC1.DedicatedVideoMemory is pointer sized even beyond 4 GiB."""
    if not WIN:
        for adapter in sorted(Path('/sys/class/drm').glob('card[0-9]*/device')):
            try:
                vendor=(adapter/'vendor').read_text().strip()
                name={'0x1002':'AMD','0x8086':'Intel','0x10de':'NVIDIA'}.get(vendor)
                if not name:continue
                size=adapter/'mem_info_vram_total'
                yield name+' '+(adapter/'device').read_text().strip(),int(size.read_text())//1048576 if size.is_file() else None
            except (OSError,ValueError):continue
        return
    import uuid
    C=ctypes
    P=C.c_void_p
    class Desc(C.Structure):
        _fields_=[('description',C.c_wchar*128),('id',C.c_uint32*4),('vram',C.c_size_t),
                  ('system',C.c_size_t),('shared',C.c_size_t),('luid',C.c_ubyte*8),('flags',C.c_uint32)]
    def com(p,slot,*params):
        address=C.cast(p,C.POINTER(C.POINTER(P)))[0][slot]
        return C.WINFUNCTYPE(C.c_long,P,*params)(address)
    iid=C.create_string_buffer(uuid.UUID('770aae78-f26f-4dba-a829-253c83d1b387').bytes_le)
    factory=P()
    lib=C.WinDLL('dxgi.dll',winmode=0x800)
    if lib.CreateDXGIFactory1(C.byref(iid),C.byref(factory))!=0:return
    try:
        for i in range(24):
            a=P()
            if com(factory,12,C.c_uint32,C.POINTER(P))(factory,i,C.byref(a))!=0:break
            try:
                d=Desc()
                if com(a,10,C.POINTER(Desc))(a,C.byref(d))==0 and not d.flags&2:
                    yield d.description,int(d.vram)//1048576
            finally:com(a,2)(a)
    finally:com(factory,2)(factory)

def detect():
    smi=system_exe('nvidia-smi')
    cards=[]
    if smi:
        for suffix in [',compute_cap','']:
            try:
                p=subprocess.run([smi,'--query-gpu=uuid,name,memory.total,memory.free'+suffix,
                                  '--format=csv,noheader,nounits'],capture_output=True,text=True,errors='replace',
                                  timeout=4,creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
                if p.returncode==0:
                    cards=parse_smi(p.stdout)
                    if cards:break
            except (OSError,subprocess.TimeoutExpired):break
    try:
        for name,total in display_adapters():
            if cards and 'nvidia' in name.lower() and any(c['cuda'] for c in cards):continue
            cards.append(dict(uid='',name=name,total=total,free=None,cuda=False,cap=None))
    except (AttributeError,OSError,ValueError):pass
    return cards

def vpython(root):
    return root/'env'/('Scripts/python.exe' if WIN else 'bin/python')

def installed(kind):
    if kind=='trellis' and WIN:
        exe=system_exe('wsl')
        if not exe or not (HOME/'trellis.wsl').is_file():return False
        try:
            result=subprocess.run([exe,'--exec','python3','-c',WSL_BOOT,str(HERE/'hardware.py'),'--verify-trellis'],
                stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=12,
                creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
            return result.returncode==0
        except (OSError,subprocess.TimeoutExpired):return False
    root=HOME/kind
    try:
        marker=json.loads((root/'ready.json').read_text(encoding='utf8'))
        return (marker['api']==1 and marker['kind']==kind and vpython(root).is_file()
                and (root/'src'/{'hunyuan':'hy3dshape','trellis':'trellis2','triposg':'triposg'}[kind]).is_dir()
                and bool(marker['weights']) and all((root/n).stat().st_size==size>0 for n,size in marker['weights'].items()))
    except (OSError,KeyError,ValueError,TypeError,AttributeError):return False

def plan(cards,available,requested='auto'):
    """Prefer a working engine on one card. Never add memory across GPUs."""
    routes=[]
    status={}
    for kind,(total,free) in LIMITS.items():
        cuda=[c for c in cards if c['cuda']]
        enough=[c for c in cuda if c['total']>=total]
        capable=[c for c in enough if kind!='trellis' or not c['cap'] or float(c['cap'])>=8]
        ready=[c for c in capable if c['free'] is not None and c['free']>=free]
        reason=('Нужен драйвер NVIDIA с CUDA' if not cuda else
                'Недостаточно видеопамяти' if not enough else
                'Нужна архитектура Ampere или новее' if not capable else
                'Недостаточно свободной видеопамяти или нет данных' if not ready else
                'Не установлен GPU-модуль' if not available.get(kind,False) else '')
        status[kind]=dict(name=LABELS[kind],installed=available.get(kind,False),reason=reason,minimum=total,freeMinimum=free)
        if not reason and requested in ('auto',kind):
            card=max(ready,key=lambda c:(c['free'],c['total']))
            routes.append((kind,card))
    routes.append(('triposr',None))
    return routes,status

def pick(requested='auto'):
    cards=detect()
    choices,states=plan(cards,{k:installed(k) for k in LIMITS},requested)
    selected,card=choices[0]
    public=[{k:v for k,v in c.items() if k!='uid'} for c in cards]
    return choices,dict(cards=public,engines=states,selected=selected,model=LABELS[selected],
                         device=card['name'] if card else 'CPU',platform=sys.platform)

# No command shell. The Windows caller passes paths as separate arguments.
WSL_BOOT="""import os,sys,subprocess,pathlib
def local(p):return subprocess.check_output(['wslpath','-u',p],text=True).strip()
args=sys.argv[1:]
args[0]=local(args[0])
for i,a in enumerate(args[:-1]):
    if a in ('--image','--right','--back','--left','--out','--watch','--dino'):args[i+1]=local(args[i+1])
exe=str(pathlib.Path.home()/'.mango-forma/gpu/trellis/env/bin/python') if '--engine' in args else sys.executable
os.execv(exe,[exe,'-X','utf8','-u',*args])
"""
def gpu_command(kind,card,args):
    script=str(HERE/'gpu_worker.py')
    task=[script,'--engine',kind,'--gpu',card['uid'],*args]
    if kind=='trellis' and WIN:
        return [system_exe('wsl'),'--exec','python3','-c',WSL_BOOT,*task,'--watch',args[args.index('--image')+1]]
    return [str(vpython(HOME/kind)),'-X','utf8','-u',*task]


if __name__=='__main__' and sys.argv[1:]==['--verify-trellis']:
    sys.exit(0 if not WIN and installed('trellis') else 1)
