"""Mango GPU Center. Local, read-only hardware probes. No driver installation or tuning."""
import localai as ai
import compute
from coreload import CoreMonitor
import csv,ctypes,sys,os,threading,time,sqlite3,contextlib,math,struct,subprocess,json,shutil
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from project import check,sha,now,dump
from engine import available
ROOT=Path(__file__).resolve().parent
WIN=sys.platform=='win32'
MIB=1024**2
TOOLS={
 'task': ('Task manager.exe','7b584d1c7b3c6fa79d63d473ad5e68a988a88ebe48c648bdf39ad9778ad49893'),
 'disk': ('wiztree.exe','c988e453fc003c78acfb59fc33d563b1fd105835c1fcad48fe6db44daca09018')}
def verify(tool,folder=ROOT.parent/'winrust'):
    check(tool in TOOLS)
    name,digest=TOOLS[tool];p=folder/name
    check(folder.resolve()==folder and p.resolve()==p and p.is_file() and p.stat().st_size<=4*MIB and sha(p.read_bytes())==digest,'Отсутствует или изменён компонент WinRust')
    return p
def installed(tool):
    try:verify(tool);return True
    except (OSError,ValueError):return False
def launch(tool):
    check(WIN,'Для запуска WinRust нужна Windows x64')
    path=verify(tool)
    try:os.startfile(str(path),cwd=str(path.parent))
    except OSError as e:raise ValueError('Windows не удалось открыть WinRust. Проверьте разрешения и запрос UAC.') from e
    return dict(opened=True)
def execute(args,seconds=4):
    work=Path(args[0]).resolve().parent
    out=subprocess.run(args,cwd=work,stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,check=True,timeout=seconds,creationflags=0x8000000 if WIN else 0)
    return out.stdout.decode('utf8','replace')[:262144]
def number(x,maxval=1e8):
    try:
        v=float(x)
        if 0<=v<=maxval and math.isfinite(v):return round(v,1)
    except (TypeError,ValueError):pass
    return None
def smi_csv(data):
    rows=[]
    for a in csv.reader(data.splitlines(),skipinitialspace=True):
        if len(a) not in (11,13) or not a[0].isdigit() or not a[1].strip():continue
        index,name,drv,load,temp,watts,mhz,memclock,used,total,free=a[:11]
        rows.append(dict(id='nv'+index,name=name.strip()[:110],driver=drv.strip()[:40],source='nvidia-smi',pci=compute.pci(a[11]) if len(a)==13 else '',powerLimit=number(a[12]) if len(a)==13 else None,
            load=number(load,100),temp=number(temp,200),watts=number(watts),mhz=number(mhz),memoryMHz=number(memclock),used=number(used),total=number(total),free=number(free)))
    return rows[:16]
def linux_cards(root=Path('/sys/class/drm')):
    def file(p):
        try:return p.read_text().strip()
        except OSError:return ''
    def metric(path,unit=1):
        try:return number(float(file(path))/unit)
        except ValueError:return None
    result=[]
    for card in sorted(root.glob('card[0-9]*')):
        d=card/'device'
        if not card.name[4:].isdigit() or not (d/'vendor').is_file():continue
        vendor={'0x1002':'AMD','0x8086':'Intel','0x10de':'NVIDIA'}.get(file(d/'vendor'),'GPU')
        hw=next((d/'hwmon').glob('hwmon*'),d)
        total=metric(d/'mem_info_vram_total',MIB);used=metric(d/'mem_info_vram_used',MIB)
        power=metric(hw/'power1_average',1e6)
        result.append(dict(id=card.name,name=vendor+' '+file(d/'device'),driver=(d/'driver').resolve().name if (d/'driver').exists() else '',source='Linux DRM',
             load=metric(d/'gpu_busy_percent'),temp=metric(hw/'temp1_input',1000),watts=power if power is not None else metric(hw/'power1_input',1e6),powerLimit=metric(hw/'power1_cap',1e6),
             mhz=metric(hw/'freq1_input',1e6),memoryMHz=metric(hw/'freq2_input',1e6),used=used,total=total,free=round(max(0,total-used),1) if total and used is not None else None))
    return result
def windows_display(system):
    exe=system/'WindowsPowerShell/v1.0/powershell.exe'
    cmd="[Console]::OutputEncoding=[Text.Encoding]::UTF8; Get-CimInstance -ClassName Win32_VideoController | Select-Object Name,DriverVersion | ConvertTo-Json -Compress"
    rows=json.loads(execute([str(exe),'-NoProfile','-NonInteractive','-Command',cmd],5))
    if type(rows)==dict:rows=[rows]
    return [dict(id='win'+str(i),name=str(r['Name'])[:110],driver=str(r['DriverVersion'])[:40],source='Windows CIM') for i,r in enumerate(rows[:16])]
def cpu_ticks():
    try:
        if WIN:
            idle,kernel,user=(ctypes.c_ulonglong() for _ in range(3))
            if ctypes.windll.kernel32.GetSystemTimes(ctypes.byref(idle),ctypes.byref(kernel),ctypes.byref(user)):
                return idle.value,kernel.value+user.value
        else:
            with open('/proc/stat') as f:values=list(map(int,f.readline().split()[1:9]))
            return values[3]+values[4],sum(values)
    except (IndexError,OSError,ValueError,AttributeError):pass
    return None
def sample():
    if WIN:
        system=Path(os.environ['SystemRoot'])/'System32'
        search=[system/'nvidia-smi.exe',Path(os.environ.get('ProgramFiles',r'C:\Program Files'))/'NVIDIA Corporation/NVSMI/nvidia-smi.exe']
    else:search=[Path('/usr/bin/nvidia-smi'),Path('/usr/local/bin/nvidia-smi')]
    problem=''
    for exe in search:
        if exe.is_file():
            try:
                query='--query-gpu=index,name,driver_version,utilization.gpu,temperature.gpu,power.draw,clocks.gr,clocks.mem,memory.used,memory.total,memory.free'
                for extra in (',pci.bus_id,power.limit',''):
                    try:
                        rows=smi_csv(execute([str(exe),query+extra,'--format=csv,noheader,nounits']))
                    except subprocess.CalledProcessError:
                        continue
                    if rows:return rows,''
            except (ValueError,subprocess.SubprocessError,OSError):pass
            problem='nvidia-smi не вернул показания. '
    try:rows=windows_display(system) if WIN else linux_cards()
    except (ValueError,KeyError,TypeError,subprocess.SubprocessError,OSError):rows=[]
    return rows,problem+('' if rows else 'Нет показаний видеокарты. Доступны CPU и проверка рендера браузера.')
def probe(kind):
    try:
        line=execute([sys.executable,'-I','-B',str(ROOT/'gpudiag.py'),kind],10).strip().splitlines()[-1]
        return json.loads(line)
    except Exception:return dict(ok=False,detail='Проверка не завершилась')
def model_plan(paths,rows,ram,budget=0):
    return ai.catalog(paths,rows,ram,budget,accelerated=True)

class Center:
    def __init__(self,app,infer):
        self.app=app;self.infer=infer;self.lock=threading.Lock();self.stamp=-1e9;self.data=None
        self.engine_lock=threading.Lock();self.engine=None;self.owner=None;self.lastlog=-1e9;self.quality='normal';self.diag_lock=threading.Lock();self.report={}
        self.store_error='';self.last_run=None
        self.compute=compute.Manager(self)
        self.cores=CoreMonitor()
        self.ticks=cpu_ticks();self.cpu=None;self.cpu_stamp=-1e9
    def cpu_load(self):
        with self.lock:
            if time.monotonic()-self.cpu_stamp>=1:
                last=self.ticks;self.ticks=cpu_ticks();self.cpu_stamp=time.monotonic()
                if self.ticks and last and self.ticks[1]>last[1]:
                    self.cpu=number(100*(1-(self.ticks[0]-last[0])/(self.ticks[1]-last[1])),100)
                elif not self.ticks:self.cpu=None
            return self.cpu
    def snapshot(self):
        with self.lock:
            if time.monotonic()-self.stamp>=3:
                cards,note=sample()
                self.data=dict(cards=cards,note=note,at=now())
                self.stamp=time.monotonic()
            return self.data
    def capabilities(self):
        with self.engine_lock:
            if self.engine is None:self.engine=probe('llama')
            return self.engine
    def plan(self,memory,ctx=2048,layers=-1):
        runtime=self.capabilities()
        result=ai.catalog(self.app.models,self.snapshot()['cards'],available()//MIB,memory,ctx,layers,runtime.get('detail')=='GPU + CPU')
        return dict(**result,runtime=runtime)
    def choose(self,memory):
        profile,cap=self.compute.applied()
        if profile:
            rows=self.compute.overview(profile,compute.limit(memory,cap),False)['models']
            ready=[m for m in rows if m['ready']]
            check(ready,'Нет подходящего GGUF в текущем лимите памяти')
            return max(ready,key=lambda m:(m['gpu'],self.app.models[m['index']].stat().st_size))['index']
        k=self.plan(memory)['selected']
        check(k is not None,'Нет подходящего GGUF в текущем лимите памяти')
        return k
    def route(self,model,prompt,stop,seconds=80,limit=220,memory=0,ctx=None,layers=-1,stamp=""):
        if hasattr(self.app,'require_feature'):self.app.require_feature('model')
        cards=self.snapshot()['cards'] if layers!=0 else []
        profile,cap=self.compute.applied()
        tuned=bool(profile and layers==-1)
        if tuned:
            cards=compute.cool(cards)
            memory=compute.limit(memory,cap)
        accelerated=bool(cards and self.capabilities().get('detail')=='GPU + CPU')
        settings=dict(accelerated=accelerated,layers=layers,ctx=2048 if ctx is None else ctx,
                      cards=cards,stamp=stamp,refresh=lambda:compute.cool(sample()[0]) if tuned else sample()[0])
        if tuned:
            choice=compute.tune(ai.inspect(model.absolute()),available()//MIB,cards,accelerated,profile,memory,ctx)
            check(choice['ready'],choice['reason'])
            settings.update(threads=choice['threads'],batch=choice['batch'],ctx=choice['ctx'])
        try:
            answer=self.infer(model,prompt,stop,seconds,limit,memory,gpu=settings)
            self.last_run=dict(name=model.name,at=now(),device=answer.get('backend','CPU'))
            return answer
        except Exception:
            self.last_run=dict(name=model.name,at=now(),device='Ошибка или остановка')
            raise
    def render_mode(self):
        if self.quality!='auto':return self.quality
        cards=self.snapshot()['cards']
        profile,_=self.compute.applied()
        if profile and compute.visual(cards,available()//MIB,profile)['forma']=='fast':
            return 'fast'
        busy=any((r.get('load') or 0)>=88 or (r.get('temp') or 0)>=82 or (r.get('free') is not None and r['free']<1024) for r in cards)
        return 'fast' if busy else 'auto'
    @contextlib.contextmanager
    def storage(self,v):
        path=v.folder/'gpu.sqlite'
        check(path.resolve()==path)
        with contextlib.closing(sqlite3.connect(path,timeout=3)) as s:
            with s:
                s.execute('PRAGMA trusted_schema=OFF')
                s.execute('CREATE TABLE IF NOT EXISTS samples(seq INTEGER PRIMARY KEY AUTOINCREMENT, stamp TEXT, value TEXT)')
                s.execute('CREATE TABLE IF NOT EXISTS tests(seq INTEGER PRIMARY KEY AUTOINCREMENT, stamp TEXT, value TEXT)')
                yield s
    def record(self,v):
        # Called inside the authenticated owner's periodic sync loop.
        if self.owner!=v.ident or time.monotonic()-self.lastlog<10:return
        data=self.snapshot()
        try:
            if data['cards']:
                with self.storage(v) as s:
                    s.execute('INSERT INTO samples(stamp,value) VALUES(?,?)',(data['at'],dump(data['cards']).decode()))
                    s.execute('DELETE FROM samples WHERE seq<=(SELECT max(seq)-720 FROM samples)')
            self.lastlog=time.monotonic();self.store_error=''
        except (ValueError,sqlite3.Error,OSError):self.store_error='Не удалось сохранить замер. Проверьте права и место на диске.'
    def command(self,d):
        op=d.get('op')
        if op in ('computeInfo','computeApply','computeReset','computeTensor','computeCompare','computeStatus','computeStop'):
            return self.compute.command(d)
        if op=='cores':return dict(cores=self.cores.sample())
        if op=='sample':
            disk=shutil.disk_usage(self.app.p.root)
            snapshot=self.snapshot()
            total,free=ai.memory()
            return dict(**snapshot,alarms={c['id']:compute.warnings(c) for c in snapshot['cards']},cpu=self.cpu_load(),cores=self.cores.sample(),disk=disk.free//MIB,
                        ram=free//MIB if total else None,ramTotal=total//MIB if total else None,quality=self.quality,last=self.last_run,error=self.store_error)
        if op=='setup':
            return dict(windows=WIN,tools={k:installed(k) for k in TOOLS},diagnostics=self.report,editors=__import__('drafts').available())
        if op=='diagnose':
            check(self.diag_lock.acquire(False),'Проверка уже идёт')
            try:
                names=['opengl','vulkan','cuda','llama']
                with ThreadPoolExecutor(max_workers=4) as pool:self.report=dict(zip(names,pool.map(probe,names)))
                return self.report
            finally:self.diag_lock.release()
        if op=='models':
            ai.policy(d)
            return self.plan(d['budget'])
        if op=='quality':
            check(d['quality'] in ['normal','auto','fast'])
            self.quality=d['quality'];return dict(mode=self.render_mode())
        if op=='winrust':
            check(d.get('confirm') is True)
            return launch(d['tool'])
        check(op in ('history','record','test'))
        sync=self.app.sync
        with sync.guard:
            profile=sync.profile.authorize();v=sync.vault(profile['id'])
            if op=='record':
                check(type(d.get('on'))==bool)
                self.owner=v.ident if d['on'] else None
                if self.owner:
                    self.lastlog=-1e9;self.record(v);sync.monitor_start()
            with self.storage(v) as s:
                if op=='test':
                    test=d['result']
                    check(type(test)==dict and type(test.get('renderer'))==str and len(test['renderer'])<=240)
                    ms=number(test.get('ms'),60000);check(ms and type(test.get('frames'))==int and 0<test['frames']<=120)
                    body=dict(renderer=test['renderer'],ms=ms,frames=test['frames'])
                    s.execute('INSERT INTO tests(stamp,value) VALUES(?,?)',(now(),dump(body).decode()))
                    s.execute('DELETE FROM tests WHERE seq<=(SELECT max(seq)-50 FROM tests)')
                def rows(table):
                    return [dict(at=t,data=json.loads(b)) for t,b in s.execute('SELECT stamp,value FROM '+table+' ORDER BY seq DESC')]
                return dict(on=self.owner==v.ident,id=v.ident[:12],history=rows('samples'),tests=rows('tests'))

