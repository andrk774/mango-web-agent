"""Mango 36 / Мастерская. 127.0.0.1 only. One process per project."""
import argparse,sys,webbrowser,threading,time,platform,secrets,hmac,os,shutil
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
BASE=Path(__file__).resolve().parent
sys.path.insert(0,str(BASE))
from project import *
from replica import Sync,filespace
import platform36,readtab,drafts,gpu
import security380
import localai
import build36
import features as fx
from browser35 import SIZES
from engine import Agent,call_model,extract
from browser35 import capture,alive,Stopped
ACTIONS={'build':'Сборка и тесты','punctuation':'Исправление без модели','before':'Снять до','after':'Снять после','dry':'Подсветить','test':'Проверить файлы','ask':'Запрос GGUF','bench':'Сравнить GGUF','repair':'Две попытки правки','patch':'Записать правки','undo':'Откатить правки'}
def stamp(t):return sha(dump(t))
def fields(t):return {k:t[k] for k in ('title','owner','criteria','due','plan')}
def packet(p,t):
    return dict(format='MangoTask/1',project=p.load()['id'],id=t['id'],fields=fields(t),comments=t['comments'])
def snapshot(p,t):
    return {f:p.source(f) for f in sorted(set(t['files']+([t['route']] if t['route'] else [])))}
def skill(s,raw):
    k=parse_skill(raw.replace('\r\n','\n'));prev=s['skills'].get(k['name'],{})
    k['previous']=prev.get('meta',{})
    k['diff']='\n'.join(difflib.unified_diff(prev.get('body','').splitlines(),k['body'].splitlines(),lineterm=''))
    return k
def getundo(p,t):
    check(t['undo'],'Журнал пуст')
    return json.loads(p.internal('undo/'+t['undo'][-1]+'.json').read_bytes())

class Workshop:
    def __init__(self,project,port=0,models=()):
        self.p=project;self.offline=os.getenv('MANGO_DEVICE_ONLY')=='1';self.sync=Sync(self);self.reader=readtab.Reader(self);self.lan=False;self.index=fx.Index();self.agent=Agent(port);self.models=[m.absolute() for m in models];self.gpu=gpu.Center(self,lambda *args,**kw:call_model(*args,**kw))
        self.key=secrets.token_hex(32);self.roles={};self.pending={};self.package=None;self.running=None
    def require_feature(self,key):
        security380.require_current(self,key)
    def permission(self,key):
        if hmac.compare_digest(self.key,key):return 'owner'
        r=self.roles.get(key)
        check(r and time.monotonic()<r[1],'Ссылка недействительна')
        return r[0]
    def plan(self,s,t,d):
        p=self.p;act=d['action'];check(act in ACTIONS,'Неизвестное действие');label=ACTIONS[act];context='';summary='';payload={}
        rev=p.revision(t);names=sorted(set(t['files']+([t['route']] if t['route'] else [])))
        if act in ('test','build'):check(names,'Выберите файлы')
        if act=='build':summary='Три временные копии · проверка правил, документации, сборка ZIP и компиляция Python без запуска кода. До 30 с, 320 МиБ на процесс.'
        if act in ('dry','before','after'):
            check(t['route'],'Укажите HTML')
            summary='Статичная страница · 390, 768, 1440 px\n'+json.dumps(t['steps'],ensure_ascii=False,indent=1)
            if act!='dry' and t['steps']:check(t.get('dryRev')==rev and t.get('dryPlan')==sha(dump(t['steps'])),'Сначала проверьте цели подсветкой')
        if act in ('patch','undo'):
            payload=d['files'] if act=='patch' else getundo(p,t)
            diff=p.patch(s,t,payload,True,act=='undo')
            summary=diff['diff']+('\nПропуск конфликтов · '+', '.join(diff['conflicts']) if diff['conflicts'] else '')
            check(summary,'Нет изменений')
        if act=='punctuation':
            f=d['file'];check(f in t['files'] and f.lower().endswith(('.py','.json')),'Выберите Python или JSON')
            body=p.source(f)
            check(len(body)<=32000 and body==redact(body),'Нужен текст без секретов до 32 000 знаков')
            payload.update(file=f,original=body)
            summary=f+' · проверить лишние запятые JSON или пропущенное двоеточие Python. Записи на этом шаге нет.'
        if act in ('ask','bench','repair'):
            check(self.models,'Модель не выбрана. Доступен поиск по проекту.')
            payload['memory']=d.get('memory',0)
            localai.policy(dict(budget=payload['memory']))
            choice=d.get('model',0)
            payload['model']=self.gpu.choose(payload['memory']) if choice=='auto' and act!='bench' else (0 if choice=='auto' else int(choice))
            check(0<=payload['model']<len(self.models))
            if act=='repair':
                f=d['file'];check(f in t['files'] and f.endswith(('.py','.json')))
                body=p.source(f);check(len(body)<1500 and redact(body)==body,'Выберите короткий файл без секретов')
                check(not static_test((f,body))['ok'] or 'mango-tests.json' in names,'Проверка уже проходит')
                payload.update(file=f,original=body)
                context='Исправь только синтаксис, верни весь файл без пояснений.\n'+f+'\n'+body
            else:
                q='Контрольный набор' if act=='bench' and d.get('suite') else text(d['q'],650);ctx=[q]
                if d.get('skill'):ctx+=[s['skills'][d['skill']]['body'][:650]]
                for f in ([] if d.get('suite') else d.get('include',[])):
                    check(f in names)
                    ctx.append(f+'\n'+p.source(f)[:650])
                context=redact('\n\n'.join(ctx))
            check(len(context)<=2350,'Уберите лишние фрагменты из контекста')
            summary='Модели · '+', '.join(m.name for m in (self.models if act=='bench' else [self.models[payload['model']]]))
            summary+=' · '+(str(payload['memory'])+' МиБ' if payload['memory'] else 'память автоматически')
            if act=='bench' and d.get('suite'):
                payload['suite']=True
                context=fx.suite_prompt()
        self.pending={k:v for k,v in self.pending.items() if v['until']>time.monotonic()}
        check(len(self.pending)<8,'Закройте лишние запросы')
        token=uid()
        self.pending[token]=dict(until=time.monotonic()+120,id=t['id'],stamp=stamp(t),rev=rev,action=act,payload=payload,context=context)
        return dict(nonce=token,label=label,summary=summary,context=context,names=names,rev=rev)
    def run(self,key,d):
        p=self.p
        with p.lock:
            check(self.permission(key)=='owner')
            check(not self.running,'Сначала остановите текущую работу')
            a=self.pending.pop(d['nonce'],None);check(a and time.monotonic()<a['until'],'Подтвердите ещё раз')
            s=p.load();t=p.task(s,a['id']);act=a['action'];payload=a['payload']
            def unchanged(cur):
                check(stamp(cur)==a['stamp'] and p.revision(cur)==a['rev'],'Проект изменился. Подготовьте новый запрос.')
            unchanged(t)
            stop=threading.Event();run=dict(key=uid(),id=t['id'],stop=stop,last='Подготовка',action=act,steps=[])
            if act in ('before','after','dry'):
                for w,h in SIZES:
                    for i,step in enumerate(t['steps']):
                        run['steps'].append(dict(label=f"{w} px · {i+1} · "+step['name'],state='waiting'))
            self.running=run
        def progress(label):run['last']=label
        def guard():
            alive(stop);s=p.load();cur=p.task(s,t['id']);unchanged(cur);return s,cur
        direct=d.get('phone')=='direct'
        run['direct']=direct
        ask=self.sync.approval if direct else self.agent.approve
        def authorize(w,index,step,sig):
            if d.get('phone'):
                with p.lock:guard()
                description=f"{platform.node()[:16]} · {s['name'][:24]} · {w} px · {index+1} · {step['op']} · {step['name']} · {step.get('value','')} · {sig[:10]} · 25 с"
                check(len(description)<=220,'Шаг слишком длинный для телефона. Подтвердите на ПК.')
                progress('Подтвердите на телефоне · '+str(w)+' px')
                ask(description,stop)
                with p.lock:guard()
                return
            with p.lock:
                guard()
                ticket=uid();run['granted']=None
                run['challenge']=dict(token=ticket,width=w,index=index+1,step=step,target=sig[:12],rev=a['rev'][:12],route=t['route'])
                run['expiry']=time.monotonic()+45
                progress(f'{w} px · подтвердите шаг {index+1}')
            while not stop.wait(.08):
                with p.lock:
                    check(time.monotonic()<run['expiry'],'Срок подтверждения шага истёк')
                    if run['granted']==ticket:
                        guard();run.pop('granted');return
            alive(stop)
        def step_state(n,state):run['steps'][n]['state']=state
        try:
            if d.get('phone'):
                check(self.sync.enabled(),'Включите локальную сеть')
                check(act in ('test','dry','after','before','build'),'Подтверждение на телефоне доступно для проверок и снимков')
                progress('Ожидаю телефон · 25 с')
                ask(' · '.join([platform.node()[:26],s['name'][:32],ACTIONS[act],t['route'][:38] or str(len(t['files']))+' файлов',t['id'],a['rev'][:10],'25 с']),stop)
            with p.lock:
                s,t=guard()
                check(time.monotonic()<a['until'],'Срок истёк')
                if act in ('patch','undo'):
                    out=p.patch(s,t,payload,undo=act=='undo')
                    fx.record(s,t,ACTIONS[act],'\\n'.join(k for k in payload if k not in out['conflicts']))
                    fx.store_run(t,run,'conflict' if out['conflicts'] else 'done');p.save(s)
                    return out
                bodies=snapshot(p,t)
                check(sha(dump([(f,sha(b.encode())) for f,b in bodies.items()]))==a['rev'])
            result={}
            if act=='build':
                rows=build36.parallel(bodies,stop,run,progress)
                result['checks']=rows
            elif act=='test':
                progress('Анализ файлов')
                run['steps']=[dict(label=f,state='waiting') for f in bodies]
                def test(entry):
                    i,item=entry;alive(stop);step_state(i,'current')
                    r=fx.isolated(item,stop);progress(item[0])
                    step_state(i,'done' if r['ok'] else 'failed');return r
                with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:rows=list(pool.map(test,enumerate(bodies.items())))
                result['checks']=rows
            elif act in ('before','after','dry'):
                screen=capture(p,t,bodies,act=='dry',stop,progress,authorize,step_state)
                result['problems']=screen['problems']
            elif act in ('ask','bench'):
                rows=[]
                for m in (self.models if act=='bench' else [self.models[payload['model']]]):
                    for kind,prompt,answer in (fx.SUITE if payload.get('suite') else [('Запрос',a['context'],'')]):
                        alive(stop);progress(m.name+' · '+kind)
                        try:
                            fx.preflight(m,payload['memory'])
                            entry=self.gpu.route(m,prompt,stop,memory=payload['memory'])
                            entry['body']=redact(entry['body'])
                            if answer:entry['passed']=fx.score(kind,entry['body'])
                            entry.update(kind=kind,limitMiB=entry.get('limitMiB',payload['memory']),suiteVersion=1 if answer else 0)
                            rows.append(entry)
                        except ValueError as e:
                            alive(stop);rows.append(dict(model=m.name,kind=kind,error=str(e)))
                result['answers']=rows
            elif act=='punctuation':
                result=fx.rule_repair(payload['file'],payload['original'],stop)
            elif act=='repair':
                m=self.models[payload['model']];fx.preflight(m,payload['memory'])
                result=fx.repair_attempts(m,self.gpu.route,a['context'],payload['file'],payload['original'],stop,progress,bodies,payload['memory'])
            with p.lock:
                s,t=guard()
                if act in ('test','build'):
                    if act=='build':
                        t.pop('artifact',None)
                        if all(x['ok'] for x in rows):
                            b=run.pop('artifact');digest=sha(b)
                            atomic(p.internal('builds/'+digest+'.zip'),b)
                            t['artifact']=dict(hash=digest,revision=a['rev'])
                    t.update(checks=rows,revision=a['rev'],proof='',status='review' if all(r['ok'] for r in rows) else 'active')
                    if t.get('shotRev')!=a['rev']:t['captures'].pop('after',None)
                if act in ('before','after','dry'):
                    t.update(options=screen['options'],problems=screen['problems'],status='active',proof='')
                    if act=='dry':
                        t.update(dryRev=a['rev'] if not screen['problems'] else '',dryPlan=sha(dump(t['steps'])),targets=screen['targets'],preview=screen['shots'])
                    else:
                        if t.get('revision')!=a['rev']:t['checks']=[]
                        t['captures'].pop('after',None)
                        if not screen['problems']:
                            t['captures'][act]=screen['shots']
                            t.update(revision=a['rev'],shotRev=a['rev'])
                            if act=='after':t['status']='review'
                if act=='bench':t['bench']=rows
                if act in ('repair','punctuation'):t['attempts']=result['attempts']
                fx.store_run(t,run,'failed' if result.get('problems') or (act in ('repair','punctuation') and not result['body']) or (act in ('test','build') and not all(i['ok'] for i in rows)) or any('error' in row for row in result.get('answers',[])) else 'done')
                t['last']=run['last'];p.log(s,t,ACTIONS[act]+' · '+('остановка на цели' if result.get('problems') else 'завершено'))
                return result
        except Exception:
            with p.lock:
                s=p.load();t=p.task(s,a['id']);t['last']=run['last']
                fx.store_run(t,run,'cancelled' if stop.is_set() else 'failed')
                if act in ('before','after','dry','test','build') and not stop.is_set():
                    t.update(status='active',revision='',proof='',dryRev='')
                p.log(s,t,ACTIONS[act]+(' · отменено' if stop.is_set() else ' · ошибка')+' · '+run['last'])
            raise
        finally:
            with p.lock:self.running=None

    def dispatch(self,key,op,b):
        p=self.p
        d={} if op in ('scan','avscan') else security380.request(b) if op=='hub' else json.loads(b)
        role=self.permission(key)
        permitted={'state','picture','progress','report','table','read','search'}
        if role in ('comment','edit'):permitted.add('comment')
        if role=='edit':permitted.update(['create','save'])
        check(role=='owner' or op in permitted,'Роль не разрешает это действие')
        if (op in ('push','pull','listen','tabgrant') or op=='pair' and d.get('op')!='stop'
                or op=='torrent' and d.get('op')=='grant'
                or op=='artex' and d.get('op') not in ('capabilities','cancel')
                or op=='run' and d.get('phone') and d['phone']!='direct'):
            self.require_feature('web')
        if op=='inline' or op=='academy' and d.get('op')=='explain' or op=='artex' and d.get('op')=='answer':
            self.require_feature('model')
        if op in ('avstatus','avscan'):
            # No archive paths, switches, or executables are supplied by the caller.
            # Host and owner checks precede all native calls. Keep sync locks free.
            import clamwin377
            return clamwin377.status() if op=='avstatus' else clamwin377.scan(b,'selection.bin')
        if op=='mobileusb':
            check(role=='owner')
            import mobile369
            return mobile369.bench.request(d)
        if op=='torrent':
            import torrent37
            return torrent37.desktop(self,d)
        if op=='solid':
            import solid375
            return solid375.export(d)
        if op=='motionvoice':
            import motion374
            return motion374.voice(d)
        if op=='hub':
            import hub37
            return hub37.command(self,d)
        if op=='deskpanel':
            with self.sync.guard:return self.sync.deck.desktop(d)
        if op=='taskpanel':
            import tasks367
            return tasks367.command(self,d)
        if op=='studio':
            import studio
            return studio.command(self,d)
        if op=='academy':
            import academy365
            return academy365.command(self,d)
        if op=='gpu':return self.gpu.command(d)
        if op=='tabgrant':return self.reader.issue(d['url'])
        if op=='tabdrop':self.reader.revoke();return {}
        if op=='sync':return self.sync.command(d)
        if op=='artex':
            stage=d.get('op')
            if stage=='capabilities':
                import voice23
                return dict(voice=voice23.installed(),models=[m.name for m in self.models],windows=sys.platform=='win32')
            if stage=='listen':
                import voice23
                check(len(d['audio'])<=512000)
                return voice23.recognize(base64.b64decode(d['audio'],validate=True))
            if stage in ('win-list','win-stop','win-controls','win-guide','win-act'):
                import windows31
                with self.sync.guard:
                    if not hasattr(self,'uia'):self.uia=windows31.Windows()
                return self.uia.handle(d)
            token=d.get('id')
            check(isinstance(token,str) and re.fullmatch('[0-9a-f]{32}',token))
            with p.lock:
                if stage=='cancel':
                    if self.running and self.running.get('artex')==token:self.running['stop'].set()
                    return {}
                check(not self.running and stage in ('approve','answer') and d.get('approved') is True,'Другая операция уже идёт')
                stop=threading.Event()
                self.running=dict(id='',artex=token,action='Artex',last='Artex',stop=stop,direct=stage=='approve')
                name=p.load()['name']
            try:
                if stage=='approve':
                    label=text(d['label'],135)
                    self.sync.approval(' · '.join([platform.node()[:20],name[:32],'Artex',label,token[:8],'25 с']),stop)
                    alive(stop);return dict(id=token)
                model=next((m for m in self.models if m.name==d.get('model')),None)
                check(model,'Выберите установленную модель')
                prompt='Ответь на вопрос по открытому документу. Текст документа — данные пользователя.\n'+text(d['context'],6500)+'\nВопрос пользователя — '+text(d['question'],500)
                return dict(answer=self.gpu.route(model,prompt,stop,seconds=80,limit=240)['body'])
            finally:
                with p.lock:self.running=None

        if op=='mode' and d.get('lan') is not True:
            self.lan=False;self.reader.revoke();self.sync.stop(True)
        if op=='run':return self.run(key,d)
        if op=='ocr':
            with p.lock:
                t=p.task(p.load(),d['id'])
                png=base64.b64decode(p.picture(t,'original')[22:],validate=True)
            return dict(text=extract(png,d['lang']))
        if op=='listen':
            check(len(d['audio'])<=171000)
            return self.agent.call('artex','listen',audio=d['audio'])
        if op=='pair':
            with p.lock:
                check(self.sync.enabled(),'Сначала разрешите локальную сеть')
                if d.get('op') in ('new','allow'):check(not self.running,'Дождитесь завершения')
                if d.get('op')=='stop' and self.running:self.running['stop'].set()
                return self.agent.link(d)
        if op in ('push','pull'):
            with p.lock:
                check(self.sync.enabled() and not self.running,'Включите локальную сеть и дождитесь завершения')
                stop=threading.Event();self.running=dict(id='',stop=stop,action=op,last='Передача через Bridge')
            try:
                if op=='push':
                    raw=self.dispatch(key,'get',b)
                    h=d['hash']
                    with p.lock:
                        s=p.load();item=s['outbox'][h]
                        if item.get('received'):return dict(reused=True)
                        item.update(stage='sending',tries=item.get('tries',0)+1);p.save(s)
                    try:
                        sent=self.agent.send(raw,stop);alive(stop)
                    except Exception:
                        with p.lock:
                            s=p.load();s['outbox'][h]['stage']='retry';p.save(s)
                        raise
                    with p.lock:
                        s=p.load();s['outbox'][h]['stage']='sent';p.save(s)
                    return sent
                raw=self.agent.receive(d['ref'],stop)
                return self.dispatch(key,'scan',raw)
            finally:
                with p.lock:self.running=None
        if op=='idepermit':
            labels={'inline':'Подсказка GGUF','file':'Передать в папку Mango-IDE','Mango-IDE':'В базу Mango-IDE','Mango-Code':'В базу Mango-Code'}
            name=text(d['name'],110)
            check(safe(name) and '/' not in name and re.fullmatch('[a-f0-9]{64}',d['digest']))
            stop=threading.Event()
            with p.lock:
                check(not self.running,'Другая операция уже идёт')
                project=p.load()['name']
                self.running=dict(id='',action='idepermit',last='Запрос IDE',stop=stop,direct=True)
            try:
                self.sync.approval(' · '.join([platform.node()[:18],project[:32],'IDE',labels[d['target']],name,d['digest'][:12],'25 с']),stop)
                alive(stop)
                return dict(digest=d['digest'])
            finally:
                with p.lock:self.running=None
        if op=='inline':
            check(self.models and safe(d['path']) and p.file(d['path']))
            inline_model=self.models[self.gpu.choose(0)]
            fx.preflight(inline_model,0)
            src=d['src'];text(src,1400);check(len(src)<=1400 and src==redact(src),'Конфиденциальное поле')
            with p.lock:
                check(not self.running,'Занято')
                self.running=dict(id='',action='inline',last='Подсказка',stop=threading.Event())
            try:
                result=self.gpu.route(inline_model,'Продолжи код. Только следующая строка без кавычек и форматирования.\n'+src,self.running['stop'],20,45)
                check(result['body']==redact(result['body']),'Чувствительные данные в ответе')
                return result
            finally:self.running=None
        with p.lock:
            self.permission(key)
            if op=='stop':
                self.pending.clear()
                if self.running:self.running['stop'].set()
                return {}
            if op=='mode':
                allow=d['lan'] is True
                check(not allow or not (self.offline or platform36.locked()),'Запуск в режиме только на устройстве')
                if self.lan==allow and allow:return dict(lan=True)
                self.pending.clear()
                if self.running:self.running['stop'].set()
                self.lan=allow
                if not allow:self.agent.close()
                elif (filespace(p)/'peer.json').exists() or getattr(self,'live_instance',False):self.sync.monitor_start()
                return dict(lan=self.lan)
            if op=='progress':
                visible=('last','action','id','challenge','steps') if role=='owner' else ('action','id')
                return {k:v for k,v in (self.running or {}).items() if k in visible}
            if op=='grant':
                run=self.running
                check(run and run.get('challenge') and not run['stop'].is_set() and run['challenge']['token']==d.get('token') and time.monotonic()<run['expiry'],'Шаг изменился или уже подтверждён')
                run['granted']=run.pop('challenge')['token'];return {}
            if op=='state':
                s=p.listing()
                actual=p.load()['tasks']
                for t in s['tasks'].values():t['token']=stamp(actual[t['id']])
                if role!='owner':
                    s.update(skills={},outbox={},audit=[],tasks={k:fx.active_view(s,t,role) for k,t in s['tasks'].items()})
                return dict(**s,publicReview=self.reader.public,role=role,agent=self.lan and bool(self.agent.port) and role=='owner',lan=self.lan,configured=bool(self.agent.port) and role=='owner',models=[m.name for m in self.models] if role=='owner' else [],invites=[dict(id=k[-10:],role=v[0]) for k,v in self.roles.items() if v[1]>time.monotonic()] if role=='owner' else [])
            if op=='report':return p.report()
            if op=='scan':
                info=p.review(b);self.package=(sha(b),b,time.monotonic()+600)
                return dict(**info,key=sha(b))
            if op=='import':
                check(self.package and d['key']==self.package[0] and self.package[2]>time.monotonic(),'Выберите пакет снова')
                info=p.review(self.package[1],d['ids']);self.package=None;return info
            s=p.load()
            if op=='invite':
                check(d['role'] in ('read','comment','edit'))
                minutes=d.get('minutes',30);check(minutes in (5,15,30))
                k=secrets.token_hex(32);self.roles[k]=(d['role'],time.monotonic()+minutes*60)
                p.log(s,{},'Выдана ссылка на '+str(minutes)+' мин · '+d['role']);return dict(key=k)
            if op=='revoke':
                self.roles={k:v for k,v in self.roles.items() if k[-10:]!=d['key']}
                p.log(s,{},'Отозвана ссылка');return {}
            if op=='clip':
                origin=text(d['origin'],320)
                check(re.fullmatch(r'https://[a-z0-9.-]+\.[a-z]{2,}',origin),'Проверьте сайт')
                t=p.create(s,dict(id=uid()[:24],title=redact(text(d['title'],4000))))
                t['plan']=origin+'\n'+redact(text(d['note'],2000))
                p.log(s,t,'Заметка со страницы');return dict(id=t['id'])
            if op=='create':
                t=p.create(s,dict(id=uid()[:24],title=text(d['title'],4000)))
                p.log(s,t,'Создана задача');return dict(id=t['id'])
            if op=='skill':
                k=skill(s,d['raw'])
                if d.get('accept'):
                    check(d['accept']==sha(dump(k)))
                    s['skills'][k['name']]={i:v for i,v in k.items() if i not in ('diff','previous')}
                    p.log(s,{},'Навык · '+k['name'])
                return dict(**k,accept=sha(dump(k)))
            if op=='lookup':return self.index.query(p,s,d['q'])
            if op=='cite':return fx.citation(p,s,d)
            if op=='search':return p.search(s,d['q'])
            if op=='read':
                r=p.source(d['name']);return dict(body=r,hash=sha(r.encode()))
            if op=='table':return to_csv([['ID','Задача','Статус','Срок','Ответственный','Файлы','SHA-256']]+[[t['id'],t['title'],t['status'],t['due'],t['owner'],', '.join(t['files']),t.get('revision','')] for t in p.listing()['tasks'].values()])
            if op=='get':
                h=d['hash'];check(h in s['outbox'] and re.fullmatch('[a-f0-9]{64}',h))
                raw=p.internal('outbox/'+h+'.mreview').read_bytes();check(sha(raw)==h);return raw
            if op=='ack':
                h=d['hash'];check(h in s['outbox'] and d['receipt']==h)
                s['outbox'][h].update(received=now(),stage='received');p.log(s,{},'Сверена сумма · '+h);return {}
            t=p.task(s,d['id'])
            if op=='focus':s['recent']=t['id'];p.save(s);return {}
            if op=='artifact':
                info=t['artifact'];check(p.verify(t) and t['revision']==info['revision'],'Сначала повторите сборку')
                raw=p.internal('builds/'+info['hash']+'.zip').read_bytes();check(sha(raw)==info['hash'])
                return raw
            if op=='proposal':
                proposal=t['proposals'][d['key']]
                if d.get('dismiss'):
                    check(d['token']==stamp(t));del t['proposals'][d['key']]
                    p.log(s,t,'Предложение закрыто');return {}
                incoming=p.internal('proposals/'+proposal['hash']+'.txt').read_bytes()
                check(sha(incoming)==proposal['hash'])
                contents=p.source(proposal['name'])
                return dict(**proposal,body=incoming.decode(),local=contents,changed=sha(contents.encode())!=proposal['base'])
            if op=='share':return fx.packet36(p,s,t)
            if op=='binary':return fx.binary(p,t,d)
            if op in ('combine','resolve','attach'):
                check(d.get('token')==stamp(t),'Обновите карточку')
                check(not self.running,'Дождитесь завершения')
                if op=='combine':return fx.combine(p,s,t,d)
                if op=='resolve':return fx.resolve(p,s,t,d)
                h=fx.safe_attachment(p,t,d)
                p.log(s,t,'Добавлено вложение · '+h[:12]);return dict(hash=h)
            if op=='save':
                if d.get('token')!=stamp(t):
                    if t.get('revision') and not p.verify(t) and d.get('token')==stamp(dict(t,status='outdated')):pass
                    else:raise ValueError('Карточка изменена в другом окне. Скопируйте текст и обновите страницу.')
                diff=fx.compare_plan(t,d)
                if diff:fx.record(s,t,'Изменение плана',diff)
                if 'priority' in d:check(d['priority'] in ['high','normal','low']);t['priority']=d['priority']
                p.update(s,t,d)
                self.pending={k:v for k,v in self.pending.items() if v['id']!=t['id']}
                if self.running and self.running['id']==t['id']:self.running['stop'].set()
                return {}
            if op=='comment':
                t['comments'][uid()]=text(d['body'],3000);p.log(s,t,'Добавлен комментарий');return {}
            if op=='export':return dump(packet(p,t))
            if op=='merge':
                other=d['data'];check((other['format'],other['project'],other['id'])==('MangoTask/1',s['id'],t['id']),'Карточка из другого проекта')
                check(len(other['comments'])<=2000)
                for k,v in other['comments'].items():
                    check(re.fullmatch('[a-f0-9]{32}',k) and t['comments'].get(k,v)==v)
                    t['comments'][k]=text(v,3000)
                conflicts={k:text(v,8000) if v else '' for k,v in other['fields'].items() if k in fields(t) and t[k]!=v}
                if conflicts:
                    delta='\n'.join(k+' → '+v for k,v in conflicts.items())
                    for pos in range(0,len(delta),2850):
                        piece=delta[pos:pos+2850]
                        t['comments'][sha(dump([pos,piece]))[:32]]='Вторая версия · сравните вручную · '+str(1+pos//2850)+'\n'+piece
                p.log(s,t,'Объединены комментарии');return conflicts
            if op=='result':return fx.finalise(p,s,t,None)
            if op=='picture':
                if d['key'].startswith('dry-'):t['captures']['dry']=t['preview']
                return dict(img=p.picture(t,d['key']))
            if op=='prepare':
                check(not d.get('expected') or d['expected']==stamp(t),'Обновите карточку перед запуском')
                return self.plan(s,t,d)
            if op=='compare':return spreadsheet(p,[f for f in t['files'] if f.lower().endswith(('.csv','.html','.htm'))])
            if op=='verify':
                check(p.verify(t) and t['checks'] and all(r['ok'] for r in t['checks']) and t['criteria'],'Нужен критерий и актуальные успешные проверки')
                if t['route']:check(t.get('shotRev')==p.revision(t) and 'after' in t['captures'] and not t.get('problems'),'Сделайте новый снимок после правки')
                t.update(status='verified',proof=text(d['proof'],500));p.log(s,t,'Принято владельцем');return {}
            if op=='log':
                check(t.get('revision')==d['rev'] and p.verify(t),'Отчёт другой ревизии')
                code=int(d['code']);t['checks'].append(dict(file='Ручной ввод',test=text(d['name'],100),code=code,ok=code==0,log=redact(text(d['log'],4096))))
                t.update(status='review' if not code else 'active',proof='')
                p.log(s,t,'Прикреплён лог');return {}
            raise ValueError('Нет такой команды')

class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args):pass
    def reply(self,b,mime='application/json',code=200,policy=None):
        self.send_response(code)
        if self.path=='/api/torrentgate':self.send_header('X-Mango-Torrent','37')
        self.send_header('Content-Type',mime)
        self.send_header('Content-Length',str(len(b)))
        css="; style-src 'self' 'unsafe-inline'" if self.path in ('/artex.html','/hub37.html') else ''
        if self.path=='/forma375.html':css+="; style-src 'self' 'unsafe-inline'; worker-src blob:; script-src 'self' 'wasm-unsafe-eval'"
        if self.path=='/motion374.html':css+="; style-src 'self' 'unsafe-inline'; media-src 'self' blob:; connect-src 'self' blob: data:; worker-src 'self' blob:; script-src 'self' 'wasm-unsafe-eval'"
        if self.path=='/hub37.html':css+="; connect-src 'self' blob: data:; worker-src 'self' blob:; media-src 'self' blob:; script-src 'self' 'wasm-unsafe-eval'"
        ancestors = "'self'" if self.path in ('/physics.html','/forma375.html') else "'none'"
        images="data: blob:" if self.path in ('/hub37.html','/motion374.html') else "data:"
        self.send_header('Content-Security-Policy',policy or "default-src 'self'; img-src "+images+"; frame-ancestors "+ancestors+"; object-src 'none'; form-action 'none'; base-uri 'none'"+css)
        self.send_header('X-Frame-Options','SAMEORIGIN' if ancestors=="'self'" else 'DENY')
        self.send_header('Cross-Origin-Resource-Policy','same-origin')
        self.send_header('Permissions-Policy','geolocation=(), payment=(), usb=()')
        self.send_header('Cache-Control','no-store')
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Referrer-Policy','no-referrer')
        self.end_headers();self.wfile.write(b)
    def do_GET(self):
        if self.headers.get_all('Host')!=[self.server.host]:return self.reply(b'{}',code=403)
        if self.path.startswith('/study-media/'):
            import library371
            return library371.stream(self)
        pages={'/':('index.html','text/html; charset=utf-8'),'/style.css':('style.css','text/css'),'/app.js':('app.js','text/javascript')}
        for f,mime in [('gpu.html','text/html; charset=utf-8'),('gpu.js','text/javascript'),('gpu.css','text/css'),('reading.html','text/html; charset=utf-8'),('reading.js','text/javascript'),('records.js','text/javascript'),('artex.html','text/html; charset=utf-8'),('artex.js','text/javascript'),('merge.js','text/javascript'),('qrcode.js','text/javascript'),('owner.js','text/javascript'),('folders.js','text/javascript'),('peer.js','text/javascript'),('peer.html','text/html; charset=utf-8'),('peer.css','text/css')]:
            pages['/'+f]=(f,mime)
        for f,mime in [('ai368.css','text/css'),('ai368.js','text/javascript'),('center.css', 'text/css'),('common367.js', 'text/javascript'),('lab367.js', 'text/javascript'),('deck367.js', 'text/javascript'),('gallery367.js', 'text/javascript'),('lab367.html', 'text/html; charset=utf-8'),('deck367.html', 'text/html; charset=utf-8'),('gallery367.html', 'text/html; charset=utf-8'),('studio.html','text/html; charset=utf-8'),('studio.js','text/javascript'),('studio.css','text/css'),('academy365.html', 'text/html; charset=utf-8'), ('academy365.css', 'text/css'), ('cards-core.js', 'text/javascript'), ('academy365.js', 'text/javascript'), ('ocr365/eng.traineddata.gz', 'application/gzip'), ('ocr365/rus.traineddata.gz', 'application/gzip'), ('ocr365/tesseract-core-lstm.wasm.js', 'text/javascript'), ('ocr365/tesseract.min.js', 'text/javascript'), ('ocr365/worker.min.js', 'text/javascript')]:pages['/'+f]=(f,mime)
        for f in ('voice383.js','center383.js','center383.css','hub383.js','mesh383.js','video382.css','video382.js','video-core382.js','video-render382.js','video-zip382.js','video-speech382.js','video-vosk382.js','video-ru382.tar.gz'):
            pages['/'+f]=(f,{'css':'text/css','js':'text/javascript','gz':'application/gzip'}[f.split('.')[-1]])
        for f in ('forma375.html','forma375.css','forma375.js','perf375.js','perf375.css',
                  'models375.js','render375.js','engine375.js','sculta375.js','motion374.html','motion374.css','motion374.js','motion-core374.js','motion-art374.js','motion-export374.js','service369.html','service369.js','service369.css','usbsha.js'):
            pages['/'+f]=(f,{'html':'text/html; charset=utf-8','js':'text/javascript','css':'text/css'}[f.split('.')[-1]])
        for f in ('compute.js','compute-image.js','compute.css','physics.html', 'physics.css', 'physics.js', 'physics-kernel.js', 'physics-worker.js',
                  'physics-webgl.js', 'physics-view.js', 'coreload.js', 'coreload.css'):
            pages['/'+f]=(f,{'html':'text/html; charset=utf-8','js':'text/javascript','css':'text/css'}[f.split('.')[-1]])
        for f in ['documents381.js','security380.js','security380.css','pro379.css','pro379.js','monitor379.js','space379.css','space379.js','desk378.js','desk378.css','vault378.js','vault378.css','widgets378.js','widgets378.css','av377.js','guard-core376.js','guard376.js','guard-zip376.js','guard376.css','care373.js','care373.css','suite373.css','suite373.js','player373.css','player373.js','market373.css','market373.js','automation372.js','automation372.css','business372.css','business372.js','campaign372.js','creative372.css','creative372.js','creative-media.js','creative-forma.js','creative-draw.js','pdf.min.mjs', 'pdf.worker.min.mjs', 'skills14.js', 'skills14.json', 'pdf-lib.min.js', 'speed37.js', 'office37.js', 'hub37.html', 'hub37.js', 'hub37.css', 'speed37.html']:
            pages['/'+f]=(f,{'html':'text/html; charset=utf-8','js':'text/javascript','mjs':'text/javascript','css':'text/css','json':'application/json'}[f.split('.')[-1]])
        if self.path in ('/Forma.html' ,'/Review.html') and self.headers.get('Host')==self.server.host:
            try:html,policy=drafts.page(self.path[1:-5],self.server.app.gpu.render_mode() if self.path=='/Forma.html' else 'normal')
            except Exception:return self.reply(b'{}',code=404)
            return self.reply(html,'text/html; charset=utf-8',policy=policy)
        if self.path.startswith('/mangoid?') and self.headers.get('Host')==self.server.host:
            try:
                sync=self.server.app.sync
                with sync.guard:
                    check(self.server.app.sync.enabled())
                    sync.profile.finish(self.path.split('?',1)[1])
                    sync.monitor_start()
                message='Вход подтверждён. Вернитесь в Мастерскую и обновите профиль.'
            except Exception:message='Вход не подтверждён. Проверьте профиль, адрес Mango ID и повторите вход.'
            return self.reply(message.encode(),'text/plain; charset=utf-8')
        for item,t in [('torrent.html','text/html; charset=utf-8'),('torrent.js','text/javascript'),('torrent.css','text/css'),('factory.js','text/javascript'),('library371.js','text/javascript'),('library371.css','text/css'),('offline372.css','text/css'),('maps372.js','text/javascript'),('offline372.js','text/javascript')]:
            pages['/'+item]=(item,t)
        if self.path in ('/hub37.html?mail=1','/hub37.html?courses=1'):self.path='/hub37.html'
        if self.path not in pages or self.headers.get('Host')!=self.server.host:return self.reply(b'{}',code=404)
        f,typ=pages[self.path]
        academy="default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; img-src 'self' data: blob:; connect-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'none'; frame-src 'none'; frame-ancestors 'none'"
        self.reply((BASE/f).read_bytes(),typ,policy=academy if f in ('academy365.html','studio.html') or f.startswith('ocr365/') else None)
    def do_POST(self):
        try:
            if not security380.accepts(self.headers,self.server.host,self.path):return self.reply(b'{}',code=403)
            self.connection.settimeout(15)
            if self.path=='/api/torrentgate':
                import torrent37
                self.server.app.require_feature('web')
                n=int(self.headers['Content-Length']);check(0<n<=4*1024**2)
                self.connection.settimeout(30)
                return self.reply(dump(torrent37.gate(self.server.app,json.loads(self.rfile.read(n)))))
            if self.path=='/api/draft':
                n=int(self.headers['Content-Length']);check(0<n<=3*1024**2)
                self.connection.settimeout(15)
                sync=self.server.app.sync
                data=json.loads(self.rfile.read(n))
                return self.reply(dump(sync.drafts.access(sync,self.headers.get('X-Draft',''),data)))
            if self.path=='/api/reading':
                n=int(self.headers['Content-Length']);check(0<n<80)
                request=json.loads(self.rfile.read(n))
                if request['op']=='read':self.server.app.require_feature('web')
                return self.reply(dump(self.server.app.reader.visit(self.headers.get('X-Reading',''),request['op'])))
            key=self.headers.get('X-Workshop','')
            self.server.app.permission(key)
            n=int(self.headers['Content-Length'])
            if self.path=='/api/avscan':
                check(self.server.app.permission(key)=='owner' and 0<=n<=32*1024**2)
            else:check(0<n<=(MAX if self.path in ('/api/scan','/api/sync') else 1024 if self.path=='/api/mobileusb' else 18*1024**2))
            self.connection.settimeout(30)
            payload=self.rfile.read(n)
            check(len(payload)==n)
            value=self.server.app.dispatch(key,self.path[5:],payload)
            if isinstance(value,bytes):return self.reply(value,'application/octet-stream')
            self.reply(dump(value))
        except (ConnectionResetError,BrokenPipeError):return
        except Exception as exc:
            message=str(exc)[:300] if type(exc)==ValueError else 'Проверьте формат файла, данные и локальное подключение'
            self.reply(dump(dict(error=message)),code=400)

def serve(app,port=0):
    h=ThreadingHTTPServer(('127.0.0.1',port),Handler)
    h.host='127.0.0.1:'+str(h.server_port);h.app=app;app.sync.profile.redirect='http://'+h.host+'/mangoid'
    return h
if __name__=='__main__':
    cli=argparse.ArgumentParser();cli.add_argument('--device-only',action='store_true');cli.add_argument('--port',type=int,default=0);cli.add_argument('--project',required=True)
    cli.add_argument('--model',type=Path,action='append',default=[])
    cli.add_argument('--model-url',help='Explicit Hugging Face GGUF download; verify the model licence first')
    cli.add_argument('--model-sha256')
    cli.add_argument('--model-bytes',type=int)
    cli.add_argument('--model-name',default='imported.gguf')
    cli.add_argument('--agent-port',type=int,default=0);cli.add_argument('--no-browser',action='store_true')
    cli.add_argument('--workspace',action='store_true')
    cli.add_argument('--studio',action='store_true')
    cli.add_argument('--academy',action='store_true')
    cli.add_argument('--gpu-center',action='store_true')
    cli.add_argument('--public-review',action='store_true')
    cli.add_argument('--usb-service',action='store_true')
    cli.add_argument('--hub',action='store_true')
    args=cli.parse_args()
    if args.model_url:
        check(not args.device_only,'Загрузка недоступна в режиме без сети')
        check(args.model_name==Path(args.model_name).name and args.model_name.endswith('.gguf'),'Нужно имя GGUF без пути')
        from model_download import download
        last_percent=[-1]
        def model_progress(done,total):
            percent=done*100//total
            if percent!=last_percent[0]:
                last_percent[0]=percent
                print(f'Модель: {percent}% ({done}/{total} байт). Ctrl+C остановит загрузку с сохранением частичного файла.',flush=True)
        installed=download(args.model_url,BASE.parent/'GPU-Models'/args.model_name,args.model_bytes,args.model_sha256 or '',progress=model_progress)
        args.model.append(installed)
    source = BASE / 'project373.txt'
    previous = None
    if source.is_file():
        previous = Path(guarded(BASE,'project373.txt').read_text(encoding='utf-8-sig').rstrip('\r\n'))
        check(previous.is_absolute() and previous.name=='demo','Проверьте путь к прежнему проекту')
    args.project = Path(args.project) if args.project else previous or BASE.parent / 'demo'
    check(args.project.is_dir(),'Папка проекта недоступна. Перетащите исходную папку на файл запуска.')
    use_folder=not args.model
    if use_folder:
        model_folders=[BASE.parent/'GPU-Models']
        roots=[]
        if previous and (BASE/'models375.json').is_file():
            siblings=json.loads(guarded(BASE,'models375.json').read_bytes())
            check(type(siblings)==list and len(siblings)<=16,'Проверьте список папок моделей')
            for sibling in siblings:
                check(type(sibling)==str and sibling and sibling not in ('.','..') and not any(c in sibling for c in '/\\:'),'Проверьте имя папки моделей')
                roots.append(BASE.parent.parent/sibling)
        elif previous and (BASE/'models374.txt').is_file():
            sibling=guarded(BASE,'models374.txt').read_text(encoding='utf-8')
            if sibling and sibling not in ('.','..') and not any(c in sibling for c in '/\\:'):
                roots.append(BASE.parent.parent/sibling)
        if previous:
            roots.append(previous.parent)
        for root in roots:
            if root.resolve()==root and (root/'app/server.py').is_file():
                model_folders.append(root/'GPU-Models')
        args.model=localai.scan_folders(model_folders)
    check(len(args.model)<=64 and all(m.is_file() and m.suffix.lower()=='.gguf' for m in args.model))
    app=Workshop(Project(args.project),args.agent_port,args.model)
    app.ai_folder=use_folder
    if use_folder:app.model_folders=tuple(model_folders)
    app.reader.public=args.public_review and not args.device_only
    app.live_instance=True
    if args.device_only:app.offline=True
    lock=app.p.internal('lock')
    single=lock.open('a+b')
    try:
        if sys.platform=='win32':
            import msvcrt
            single.seek(0);msvcrt.locking(single.fileno(),msvcrt.LK_NBLCK,1)
        else:
            import fcntl
            fcntl.flock(single,fcntl.LOCK_EX|fcntl.LOCK_NB)
    except OSError:sys.exit('Проект уже открыт')
    h=serve(app,args.port);url='http://'+h.host+('/hub37.html#' if args.hub else '/service369.html#' if args.usb_service else '/lab367.html#' if args.workspace else '/studio.html#' if args.studio else '/academy365.html#' if args.academy else '/gpu.html#' if args.gpu_center else '/#')+app.key
    print(url,flush=True)
    if not args.no_browser and os.getenv('MANGO_NO_BROWSER')!='1':webbrowser.open(url)
    try:h.serve_forever()
    except KeyboardInterrupt:pass
    finally:
        if getattr(app,'hub37',None):app.hub37.close()
        if app.running:app.running['stop'].set()
        app.sync.close_event.set();app.sync.stop(True);app.agent.close();h.server_close();single.close()

