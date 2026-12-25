"""One TLS listener per explicitly shared project. No remote command execution."""
import base64,hashlib,hmac,http.client,ipaddress,json,os,re,secrets,ssl,subprocess,sys,threading,time
from pathlib import Path
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from project import atomic,check,dump,now,sha,text,uid,redact,guarded
from identity import Profile,private,filespace
from library36 import SPACES,Tree,Mirror,directories
import platform36,platform,drafts
from vault import Vault
from features import safe_attachment,binary,record
from datetime import date

MAX=13*1024**2
QR=re.compile(r'mangobridge://hub/([\d.]+)/(\d{4,5})/([a-f0-9]{64})/([A-Za-z0-9_-]{43})')
FIELDS={'title':4000,'plan':8000,'criteria':1200,'owner':90,'due':10,'priority':12,'ocr':24000}
PERMISSIONS=('read','comment','edit')
def tls(p,ip):
    folder=filespace(p)
    path=folder/(ip+'.pem')
    if not path.exists() or time.time()-path.stat().st_mtime>350*86400:
        exe='mango-cert.exe' if sys.platform=='win32' else 'mango-cert'
        prog=Path(__file__).with_name(exe)
        allowed={'mango-cert':'31f6adf3de8fc9b4f724f8b8214120c345f94baa9053f7cf1712d3ae3cd78b80','mango-cert.exe':'10a1ef0056f05c321f0b174b2d873b689dc2de9af50d788edb4949e93696cb9f'}
        check(sha(prog.read_bytes())==allowed[exe],'Проверьте утилиту сертификатов')
        if sys.platform!='win32' and not os.access(prog,os.X_OK):prog.chmod(0o700)
        atomic(path,subprocess.check_output([str(prog),ip],timeout=8))
    context=ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER);context.minimum_version=ssl.TLSVersion.TLSv1_2
    context.load_cert_chain(path)
    cert=path.read_text().split('-----END CERTIFICATE-----')[0]+'-----END CERTIFICATE-----'
    return context,sha(ssl.PEM_cert_to_DER_cert(cert))

def transport(conn,req):
    host=private(conn['ip'])
    ctx=ssl.SSLContext(ssl.PROTOCOL_TLS_CLIENT);ctx.check_hostname=False;ctx.verify_mode=ssl.CERT_NONE
    ctx.minimum_version=ssl.TLSVersion.TLSv1_2
    c=http.client.HTTPSConnection(host,conn['port'],context=ctx,timeout=12)
    try:
        c.connect()
        check(hmac.compare_digest(sha(c.sock.getpeercert(binary_form=True)),conn['pin']),'Сменился сертификат устройства. Подключитесь повторно.')
        c.request('POST','/v1/sync',dump(req),{'Authorization':'Bearer '+conn['token'],'Content-Type':'application/json'})
        r=c.getresponse();check(r.status==200,'Сервер недоступен')
        b=r.read(MAX+1);check(len(b)<=MAX)
        result=json.loads(b)
        check(not result.get('error'),result.get('error'))
        return result
    except (OSError,http.client.HTTPException) as exc:
        raise ValueError('Нет соединения с владельцем. Проверьте адрес и локальную сеть.') from exc
    finally:c.close()

class LAN(ThreadingHTTPServer):
    daemon_threads=True
    allow_reuse_address=(sys.platform!='win32')
    def verify_request(self,sock,addr):
        try:private(addr[0]);return self.slots.acquire(blocking=False)
        except Exception:return False
    def process_request_thread(self,request,addr):
        try:
            request.settimeout(12)
            with self.context.wrap_socket(request,server_side=True) as stream:
                self.finish_request(stream,addr)
        except (OSError,ValueError):pass
        finally:self.slots.release();self.shutdown_request(request)

class Transfer(BaseHTTPRequestHandler):
    def log_message(self,*args):pass
    def do_POST(self):
        try:
            check(self.path=='/v1/sync' and not self.headers.get('Origin') and not self.headers.get('Transfer-Encoding'))
            auth=self.headers.get('Authorization','')
            check(re.fullmatch(r'Bearer [A-Za-z0-9_-]{43}',auth),'Ссылка недействительна')
            n=int(self.headers['Content-Length']);check(0<n<=MAX)
            token=auth[7:]
            # Check the ticket before accepting a large body.
            if n>65536:self.server.owner.precheck(self.server,token,n)
            raw=self.rfile.read(n)
            self.server.owner.precheck(self.server,token,n)
            payload=json.loads(raw)
            result=self.server.owner.exchange(self.server,token,payload)
            b=dump(result);check(len(b)<=MAX,'Слишком большой пакет')
        except Exception as exc:
            b=dump({'error':str(exc)[:150] if type(exc)==ValueError and exc.args else 'Проверьте запрос или доступ'})
        self.send_response(200);self.send_header('Content-Type','application/json')
        self.send_header('Cache-Control','no-store');self.send_header('Content-Length',str(len(b)));self.end_headers();self.wfile.write(b)

def public_task(t):
    base={k:t.get(k) for k in ('id','title','plan','criteria','owner','due','comments','status','files','route','steps','proof','checks','captures','attachments','page','ocr','at','runs','events','proposals','conflicts') if k in t}
    base['priority']=t.get('priority','normal')
    base['review']=bool(t.get('package'))
    return base

def value(field,v):
    check(field in FIELDS and isinstance(v,str))
    v=text(v,FIELDS[field]) if v or field=='title' else ''
    if field=='due' and v:date.fromisoformat(v)
    if field=='priority':check(v in ('normal','high','low'))
    return redact(v) if field=='ocr' else v

def conflict(t,k,other,base):
    book=t.setdefault('conflicts',{})
    check(len(book)<80,'Сначала разберите различия')
    key=sha(dump([k,t[k],other]))[:32]
    book.setdefault(key,dict(field=k,local=t[k],other=other,base=value(k,base)))

class Sync:
    def __init__(self,app):
        self.app=app;self.p=app.p;self.profile=Profile(app.p);self.live=None;self.ticket={};self.link_lock=threading.Lock()
        self.guard=threading.RLock()
        from desk367 import Desk
        self.deck=Desk(self)
        self.task_epoch=uid();self.task_marks={}
        self.drafts=drafts.Drafts();self.vaults={};self.db_report={};self.library_cache={};self.pending_approval=None;self.last_mirror={}
        self.mirror_lock=threading.Lock();self.monitor=None;self.close_event=threading.Event()
    def vault(self,ident):
        if ident not in self.vaults:self.vaults[ident]=Vault(filespace(self.p).parent,ident)
        return self.vaults[ident]
    def dbtick(self):
        with self.guard:
            if not self.profile.active:return
            if self.profile.read().get('kind')=='oidc' and not self.enabled():return
            owner=self.profile.authorize();v=self.vault(owner['id'])
            self.app.gpu.record(v)
            if owner.get('dbauto'):v.refresh(self.profile)
            p=filespace(self.p)/'peer.json'
            if not self.enabled() or not p.exists():return
            conn=json.loads(p.read_bytes())
            if not conn.get('dbmirror'):return
        def send(req):
            check(self.enabled() and self.profile.active==v.ident and p.exists() and json.loads(p.read_bytes())==conn)
            return transport(conn,dict(req,device=conn['device'],project=conn['project']))
        self.db_report=v.bridge(conn,send)
    def library(self,ident,spaces,copy=False):
        check(spaces and all(k in SPACES for k in spaces),'Нет доступа к папкам')
        k=(ident,tuple(spaces),copy)
        if k not in self.library_cache:
            root=directories(filespace(self.p).parent,ident,copy)
            check(not root.resolve().is_relative_to(self.p.root))
            self.library_cache[k]=Tree(root,spaces)
        return self.library_cache[k]
    def enabled(self):
        return self.app.lan and not (self.app.offline or platform36.locked())
    def monitor_start(self):
        if self.monitor and self.monitor.is_alive():return
        def watch():
            tick=0;nextdb=0
            while not self.close_event.wait(.75):
                if time.monotonic()>=nextdb:
                    nextdb=time.monotonic()+4
                    try:self.dbtick()
                    except Exception:self.db_report={'error':'Проверьте привязку двух ПК, доступ к источникам и сеть'}
                if not self.app.lan:continue
                if not self.enabled():
                    self.app.dispatch(self.app.key,'mode',dump({'lan':False}));continue
                if time.monotonic()>=tick:
                    tick=time.monotonic()+5
                    try:self.mirror()
                    except Exception as exc:
                        self.last_mirror={'error':str(exc)[:160] if isinstance(exc,ValueError) else 'Проверьте соединение и место'}
        self.monitor=threading.Thread(target=watch,daemon=True);self.monitor.start()
    def mirror(self):
        with self.mirror_lock:
            path=filespace(self.p)/'peer.json'
            if not path.exists():return {}
            conn=json.loads(path.read_bytes())
            if not conn.get('spaces') or not conn.get('mirror'):return {}
            def ask(d):
                check(self.enabled() and path.exists() and json.loads(path.read_bytes())==conn,'Копия отключена')
                return transport(conn,dict(d,device=conn['device'],project=conn['project']))
            tree=self.library(conn['identity'],conn['spaces'],True)
            result=Mirror(tree,ask,conn['device'],conn['role']=='edit').tick()
            self.last_mirror=dict(result,at=now())
            return self.last_mirror
    def approval(self,label,stop):
        with self.guard:
            data=self.profile.authorize()
            check(self.live and self.enabled() and any(m.get('approve') for m in data['devices'].values()),'Назначьте устройство для подтверждений в Mango ID')
            check(not self.pending_approval,'Дождитесь предыдущего решения')
            job=dict(id=uid(),action=text(label,260),until=time.monotonic()+25)
            self.pending_approval=job
        try:
            while not stop.wait(.1):
                with self.guard:
                    check(self.enabled() and self.pending_approval is job and time.monotonic()<job['until'],'Истёк срок или доступ отключён')
                    if 'answer' in job:
                        item=self.profile.authorize()['devices'].get(job['actor'],{})
                        check(item.get('approve') and job['answer'] is True,'Устройство отклонило действие')
                        return
            raise ValueError('Остановлено')
        finally:
            with self.guard:
                if self.pending_approval is job:self.pending_approval=None
    def respond(self,dev,d,key):
        check(dev.get('approve'),'Нет права подтверждать')
        a=self.pending_approval
        valid=a and time.monotonic()<a['until'] and 'answer' not in a
        if d['op']=='approval':
            return dict(request=dict(id=a['id'],action=a['action'],left=round(a['until']-time.monotonic(),2)) if valid else None)
        check(valid and d.get('id')==a['id'] and type(d.get('answer'))==bool,'Запрос уже закрыт или изменился')
        a.update(actor=key,answer=d['answer'])
        return dict(ok=True)
    def stop(self,logout=False):
        with self.guard:
            if getattr(self.app,'torrent37',None):
                import torrent37
                torrent37.stop(self.app)
            listener=self.live;self.live=None;self.deck.clear();self.ticket.clear();self.pending_approval=None
            if logout:
                if hasattr(self.app,'hub37'):self.app.hub37.close()
                if hasattr(self.app,'uia'):self.app.uia.stop();del self.app.uia
                self.task_epoch=uid();self.task_marks.clear()
                with self.p.lock:
                    run=self.app.running
                    if run and run.get('job'):run['stop'].set()
                self.app.gpu.owner=None;self.drafts.clients.clear();self.profile.logout()
        if listener:
            listener.shutdown();listener.server_close()
    def status(self):
        with self.guard:
            info=self.profile.info()
            data=self.profile.read() if info['active'] else {}
            linked=None
            path=filespace(self.p)/'peer.json'
            if not info['kind'] and not info.get('existing') and path.is_file():
                conn=json.loads(path.read_bytes())
                if conn.get('enroll'):linked=conn['account']
            return dict(**info,linked=linked,locked=platform36.locked(),offline=self.app.offline,spaces=SPACES,ip=self.live.ip if self.live else data.get('ip',''),port=self.live.server_port if self.live else data.get('port',38610),online=bool(self.live),devices=[dict(key=k,**v) for k,v in data.get('devices',{}).items()],lan=self.app.lan)
    def command(self,d):
        op=d['op']
        if op=='status':return self.status()
        if op in ('off','logout'):
            self.stop(op=='logout');return self.status()
        if op=='remote':return self.remote(d)
        if op=='pairlocal':
            with self.link_lock:
                path=filespace(self.p)/'peer.json'
                check(path.is_file() and self.enabled(),'Сначала привяжите второй ПК по QR')
                conn=json.loads(path.read_bytes())
                check(conn.get('enroll') and conn['role']=='edit' and conn['dbs'])
                proof=transport(conn,dict(op='enroll',project=conn['project'],device=conn['device']))
                with self.guard:
                    check(self.enabled() and proof['identity']==conn['identity'] and conn['account']==d.get('account'),'Привязка изменилась')
                    result=self.profile.local(dict(name=proof['name'],password=d['password'],create=True),paired=conn['identity'])
                    conn.update(enroll=False,dbmirror=True);atomic(path,dump(conn))
                    self.monitor_start()
                    return result
        if op=='policy':
            check(type(d.get('locked'))==bool)
            check(not self.app.offline or d['locked'],'Строгий автономный запуск')
            filespace(self.p)
            platform36.toggle(d['locked'])
            if d['locked']:self.app.dispatch(self.app.key,'mode',dump(dict(lan=False)))
            return self.status()
        with self.guard:
            if op=='register':
                result=self.profile.local(d)
                if getattr(self.app,'torrent37',None):
                    import torrent37
                    torrent37.stop(self.app)
                if self.profile.read().get('dbauto'):self.monitor_start()
                return result
            if op=='login':
                check(self.enabled(),'Сначала разрешите локальную сеть')
                return self.profile.begin(d)
            owner=self.profile.authorize()
            if op.startswith('db'):
                v=self.vault(owner['id'])
                if op=='dbdraft':return self.drafts.issue(owner['id'],d['app'])
                if op=='dbauto':
                    check(type(d.get('on'))==bool)
                    owner['dbauto']=d['on'];self.profile.write(owner)
                    if owner['dbauto']:self.monitor_start()
                    return {}
                if op=='dbrefresh':return v.refresh(self.profile)
                if op=='dbinfo':return dict(v.command(d),editors=drafts.available(),auto=owner.get('dbauto',False),bridge=self.db_report)
                return v.command(d)
            if op in ('library','publish','fetch','archive','restore','select','resultfile'):
                tree=self.library(owner['id'],SPACES)
                if op=='library':return dict(tree.scan(),path=str(tree.base/'data'),history=tree.archived())
                if op=='select':
                    atomic(filespace(self.p).parent/'selected.json',dump(dict(id=owner['id'])))
                    return dict(path=str(tree.base/'data'))
                if op=='restore':return tree.restore(d['key'])
                if op=='resultfile':
                    body=self.app.dispatch(self.app.key,'report',b'{}')
                    name='Workshop/'+sha(body)[:12]+'.html'
                    target=tree.path(name)
                    if not target.exists():atomic(target,body)
                    return dict(name=name)
                return tree.exchange(d,'host',True)
            if op=='start':
                check(not self.live and self.enabled(),'Включите локальную сеть или остановите прежний сеанс')
                ip=private(d['ip']);port=int(d.get('port',38610));check(1024<=port<=65535)
                ctx,pin=tls(self.p,ip)
                server=LAN((ip,port),Transfer);server.context=ctx;server.owner=self
                server.ip=ip;server.pin=pin;server.slots=threading.BoundedSemaphore(10)
                self.live=server
                threading.Thread(target=server.serve_forever,args=(.15,),daemon=True).start()
                owner.update(ip=ip,port=server.server_port);self.profile.write(owner)
                return self.status()
            if op=='invite':
                h=self.live;check(h and d['role'] in PERMISSIONS)
                check(len(owner['devices'])<32,'Отзовите лишние устройства')
                spaces=d.get('spaces',[])
                check(type(spaces)==list and len(spaces)<=len(SPACES) and all(k in SPACES for k in spaces))
                if spaces:self.library(owner['id'],spaces)
                dbs=d.get('dbs',[])
                check(type(dbs)==list and len(dbs)<=len(SPACES) and all(k in SPACES for k in dbs))
                enroll=d.get('enroll') is True
                if enroll:check(owner['kind']=='local' and dbs and d['role']=='edit','Для своего второго ПК выберите изменение и хотя бы одну базу')
                studio_id=d.get('studio','')
                if studio_id:
                    import studio
                    check(any(a['root']==studio_id for a in studio.choices(self,owner['id'])),'Нет такого брифа')
                academy=d.get('academy','')
                if academy:
                    import academy365
                    check(any(a['root']==academy for a in academy365.choices(self,owner)),'Нет такой колоды')
                token=secrets.token_urlsafe(32);self.ticket={token:dict(studio=studio_id,academy=academy,gpu=d.get('gpu') is True,enroll=enroll,dbs=sorted(set(dbs)),spaces=sorted(set(spaces)),approve=d.get('approve') is True,role=d['role'],files=d.get('files') is True,until=time.monotonic()+120,label=text(d['label'],60))}
                return dict(code=f'mangobridge://hub/{h.ip}/{h.server_port}/{h.pin}/{token}',fp=h.pin[:8].upper())
            if op=='cancel':
                if 'code' in d:self.ticket.pop(d['code'].rsplit('/',1)[-1],None)
                else:self.ticket.clear()
                return {}
            if op=='revoke':
                item=owner['devices'].pop(d['key'],None)
                if item and item.get('approve'):
                    self.pending_approval=None
                    if self.app.running and self.app.running.get('direct'):self.app.running['stop'].set()
                self.profile.write(owner);self.ticket.clear()
                if item:
                    with self.p.lock:self.p.log(self.p.load(),{},'Отозвано устройство · '+item['label'])
                return {}
            raise ValueError('Неизвестное действие')
    def precheck(self,server,token,n):
        with self.guard:
            check(server is self.live and self.enabled() and self.profile.active,'Сеанс закрыт')
            check(self.deck.known(token,n) or (token in self.ticket and n<1024) or sha(token.encode()) in self.profile.read()['devices'],'Доступ отозван или приглашение недействительно')
    def exchange(self,server,token,d):
        with self.guard:
            check(server is self.live and self.enabled(),'Сеанс закрыт')
            owner=self.profile.authorize()
            if self.deck.known(token):return self.deck.mobile(owner['id'],token,d)
            if d['op']=='join':
                item=self.ticket.pop(token,None)
                check(item and item.pop('until')>time.monotonic(),'QR устарел или использован')
                secret=secrets.token_urlsafe(32);key=sha(secret.encode())
                item.update(since=now(),device=uid())
                owner['devices'][key]=item;self.profile.write(owner)
                with self.p.lock:
                    s=self.p.load();self.p.log(s,{},'Привязка · '+item['label']+' · '+item['role'])
                return dict(token=secret,studio=item.get('studio',''),academy=item.get('academy',''),gpu=item.get('gpu',False),enroll=item.get('enroll',False),dbs=item['dbs'],spaces=item['spaces'],approve=item['approve'],identity=owner['id'],role=item['role'],device=item['device'],project=s['id'],account=owner['id'][:12],name=s['name'])
            dev=owner['devices'].get(sha(token.encode()))
            check(dev and d.get('device')==dev['device'],'Доступ отозван')
            with self.p.lock:check(d['project']==self.p.load()['id'],'Проект изменился')
            if d['op']=='studio':
                import studio
                return studio.exchange(self,owner['id'],dev,d)
            if d['op']=='academy':
                import academy365
                check(dev.get('academy'),'Обмен колодой не разрешён')
                return academy365.update(self,owner,d,dev['academy'])
            if d['op']=='gpu':
                check(dev.get('gpu') is True,'Нет права видеть GPU')
                return self.app.gpu.snapshot()
            if d['op']=='enroll':
                check(owner['kind']=='local' and dev.get('enroll') and dev.get('dbs') and dev['role']=='edit','Нет разрешения для второго ПК')
                return dict(identity=owner['id'],name=owner['name'])
            if d['op'] in ('dbput','dbdelta'):
                return self.vault(owner['id']).command(d,dev.get('dbs',[]),dev['device'],dev['role']=='edit')
            if d['op'] in ('approval','answer'):return self.respond(dev,d,sha(token.encode()))
            if d['op'] in ('catalog','publish','archive','fetch'):
                tree=self.library(owner['id'],dev.get('spaces',[]))
                return tree.exchange(d,dev['device'],dev['role']=='edit')
            with self.p.lock:
                s=self.p.load()
                if d['op']=='get':return self.get(s,dev,d)
                check(d['op']=='sync')
                if 'event' in d:
                    self.apply(s,dev,d['event'])
                    s=self.p.load()
                return self.view(s,dev,d)
    def view(self,s,dev,d):
        # Hash the visible version only. Clients can retrieve changed cards individually.
        files={}
        if dev['files']:
            for name in set(f for t in s['tasks'].values() for f in t['files']+([t['route']] if t['route'] else [])):
                try:files[name]=sha(self.p.file(name).read_bytes())
                except (ValueError,OSError):pass
        manifest={};changed={};size=0
        for tid,t in s['tasks'].items():
            row=public_task(t)
            if t.get('revision') and not self.p.verify(t):row['status']='outdated'
            buf=dump(row);h=sha(buf);manifest[tid]=h
            if d.get('known',{}).get(tid)==h:continue
            check(len(buf)<10*1024**2,'Карточка слишком велика')
            if size+len(buf)<=10*1024**2:
                size+=len(buf);changed[tid]=row
        return dict(name=s['name'],project=s['id'],role=dev['role'],seq=s.get('replication',{}).get(dev['device'],0),manifest=manifest,changed=changed,files=files)
    def get(self,s,dev,d):
        if d['kind']=='file':
            name=d['name'];check(dev['files'] and any(name in t['files'] or name==t['route'] for t in s['tasks'].values()))
            b=self.p.file(name).read_bytes();check(sha(b)==d['hash'],'Файл обновился')
        else:
            t=self.p.task(s,d['id'])
            if d['kind']=='attachment':b=binary(self.p,t,d)
            elif d['kind']=='frame':
                check(re.fullmatch('(?:before|after)-(?:390|768|1440)',d['key']))
                b=base64.b64decode(self.p.picture(t,d['key'])[22:])
                check(sha(b)==d['hash'])
            else:raise ValueError('Неизвестный вид файла')
        check(len(b)<=8*1024**2,'Файл больше 8 МиБ')
        return dict(hash=sha(b),body=base64.b64encode(b).decode())
    def apply(self,s,dev,e):
        p=self.p;device=dev['device'];op=e['kind'];ident=e.get('id')
        ledger=s.setdefault('replication',{});prev=ledger.get(device,0)
        n=e['seq'];check(type(n)==int and n>=1)
        if n<=prev:return
        check(n==prev+1,'Нужно восстановить очередь')
        check(dev['role']=='edit' or (dev['role']=='comment' and op=='comment'),'Нет прав на изменение')
        check(not self.app.running,'Выполняется проверка, повторите позже')
        ledger[device]=n
        if op=='create':
            check(re.fullmatch('[0-9a-f]{24}',ident) and ident not in s['tasks'])
            t=p.create(s,dict(id=ident,title=value('title',e['title'])))
        else:
            t=p.task(s,ident)
            if op=='edit':
                patch={}
                for k,v in e['fields'].items():
                    v=value(k,v);current=t.get(k,'normal' if k=='priority' else '')
                    if current==v:continue
                    if current!=e['base'][k]:
                        t.setdefault(k,current);conflict(t,k,v,e['base'][k])
                    else:patch[k]=v
                if 'priority' in patch:t['priority']=patch.pop('priority')
                p.update(s,t,patch,persist=False)
            elif op=='comment':
                check(len(t['comments'])<2000)
                t['comments'][uid()]=text(e['body'],3000)
            elif op=='attach':safe_attachment(p,t,e)
            elif op=='propose':
                check(dev['files'] and e['name'] in t['files'])
                name=e['name'];source=p.source(name)
                check(re.fullmatch('[a-f0-9]{64}',e['from']) and isinstance(e['body'],str) and len(e['body'].encode())<=2**21)
                proposals=t.setdefault('proposals',{})
                check(len(proposals)<32,'Разберите предложения на ПК')
                path=sha(e['body'].encode())
                atomic(p.internal('proposals/'+path+'.txt'),e['body'].encode())
                proposals[uid()]=dict(name=name,base=e['from'],hash=path,at=now(),author=dev['label'],conflict=sha(source.encode())!=e['from'])
            else:raise ValueError('Неизвестная операция')
        record(s,t,'Синхронизация',dev['label']+' · '+op)
        p.log(s,t,'Синхронизация · '+dev['label']+' · '+op)
    def remote(self,d):
        if d.get('action')=='mirror':return self.mirror()
        with self.link_lock:
            folder=filespace(self.p);path=folder/'peer.json';cache=folder/'copy.json'
            op=d['action']
            if op=='forget':
                path.unlink(missing_ok=True);cache.unlink(missing_ok=True);self.last_mirror={};return {}
            if op=='read':
                if not path.exists():return {}
                conn=json.loads(path.read_bytes())
                data=json.loads(cache.read_bytes()) if cache.exists() else {}
                check(not data or data.get('device')==conn['device'])
                return dict(gpu=conn.get("gpu",False),dbmirror=conn.get('dbmirror',False),dbs=conn.get('dbs',[]),spaces=conn.get('spaces',[]),approve=conn.get('approve',False),mirror=conn.get('mirror',False),report=self.last_mirror,device=conn['device'],project=conn['project'],account=conn['account'],name=conn['name'],role=conn['role'],data=data)
            if op=='store':
                check(path.exists() and d['data']['device']==json.loads(path.read_bytes())['device'])
                generation=json.loads(cache.read_bytes()).get('generation',0) if cache.exists() else 0
                check(d['data'].get('generation',0)==generation,'Копия обновлена в другом окне. Скопируйте свой текст и обновите страницу.')
                data=dict(d['data'],generation=generation+1)
                atomic(cache,dump(data));return dict(generation=generation+1)
            if op=='dbmirror':
                conn=json.loads(path.read_bytes());check(conn.get('dbs') and type(d.get('on'))==bool)
                if d['on']:
                    check(self.profile.active==conn['identity'] and conn['role']=='edit','Сначала войдите на втором ПК через тот же Mango ID. Нужна роль редактора.')
                    self.monitor_start()
                conn['dbmirror']=d['on'];atomic(path,dump(conn));return {}
            if op=='mirror-select':
                conn=json.loads(path.read_bytes())
                check(conn.get('mirror') and 'Web-Agent' in conn['spaces'] and conn['role']=='edit')
                tree=self.library(conn['identity'],conn['spaces'],True)
                atomic(folder.parent/'selected.json',dump(dict(id=conn['identity'],copy=True)))
                return dict(path=str(tree.base/'data'))
            if op=='mirror-status':return self.last_mirror
            if op=='mirror-switch':
                conn=json.loads(path.read_bytes());check(conn.get('spaces'))
                check(type(d.get('on'))==bool)
                conn['mirror']=d['on']
                if conn['mirror']:
                    tree=self.library(conn['identity'],conn['spaces'],True)
                    self.last_mirror=dict(path=str(tree.base/'data'))
                atomic(path,dump(conn))
                if conn['mirror']:self.monitor_start()
                return self.last_mirror
            check(self.enabled(),'Сеть отключена')
            if op=='join':
                check(not path.exists(),'Сначала отключите предыдущую копию')
                m=QR.fullmatch(d['code']);check(m,'Проверьте приглашение')
                conn=dict(ip=private(m[1]),port=int(m[2]),pin=m[3],token=m[4])
                item=transport(conn,dict(op='join'))
                check(re.fullmatch('[A-Za-z0-9_-]{43}',item['token']) and item['role'] in PERMISSIONS)
                conn.update({k:item[k] for k in ('token','role','device','project','account','name','identity','approve','spaces','dbs','enroll','gpu') if k in item})
                self.last_mirror={};atomic(path,dump(conn))
                return {k:v for k,v in item.items() if k!='token'}
            check(op=='send' and path.exists())
            c=json.loads(path.read_bytes())
            req=d['request'];check(req['op'] in ('gpu','sync','get','approval','answer','dbput','dbdelta','catalog','fetch','publish','archive'))
            req.update(device=c['device'],project=c['project'])
            return transport(c,req)

