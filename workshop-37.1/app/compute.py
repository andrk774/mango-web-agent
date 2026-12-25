"""Session-scoped resource profiles and local benchmarks for GPU Center."""
import json
import math
import os
import re
import subprocess
import sys
import threading
import time
from pathlib import Path

import localai as ai
from project import check, now

ROOT = Path(__file__).resolve().parent
PROFILES = ('balanced', 'quiet', 'speed')
PROMPT = ('Mango local benchmark. List the next numbers in the sequence: '
          + ', '.join(str(i) for i in range(1, 65)))


def pci(value):
    match = re.fullmatch(r'([0-9a-f]{4,8}):([0-9a-f]{2}:[0-9a-f]{2}\.[0-7])',str(value).lower())
    return f'{int(match[1],16):04x}:{match[2]}' if match else ''


def warnings(card):
    result = []
    if (card.get('temp') or 0) >= 82:
        result.append('Температура от 82 °C')
    if card.get('powerLimit') and (card.get('watts') or 0) >= card['powerLimit']*.95:
        result.append('Потребление от 95% лимита')
    if card.get('free') is not None and card['free'] < 1024:
        result.append('Свободно менее 1 ГиБ видеопамяти')
    if (card.get('load') or 0) >= 92:
        result.append('Загрузка от 92%')
    return result


def cool(cards):
    return cards if len(cards)==1 and not warnings(cards[0]) else []


def limit(memory,cap):
    return min(memory,cap) if memory and cap else (memory or cap)


def threads():
    cpus = getattr(os,'process_cpu_count',os.cpu_count)() or 1
    try:
        cpus = min(cpus,len(os.sched_getaffinity(0)))
        quota,period = Path('/sys/fs/cgroup/cpu.max').read_text().split()
        cpus = min(cpus, math.ceil(int(quota)/int(period)))
    except (OSError,ValueError,ZeroDivisionError,AttributeError):
        pass
    return max(1,cpus)


def tune(meta, free, cards, accelerated, profile, budget=0, ctx=None):
    check(profile in PROFILES)
    usable = cool(cards)
    maximum = {'quiet':2048,'balanced':4096,'speed':8192}[profile]
    options = [ctx] if ctx is not None else [x for x in reversed(ai.CONTEXTS) if x<=maximum]
    for size in options:
        plan = ai.plan(meta,free,budget,size,-1,usable,accelerated)
        if plan['ready']:
            break
    cpus = threads()
    workers = {'quiet':min(4,max(1,cpus//2)), 'balanced':min(8,max(1,cpus-1)), 'speed':min(12,cpus)}[profile]
    tight = plan['cap']-plan['need'] < 1024
    batch = 64 if tight or profile=='quiet' else 512 if profile=='speed' and plan['gpu'] else 256
    return dict(plan,threads=workers,batch=batch)


def visual(cards, free, profile):
    check(profile in PROFILES)
    # The browser and image runtime may choose different adapters. Never sum their memory.
    vram = min((card.get('free') or 0 for card in cards),default=0)
    stress = any(warnings(c) for c in cards) or free < 4096
    low = stress or profile=='quiet' or vram < 4096
    edge = 512 if low else 1024 if vram>=10240 and free>=8192 else 768
    if profile=='balanced' and vram<12288:
        edge = min(768,edge)
    steps = 16 if low else 24 if profile=='balanced' else 28
    return dict(forma='fast' if low else 'auto',
                image=dict(edge=edge,steps=steps,batch=1,tiles=low or edge==768,
                           hint='SDXL' if edge==1024 else 'SD 1.5'),
                limited=stress)


def cuda_process(stop, *args):
    cmd = [sys.executable,'-I','-B',str(ROOT/'compute_cuda.py'),*args]
    with subprocess.Popen(cmd,cwd=ROOT,stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,
                          stderr=subprocess.DEVNULL,creationflags=0x8000000 if sys.platform=='win32' else 0) as proc:
        deadline = time.monotonic()+14
        try:
            while True:
                check(not stop.is_set(),'Остановлено')
                check(time.monotonic()<deadline,'Время проверки CUDA истекло')
                try:
                    buf = proc.communicate(timeout=.2)[0]
                    break
                except subprocess.TimeoutExpired:
                    pass
            check(proc.returncode==0 and len(buf)<=65536,'Проверка CUDA завершилась с ошибкой')
            data = json.loads(buf)
            check(not data.get('error'),data.get('error'))
            return data
        finally:
            if proc.poll() is None:
                proc.kill()


def matched(report,card):
    address = pci(card.get('pci'))
    return next((d for d in report['devices'] if address and pci(d['pci'])==address),None)


def model_trial(center, path, config, stamp, budget, stop, optimized):
    # Use the regular isolated model worker, including its SHA-256 and RAM checks.
    import gpu
    settings = dict(benchmark=True,ctx=config['ctx'],threads=config['threads'],
                    batch=config['batch'],stamp=stamp,layers=-1,
                    accelerated=config['gpu'],cards=config['cards'],
                    refresh=lambda:cool(gpu.sample()[0]))
    if not optimized:
        # Preserve the runtime default for prefill threads in the unmodified configuration.
        settings.pop('threads')
    result = center.infer(path,PROMPT,stop,seconds=300,limit=12,memory=budget,gpu=settings)
    return {k:result[k] for k in ('digest','backend','context','layers','peakMiB','metrics')}


class Manager:
    def __init__(self, center):
        self.center=center
        self.lock=threading.Lock()
        self.active=None
        self.budget=0
        self.previous_quality=None
        self.job=dict(status='idle')
        self.stop=threading.Event()
        self.cuda=None
        self.probe_lock=threading.Lock()

    def probe(self,force=False):
        with self.probe_lock:
            if self.cuda is None or force:
                try:
                    self.cuda=cuda_process(threading.Event())
                except (ValueError,OSError):
                    self.cuda=dict(devices=[],blas=False,note='Сбой проверки CUDA. Повторите диагностику.')
            return self.cuda

    def overview(self,profile,budget,force):
        center=self.center
        if force:
            with center.lock:
                center.stamp=-1e9
            with center.engine_lock:
                center.engine=None
        report=self.probe(force)
        runtime=center.capabilities()
        cards=center.snapshot()['cards']
        free=ai.memory()[1]//ai.MIB
        adapters=[]
        for card in cards:
            dev=matched(report,card)
            adapters.append(dict(id=card['id'],pci=card.get('pci',''),name=card['name'],
                                 alarms=warnings(card),cc=dev['cc'] if dev else None,
                                 modes=dev['modes'] if dev and report['blas'] else []))
        models=[]
        for i,path in enumerate(center.app.models):
            row=dict(index=i,name=path.name,ready=False)
            try:
                meta=ai.inspect(path)
                row.update(tune(meta,free,cards,runtime.get('detail')=='GPU + CPU',profile,budget))
                row.update(stamp=meta['stamp'],arch=meta['arch'],blocks=meta['blocks'])
                if not runtime.get('ok'):
                    row.update(ready=False,reason='Нет локального движка llama.cpp')
            except (ValueError,OSError,RuntimeError,OverflowError):
                row.update(reason='Проверьте файл GGUF и контрольную сумму')
            models.append(row)
        return dict(active=self.active,cap=self.budget,adapters=adapters,models=models,visual=visual(cards,free,profile),
                    runtime=runtime,cuda=report,ram=free,profile=profile)

    def applied(self):
        with self.lock:
            return self.active,self.budget

    def set_profile(self,name,budget=0):
        with self.lock:
            check(self.job['status']!='running','Дождитесь завершения теста')
            if name is None:
                if self.active is not None:
                    self.center.quality=self.previous_quality
                self.previous_quality=None
            else:
                check(name in PROFILES)
                if self.active is None:
                    self.previous_quality=self.center.quality
                self.center.quality='auto'
            self.active=name
            self.budget=budget
            return dict(active=name,quality=self.center.quality)

    def progress(self,label):
        with self.lock:
            self.job['stage']=label
        check(not self.stop.is_set(),'Остановлено')

    def tensor(self,address):
        import gpu
        self.progress('Проверка устройства')
        report=self.probe(True)
        check(report['blas'],report['note'])
        rows=[]
        for mode in ('FP16','BF16','TF32'):
            self.progress('Матрицы · '+mode)
            card=next((c for c in gpu.sample()[0] if pci(c.get('pci'))==address),None)
            check(card,'Адаптер недоступен. Обновите диагностику.')
            dev=matched(report,card)
            check(dev,'CUDA не видит выбранную карту')
            if mode not in dev['modes']:
                rows.append(dict(mode=mode,error='Архитектура не поддерживается'))
                continue
            check(not warnings(card),'Тест остановлен · '+', '.join(warnings(card)))
            try:
                sample=cuda_process(self.stop,dev['pci'],mode)
                check(sample.get('tflops',0)>0 and sample.get('ms',0)>0,'Нет результата cuBLAS')
                rows.append(dict(mode=mode,ms=sample['ms'],tflops=sample['tflops']))
            except (OSError,ValueError) as e:
                rows.append(dict(mode=mode,error=str(e)[:120]))
        return dict(name=card['name'],pci=address,rows=rows)

    def compare(self,idx,stamp,profile,budget):
        import gpu
        center=self.center
        path=center.app.models[idx]
        self.progress('Проверка GGUF и памяти')
        meta=ai.inspect(path)
        check(meta['stamp']==stamp,'Файл изменился. Обновите список.')
        runtime=center.capabilities()
        check(runtime.get('ok'),'Нет локального движка llama.cpp')
        accelerated=runtime.get('detail')=='GPU + CPU'
        trials=[]
        for optimized in (False,True):
            cards=gpu.sample()[0]
            free=ai.memory()[1]//ai.MIB
            if optimized:
                self.progress('2 из 2 · профиль')
                config=tune(meta,free,cards,accelerated,profile,budget)
                config['cards']=cool(cards)
            else:
                self.progress('1 из 2 · штатные настройки')
                config=ai.plan(meta,free,budget,2048,-1,cards,accelerated)
                config.update(cards=cards,threads=min(8,max(1,(os.cpu_count() or 4)-1)),batch=256)
                if config['gpu']:
                    check(not warnings(cards[0]),'Дождитесь снижения нагрузки на GPU')
            check(config['ready'],config['reason'])
            trial=model_trial(center,path,config,stamp,budget,self.stop,optimized)
            trials.append(trial)
        a,b=trials
        check(a['digest']==b['digest'] and a['metrics']['tokens']==b['metrics']['tokens'],
              'Нельзя сравнить разные модели или длины запросов')
        return dict(name=path.name,profile=profile,before=a,after=b)

    def run(self,kind,params):
        try:
            result=self.tensor(*params) if kind=='tensor' else self.compare(*params)
            completed=dict(status='done',result=result,at=now())
        except Exception as exc:
            msg=str(exc)[:240] if isinstance(exc,ValueError) else 'Проверка прервана. Проверьте движок и память.'
            completed=dict(status='error',error=msg)
        with self.lock:
            if self.stop.is_set():
                completed=dict(status='cancelled')
            self.job=dict(kind=kind,**completed)

    def command(self,d):
        op=d['op']
        if op in ('computeStatus','computeStop'):
            with self.lock:
                if op=='computeStop' and self.job['status']=='running':
                    self.stop.set()
                return dict(self.job)
        profile=d.get('profile','balanced')
        if op=='computeReset':
            return self.set_profile(None)
        check(profile in PROFILES,'Неизвестный профиль')
        budget=ai.policy(d)[0]
        if op=='computeApply':
            return self.set_profile(profile,budget)
        if op=='computeInfo':
            return self.overview(profile,budget,d.get('refresh') is True)
        check(op in ('computeTensor','computeCompare'))
        if op=='computeTensor':
            address=pci(d.get('pci'))
            check(address,'Выберите устройство CUDA')
            kind,params='tensor',(address,)
        else:
            idx=d.get('index')
            stamp=d.get('stamp')
            check(type(idx) is int and 0<=idx<len(self.center.app.models) and type(stamp) is str and len(stamp)==24,
                  'Обновите список моделей')
            kind,params='compare',(idx,stamp,profile,budget)
        with self.lock:
            check(self.job['status']!='running','Тест уже выполняется')
            self.stop=threading.Event()
            self.job=dict(kind=kind,status='running',stage='Подготовка')
            threading.Thread(target=self.run,args=(kind,params),daemon=True).start()
            return dict(self.job)
