"""Mango 37. Local owner only. Profile-bound work, opt-in mobile handoff."""
import os,time,json,threading,secrets,re,shutil,sys
from pathlib import Path
import security380
import library371
import suite373
import factory37
import assist37,localai,tasks367,office37,work37,speed37,platform36
from project import check,text,guarded,atomic,dump,now,sha,uid
from identity import filespace,private
ROLES=('Ведущий','Исполнитель','Рецензент')
GUIDES=('Составь короткий план работы.','Выполни запрос по плану. Дай готовый результат.','Проверь результат исполнителя по исходному материалу. Назови конкретные ошибки и ограничения.')
ACTIVE=('ожидает телефон','в очереди','в работе')
def load(root,name,default):
    p=guarded(root,name)
    return json.loads(p.read_bytes()) if p.exists() else default
class Hub:
    def __init__(self,app,user):
        self.app=app;self.sync=app.sync;self.user=user;self.epoch=self.sync.task_epoch
        self.root=filespace(app.p)/('hub37-'+sha(user.encode())[:32])
        check(self.root.resolve()==self.root and not self.root.is_symlink())
        self.root.mkdir(mode=0o700,exist_ok=True)
        self.speed=None;self.closed=False;self.worker=None;self.pending={};self.stops={}
        self.lock=threading.Lock()
        self.pref=load(self.root,'layout.json',{})
        self.jobs=load(self.root,'jobs.json',[])
        for j in self.jobs:
            if j['status'] in ACTIVE:j['status']='прервано'
        self.events=load(self.root,'events.json',[])
    def close(self):
        self.closed=True
        if hasattr(self,"island"):self.island.close()
        if hasattr(self,"automation"):self.automation.close()
        if hasattr(self,"shelf"):self.shelf.close()
        if getattr(self,'mesh383',None):
            import mesh383
            mesh383.close(self)
        library371.close(self)
        if self.speed:self.speed.close()
        for stop in self.stops.values():stop.set()
        self.pending.clear()
    def valid(self):
        return not self.closed and self.epoch==self.sync.task_epoch and tasks367.profile(self.app)==self.user
    def log(self,msg):
        self.events=[dict(at=now(),message=msg)]+self.events[:49]
        atomic(guarded(self.root,'events.json'),dump(self.events))
    def save(self):
        atomic(guarded(self.root,'jobs.json'),dump(self.jobs))
    def device(self,device):
        a=next((x for x in self.sync.deck.links.values() if x['device']==device),None)
        check(self.sync.enabled() and self.sync.live and self.sync.deck.owner==self.user and a and a['rights']['clip'],'Включите «Буфер» в разделе устройств')
        return a
    def send(self,j,dev,approve):
        a=self.device(dev)
        check('clip' not in a['pc'] and 'clip' not in a['phone'],'Сначала получите сообщения в буфере')
        msg='Mango 37 · '+j['id'][:8]+' · '+j['status']+'\n'+assist37.scrub(j['title'][:120])
        token=secrets.token_hex(6)
        if approve:msg+='\nДля запуска отправьте через «Буфер» только строку ДА '+token+' или НЕТ '+token+' для отмены. Срок 120 с.'
        receipt=self.sync.deck.desktop(dict(action='put',device=dev,cap='clip',value=msg,generation=a['generation']['clip']))
        if approve:self.pending[j['id']]=(dev,a['generation']['clip'],token,time.monotonic()+120,receipt['id'])
    def poll(self,j):
        ident=j['id'];dev,gen,key,until,receipt=self.pending[ident]
        try:
            a=self.device(dev);check(a['generation']['clip']==gen and time.monotonic()<until)
            item=a['pc'].get('clip',{})
            value=item.get('value','').strip()
            if value not in ('ДА '+key,'НЕТ '+key):return
            a['pc'].pop('clip')
            j['status']='в очереди' if value.startswith('ДА ') else 'отменено'
        except ValueError:j['status']='отменено'
        self.clear_ticket(ident);self.save()
    def clear_ticket(self,ident):
        record=self.pending.pop(ident,None)
        if not record:return
        for a in self.sync.deck.links.values():
            if a['device']==record[0] and a['phone'].get('clip',{}).get('id')==record[-1]:a['phone'].pop('clip')
    def add(self,d,team=None):
        check(sum(j['status'] in ACTIVE for j in self.jobs)<12,'В очереди уже 12 заданий')
        roles=d['roles'];kind=d['kind'];body=assist37.mask(d.get('body',''));query=text(assist37.mask(d['query']),8000)
        memo=''
        if d.get('memo'):
            entry=next((x for x in assist37.memory(self.root,'memory',{}) if x['id']==d['memo']),None)
            check(entry,'Запись уже удалена')
            memo=entry['value'][:650]
        check(kind in ('chat','doc','code') and type(body)==str and len(body)<=60000 and type(roles)==list and len(roles)==(len(team['agents']) if team else 3))
        if any(type(i) is int and i>=0 for i in roles):security380.require(self.root,'model')
        names=[];stamps=[]
        for i in roles:
            check(type(i)==int and -1<=i<len(self.app.models),'Обновите список моделей')
            stamps.append(localai.ident(localai.stamp(self.app.models[i])) if i>=0 else "")
            names.append(self.app.models[i].name if i>=0 else 'Локальные правила')
        j=dict(id=uid(),at=now(),kind=kind,title=query.splitlines()[0][:110],query=query,body=body,stamps=stamps,memo=memo,keep=d.get('keep') is True,steps=[],notes=[],roles=roles,names=names,status='в очереди')
        if team:j['factory']=team
        if d.get('device'):
            j['status']='ожидает телефон';self.send(j,d['device'],True)
        self.jobs.insert(0,j)
        # Keep all unfinished work, plus the most recent completed jobs.
        done=[k for k in self.jobs if k['status'] not in ACTIVE][24:]
        self.jobs=[k for k in self.jobs if k not in done]
        self.save();self.log('Добавлено задание '+j['id'][:8])
        if not self.worker:
            self.worker=threading.Thread(target=self.run,daemon=True);self.worker.start()
        return dict(id=j['id'])
    def run(self):
        try:
            while True:
                with self.sync.guard:
                    if not self.valid():return
                    for j in self.jobs:
                        if j['status']=='ожидает телефон':self.poll(j)
                    work=[j for j in reversed(self.jobs) if j['status']=='в очереди']
                    if not work and not self.pending:
                        self.worker=None;return
                    busy=True
                    if work:
                        j=work[0]
                        with self.app.p.lock:
                            if not self.app.running:
                                jobid=j['id'];stop=self.stops[jobid]=threading.Event()
                                self.app.running=dict(job=jobid,id='',action='Команда 37',last='План',stop=stop)
                                busy=False;j['status']='в работе'
                if busy:time.sleep(.25);continue
                timer=None
                expired=threading.Event()
                try:
                    if 'factory' in j:
                        def expire(flag=expired,signal=stop):
                            flag.set()
                            signal.set()
                        timer=threading.Timer(j['factory'].get('timeout',900),expire)
                        timer.daemon=True
                        timer.start()
                    agents=j.get('factory',{}).get('agents',[])
                    for k,role in enumerate([x['role'] for x in agents] or ROLES):
                        stepdef=agents[k] if agents else None
                        with self.sync.guard:
                            check(self.valid() and not stop.is_set())
                            query=j['query']+'\n'+'\n'.join(j['notes'])
                            prior='\n'.join(step['answer'][:1400] for step in j['steps'])
                            body=('Заметка проекта\n'+j['memo']+'\n' if j.get('memo') else '')+j['body'];index=j['roles'][k];start=time.monotonic()
                            if stepdef:
                                if stepdef['previous']:body=j['steps'][-1]['answer']
                                prior=''
                            self.app.running['last']=role
                        if index>=0:
                            check(index<len(self.app.models),'Обновите список моделей')
                            m=self.app.models[index]
                            check(m.is_file() and m.name==j['names'][k] and m.resolve()==m.absolute(),'Модель изменилась')
                            prompt=(factory37.prompt(stepdef) if stepdef else GUIDES[k])+'\nЗапрос\n'+query[:900]+'\nМатериал\n'+body[:1300]+'\nОт команды\n'+prior[-1250:]
                            model=self.app.gpu.route(m.absolute(),prompt,stop,seconds=480,limit=300,ctx=2048,layers=-1,stamp=j['stamps'][k])
                            answer=model['body'];source=model['backend']+' · '+m.name
                            if len(query)>900 or len(body)>1300 or len(prior)>1250:source+=' · вход сокращён'
                        elif stepdef:
                            answer=factory37.local(stepdef,query,body)
                            source='Правила · '+factory37.RULES[stepdef['skill']]
                            if len(answer)>16000:source+=' · ответ сокращён'
                        else:
                            source='Правила без модели'
                            if k==0:
                                answer='1. '+{'doc':'Собрать ключевые фрагменты','chat':'Найти совпадения','code':'Проверить объявления и пометки'}[j['kind']]+' в материале ('+str(len(body))+' знаков).\n2. Проверить полноту результата.'
                            elif k==1:answer=tasks367.local(j['kind'],query.strip(),body)
                            else:
                                v=j['steps'][1]['answer']
                                hit=v.count('TODO')+v.count('FIXME')
                                answer=f'Непустой ответ · {len(v)} знаков. Меток TODO и FIXME · {hit}. Факты и исполнение кода не проверялись.'
                                if j['kind']=='code' and body.lstrip().startswith(('{','[')):answer+='\n'+work37.verify('data.json',body)[1]
                        with self.sync.guard:
                            check(self.valid() and not stop.is_set())
                            check(answer.strip(),'Пустой ответ')
                            j['steps'].append(dict(role=role,answer=assist37.mask(answer[:16000]),source=source,seconds=round(time.monotonic()-start,2)))
                            self.save()
                    status='готово'
                except Exception as err:
                    status='отменено' if stop.is_set() else 'ошибка'
                    if status=='ошибка':j['error']=str(err)[:220] if isinstance(err,ValueError) else 'Проверьте локальную модель и доступную память'
                finally:
                    if timer:timer.cancel()
                    with self.sync.guard:
                        with self.app.p.lock:
                            if (self.app.running or {}).get('job')==jobid:self.app.running=None
                        self.stops.pop(jobid,None)
                        if not self.valid():return
                        j['status']='отменено' if stop.is_set() else status
                        if expired.is_set():
                            j['status']='отменено'
                            j['error']='Watchdog остановил команду по лимиту времени'
                        if j['status']=='готово' and j['keep']:
                            try:
                                if 'factory' in j:assist37.memory(self.root,'remember',dict(value=j['title']+'\n'+j['steps'][-1]['answer'][:1000],source=j['factory']['name']))
                                else:assist37.digest(self.root,j)
                            except (OSError,ValueError):j['error']='Задание выполнено, но запись в памяти не сохранена'
                        self.save();self.log('Задание '+jobid[:8]+' · '+j['status'])
        finally:
            with self.sync.guard:
                if self.worker==threading.current_thread():self.worker=None
    def state(self):
        devices=self.sync.deck.desktop({'action':'info'})['devices'] if self.user!='guest' else []
        total,free=localai.memory()
        disk=shutil.disk_usage(self.app.p.root)
        summary=suite373.delivery(self)
        if hasattr(self,'island'):
            self.island.update(summary,sum(a['last']<16 and bool(a['rights'].get('mail')) for a in devices))
        return dict(delivery=summary,windows=sys.platform=='win32',user=self.user[:12],epoch=self.epoch,devices=devices,lan=self.sync.enabled(),speed=self.speed.status() if self.speed else {},
                    events=self.events,models=tasks367.options(self.app),layout=self.pref,now=now(),ram=[free,total],disk=[disk.free,disk.total],
                    jobs=[{k:v for k,v in j.items() if k not in ('query','body','stamps','memo')} for j in self.jobs],running=(self.app.running or {}).get('action'))
    def fast(self,d):
        op=d['op']
        if op=='mesh':
            import mesh383
            return mesh383.request(self,d)
        if op=='video382':
            import video382
            return video382.request(self.root,d)
        if op=='motion374':
            import motion374
            return motion374.draft(self.root,d)
        if op=='store373':return suite373.store(self.root,d['request'])
        if op=='island373':
            check(sys.platform=='win32')
            if not hasattr(self,'island'):self.island=suite373.Island()
            return self.island.open()
        if op=='local':return library371.command(self,d['request'])
        if op.startswith('factory'):return factory37.command(self,d)
        if op=='add':return self.add(d)
        if op in ('memory','remember','forget'):return assist37.memory(self.root,op,d)
        if op=='forgetJob':
            check(d.get('approved') is True)
            check(not any(j['status'] in ACTIVE and j['id']==d['id'] for j in self.jobs),'Сначала остановите задачу')
            self.jobs=[j for j in self.jobs if j['id']!=d['id']];self.save();return {}
        if op in ('cancel','note','send','rerun'):
            j=next((j for j in self.jobs if j['id']==d['id']),None);check(j,'Задание не найдено')
            if op=='send':self.send(j,d['device'],False);return {}
            if op=='rerun':return {k:j[k] for k in ('query','body','kind','roles','factory') if k in j}
            check(j['status'] in ACTIVE,'Задание уже завершилось')
            if op=='cancel':
                if j['id'] in self.stops:self.stops[j['id']].set()
                else:self.clear_ticket(j['id']);j['status']='отменено'
            else:
                check(len(j['notes'])<5 and j['status']!='ожидает телефон')
                j['notes'].append(text(assist37.mask(d['note']),350))
            self.save();return {}
        if op=='layout':
            v=d['values'];items=v['order']
            check(sorted(items)==['cpu','disk','gpu','job','ram'])
            self.pref={'order':items};atomic(guarded(self.root,'layout.json'),dump(self.pref));return {}
        if op=='addresses':return [] if self.app.offline or platform36.locked() else speed37.addresses()
        if op=='startSpeed':
            check(self.sync.enabled() and d.get('approved') is True,'Разрешите домашнюю сеть')
            ip=private(d['ip']);check(not ip.startswith('127.'),'Нужен адрес ПК в домашней сети')
            if self.speed:self.speed.close()
            try:self.speed=speed37.Test(ip,lambda:self.sync.enabled() and not self.closed)
            except OSError:raise ValueError('Не удалось открыть адрес. Укажите IPv4 этого ПК.')
            self.log('Открыт разовый тест локальной сети')
            return self.speed.status()
        if op=='stopSpeed':
            if self.speed:self.speed.close()
            return {}
        if op in ('templates','template','removeTemplate'):
            v=load(self.root,'templates.json',[])
            if op=='template':
                check(len(v)<100)
                v.append(dict(id=uid(),name=text(d['name'],70),text=text(assist37.mask(d['text']),6000),category='Мои',external=True))
            if op=='removeTemplate':v=[m for m in v if m['id']!=d['id']]
            if op!='templates':atomic(guarded(self.root,'templates.json'),dump(v))
            return v
        raise ValueError('Нет такой команды')
def command(app,d):
    op=d['op']
    with app.sync.guard:
        current=tasks367.profile(app);h=getattr(app,'hub37',None)
        if not h or not h.valid():
            if h:h.close()
            h=app.hub37=Hub(app,current)
        check(op=='init' or (d.get('user')==current[:12] and d.get('epoch')==h.epoch),'Сеанс изменился. Перезагрузите страницу.')
        if op in ('init','state'):out=h.state()
        elif op not in ('monitor379','desk378','vault378','guard376','automation','business','creative','offline','audit','branches','view','fork','inspect','edit','apply','office','createBackup','getBackup','checkBackup','backup'):return h.fast(d)
        else:out=None
    if out is not None:
        out['gpu']=app.gpu.snapshot();out['cpu']=app.gpu.cpu_load()
    else:
        with h.lock:
            with h.sync.guard:check(h.valid())
            if op=='monitor379':
                import monitor379
                req=d['request']
                action=req['action']
                if action=='snapshot':
                    out=monitor379.snapshot(detail=req.get('detail') is not False)
                elif action=='startup':
                    out=monitor379.startup()
                elif action=='locks':
                    check(hasattr(h,'desk378'),'Обновите список файлов.')
                    out=monitor379.locks(h.desk378,req.get('id'))
                else:
                    check(action=='settings' and req.get('target') in ('startup','tasks') and req.get('approved') is True)
                    out=monitor379.open_settings(req['target'])
            elif op=='desk378':
                import desk378
                if not hasattr(h,'desk378'):h.desk378=desk378.Workspace(h.root)
                out=h.desk378.command(d['request'])
            elif op=='vault378':
                import vault378
                out=vault378.command(h.root,d['request'])
            elif op=='guard376':
                import guard376
                req=d['request']
                check(req['action'] not in ('health380','authorize380'))
                if req['action']=='securityStatus':
                    out=security380.status(h.root,app)
                elif req['action']=='access380':
                    with h.sync.guard:
                        check(h.valid())
                        out=guard376.command(h.root,app.p,req)
                        if req['key']=='web' and not out['web']:
                            app.reader.revoke()
                            torrent=getattr(app,'torrent37',None)
                            if torrent:torrent.agent_ticket=torrent.agent_key=''
                            app.agent.close()
                else:out=guard376.command(h.root,app.p,req)
            elif op=='offline':
                import offline372
                if not hasattr(h,'shelf'):h.shelf=offline372.Shelf(h)
                if d['request']['action']=='rank':security380.require(h.root,'model')
                out=h.shelf.command(d['request'])
            elif op=='automation':
                import automation372
                with h.sync.guard:
                    check(h.valid())
                    if not hasattr(h,'automation'):h.automation=automation372.Panel(h.root)
                out=h.automation.command(d['request'])
            elif op=='business':
                import business372
                out=business372.command(h.root,d['request'])
            elif op=='creative':
                import creative372
                out=creative372.command(h.root,d['request'])
            elif op=='audit':out=assist37.inspect(app.p,d)
            elif op=='office':out=office37.command(h.root,d['request'])
            elif 'backup' in op.lower():out=work37.backup(app.p,h.root,d)
            else:out=work37.putmain(app.p,h.root,d)
    with h.sync.guard:
        check(h.valid(),'Сеанс закрыт')
        if op in ('apply','fork','createBackup','checkBackup'):h.log({'apply':'Применена проверенная правка','fork':'Создана ветка','createBackup':'Создана копия','checkBackup':'Проверены суммы файлов'}[op])
        return out
