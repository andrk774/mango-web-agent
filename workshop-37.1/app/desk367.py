"""Isolated, opt-in local collaboration. New sessions never inherit project grants."""
import base64,json,secrets,time,math,unicodedata
from project import check,guarded,atomic,dump,now,sha,text,uid
from identity import filespace

CAP={'clip':'Буфер','file':'Файлы','input':'Указка','torrent':'Торренты','mail':'Почта'}
LIMIT=4*1024*1024
def checkfile(d):
    name=text(d['name'],100)
    stem=unicodedata.normalize('NFKC',name.split('.')[0].rstrip()).upper()
    reserved={'AUX','NUL','CON','PRN','CONIN$','CONOUT$',*('COM'+str(i) for i in range(10)),*('LPT'+str(i) for i in range(10))}
    check(name==d['name'] and not name.endswith('.') and stem not in reserved
          and len(name.encode('utf-8'))<=255 and not any(c in '/\\:*?"<>|' or
          unicodedata.category(c) in ('Cc','Cs','Zl','Zp') for c in name)
          and any(unicodedata.category(c)[0] not in ('Z','C') for c in name),'Смените имя файла')
    check(len(d['body'])<=5592408,'До 4 МиБ')
    b=base64.b64decode(d['body'],validate=True)
    check(len(b)<=LIMIT and sha(b)==d['hash'],'Размер или SHA-256 не совпадает')
    return dict(id=uid(),name=name,size=len(b),body=d['body'],hash=d['hash'])

class Desk:
    # All entry points run under Sync.guard. Invitations and payloads stay in RAM.
    def __init__(self,sync):
        self.sync=sync
        self.links={}
        self.ticket=None
        self.owner=None
        self.failed=False
    def path(self):
        return guarded(filespace(self.sync.p),'sessions-'+self.owner+'.json')
    def history(self):
        p=self.path()
        if not p.exists():return []
        check(p.stat().st_size<=512*1024)
        rows=json.loads(p.read_bytes())
        check(isinstance(rows,list) and len(rows)<=150 and all(
          isinstance(r,dict) and all(isinstance(r.get(k),str) for k in ('label','event','at')) for r in rows))
        return rows
    def journal(self):
        try:return self.history()
        except (OSError,ValueError,RecursionError):
            self.failed=True
            return []
    def log(self,label,event):
        try:
            rows=self.history()[-149:]
            rows.append(dict(label=label,event=event,at=now()))
            atomic(self.path(),dump(rows))
        except (OSError,ValueError,TypeError,KeyError,RecursionError):
            self.failed=True
    def clear(self):
        current=list(self.links.values())
        self.ticket=None
        self.links.clear()
        for a in current:self.log(a['label'],'Сеанс закрыт')
        self.owner=None
    def known(self,token,n=0):
        k=sha(token.encode())
        return k in self.links or bool(self.ticket and k==self.ticket['hash'] and time.monotonic()<self.ticket['until'] and n<1024)
    def desktop(self,d):
        s=self.sync
        check(s.profile.info()['kind']=='local','Войдите в локальный Mango ID')
        ident=s.profile.authorize()['id']
        if self.owner!=ident:
            self.clear()
            self.owner=ident
            self.failed=False
        action=d['action']
        if self.ticket and time.monotonic()>=self.ticket['until']:self.ticket=None
        if action=='addresses':
            check(s.enabled())
            import speed37
            return speed37.addresses()
        if action=='info':
            return dict(devices=[dict(device=a['device'],mailId=a.get('mailDevice','') if a['rights'].get('mail') else '',label=a['label'],rights=a['rights'].copy(),since=a['since'],last=int(time.monotonic()-a['last']),pending=list(a['pc'])) for a in self.links.values()],
                    history=self.journal() if d.get('journal') else [],failed=self.failed,
                    ticket=self.ticket['id'] if self.ticket else '',online=bool(s.live),lan=s.app.lan,
                    left=max(0,math.ceil(self.ticket['until']-time.monotonic())) if self.ticket else 0)
        if action=='endAll':
            self.clear()
            return {}
        if action=='discard':
            if self.ticket and d.get('ticket',self.ticket['id'])==self.ticket['id']:
                self.ticket=None
            return {}
        h=s.live
        check(h and s.enabled(),'Запустите локальную связь')
        if action=='invite':
            check(len(self.links)<6,'Уже шесть подключений')
            label=text(d.get('label') or 'Телефон',42)
            token=secrets.token_urlsafe(32)
            self.ticket=dict(id=uid(),hash=sha(token.encode()),until=time.monotonic()+120,label=label)
            self.log(label,'Создан QR · 120 с')
            return dict(ticket=self.ticket['id'],code=f'mangobridge://hub/{h.ip}/{h.server_port}/{h.pin}/{token}')
        k=next((k for k,a in self.links.items() if a['device']==d.get('device')),None)
        check(k,'Устройство отключено')
        a=self.links[k]
        if action=='grant':
            cap=d['cap']
            check(not a.get('post') or cap=='mail','В приложении «Почта» доступен только обмен письмами')
            check(cap in CAP and type(d['on']) is bool)
            if a['rights'][cap]==d['on']:return {}
            self.check_generation(a,d,cap)
            a['generation'][cap]+=1
            a['rights'][cap]=d['on']
            for key in ('pc','phone'):a[key].pop(cap,None)
            self.log(a['label'],CAP[cap]+(' · вкл' if d['on'] else ' · выкл'))
            return {}
        return self.transfer(k,'pc',d)
    def mobile(self,ident,token,d):
        check(self.owner==ident and self.known(token),'Недействительный сеанс')
        k=sha(token.encode())
        if d['op']=='deckJoin':
            t=self.ticket
            check(t and t['hash']==k and time.monotonic()<t['until'],'QR истёк')
            self.ticket=None
            secret=secrets.token_urlsafe(32)
            a=dict(post=d.get('client')=='post11',device=uid(),label=t['label'],since=now(),rights=dict.fromkeys(CAP,False),generation=dict.fromkeys(CAP,0),
                   last=time.monotonic(),pc={},phone={})
            self.links[sha(secret.encode())]=a
            self.log(a['label'],'Подключено · все каналы закрыты')
            return dict(device=a['device'],token=secret,label=a['label'])
        check(d['op']=='deck' and k in self.links and d.get('device')==self.links[k]['device'],'Нет доступа')
        self.links[k]['last']=time.monotonic()
        return self.transfer(k,'phone',d)
    @staticmethod
    def check_generation(a,d,cap):
        # A legacy Mobile Bridge might not send a generation. Rights are always checked.
        current=a['generation'][cap]
        stamp=d.get('generation',current)
        check(type(stamp)==int and stamp==current,'Права изменились. Обновите состояние канала.')
    def transfer(self,k,side,d):
        a=self.links[k]
        act=d['action']
        if act=='leave':
            self.links.pop(k)
            self.log(a['label'],'Отключено · '+('ПК' if side=='pc' else 'телефон'))
            return dict(ended=True)
        here=a[side]
        there=a['phone' if side=='pc' else 'pc']
        if act=='status':
            return dict(post=bool(a.get('post')),rights=a['rights'].copy(),generation=a['generation'].copy(),pending=list(here),outgoing=list(there),
                        pendingIds={cap:item['id'] for cap,item in here.items() if cap!='input'},
                        outgoingIds={cap:item['id'] for cap,item in there.items() if cap!='input'})
        cap=d['cap']
        if cap=='mail':
            check(side=='phone' and act=='mail')
            import library371
            return library371.exchange(self.sync.app,a,d)
        if cap=='torrent':
            check(side=='phone' and act=='torrent','Нет такой команды')
            import torrent37
            return torrent37.mobile(self.sync.app,a,d)
        check(a['rights'].get(cap),'Канал закрыт')
        self.check_generation(a,d,cap)
        if act=='withdraw':
            check(cap in ('clip','file') and cap in there and there[cap]['id']==d.get('id'),'Отправление изменилось или уже получено')
            del there[cap]
            return {}
        if act=='get':
            check(cap in here,'Пока пусто')
            item=here[cap]
            if cap=='input':here.pop(cap)
            return item
        if act=='ack':
            check(cap!='input' and cap in here and here[cap]['id']==d['id'],'Получите заново')
            del here[cap]
            return {}
        check(act=='put')
        if cap=='input':
            check(side=='phone')
            x,y=d['x'],d['y']
            check(all(type(v)==int and 0<=v<=1000 for v in (x,y)))
            item=dict(x=x,y=y)
        else:
            check(cap not in there,'Дождитесь получения предыдущей отправки')
            if cap=='file':item=checkfile(d)
            else:
                value=d['value']
                check(isinstance(value,str) and len(value)<=16000 and '\0' not in value)
                value.encode()
                item=dict(id=uid(),value=value)
        there[cap]=item
        return dict(sent=True,id=item.get('id'))
