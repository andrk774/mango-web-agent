"""Local first BitTorrent engine. One store per Workshop project & local profile."""
import base64, hashlib, hmac, ipaddress, json, os, re, secrets, shutil, threading, time
from pathlib import Path
from urllib.parse import parse_qs, urlsplit, quote
from project import check, atomic, guarded, dump, sha, uid, now
from identity import private, filespace
import tasks367

MiB=1024**2
CHUNK=512*1024
MAX_META=2*MiB
LIMIT=2**41
def library():
    try:
        import libtorrent as lt
        if not hasattr(lt,"torrent_info"):raise ImportError
    except (OSError,ImportError):
        raise ValueError('Нужны встроенный Python 3.13 x64, libtorrent и библиотеки Microsoft Visual C++ x64')
    return lt

def segment(x):
    if type(x)==bytes:x=x.decode('utf-8')
    check(type(x)==str and 0<len(x)<=155 and x.strip()==x and not x.endswith('.') and
          x not in ('.','..') and not re.search(r'[\x00-\x1f\\/:*?"<>|\u202a-\u202e\u2066-\u2069]',x)
          and not re.match(r'(?i)^(con|aux|prn|nul|com[1-9¹²³]|lpt[1-9¹²³]|conin\$|conout\$) *(?:\.|$)',x),
          'Небезопасное или неподдерживаемое имя файла')
    return x

def address(value,public=False):
    if not value:return ''
    ip,sep,port=value.strip().rpartition(':')
    check(sep and port.isascii() and port.isdecimal() and 0<int(port)<65536,'Укажите IPv4:порт')
    addr=ipaddress.IPv4Address(ip)
    if public:check(addr.is_global and not addr.is_multicast,'Нужен публичный IPv4')
    else:private(ip)
    return str(addr)+':'+str(int(port))
def magnet(raw,public=False):
    check(type(raw)==str and len(raw)<=8192)
    u=urlsplit(raw.strip())
    check(u.scheme=='magnet' and not u.netloc,'Ожидается Magnet')
    q=parse_qs(u.query,max_num_fields=100)
    hashes=[x[9:] for x in q.get('xt',[]) if x.lower().startswith('urn:btih:')]
    check(len(hashes)==1,'Нужен один хеш BTIH v1 или гибридной раздачи')
    key=hashes[0].lower()
    if re.fullmatch('[a-z2-7]{32}',key):key=base64.b32decode(key.upper()).hex()
    check(re.fullmatch('[a-f0-9]{40}',key) and int(key,16),'Неверный BTIH')
    peer=next(iter(q.get('x.pe',[])),'')
    try:peer=address(peer,public)
    except ValueError:peer=''
    return key,peer
def path_ok(folder):
    check(folder.resolve()==folder and not folder.is_symlink(),'Ожидается обычная папка')
    if folder.exists():
        check(folder.is_dir())
        for dirpath,dirs,files in os.walk(folder):
            for name in dirs+files:
                f=Path(dirpath)/name
                check(not f.is_symlink() and f.resolve()==f and (f.is_dir() or f.is_file() and f.stat().st_nlink==1),'Уберите ссылки из папки загрузки')
    return folder
def decode(raw):
    lt=library()
    check(0<len(raw)<=MAX_META,'Торрент до 2 МиБ')
    try:
        obj=lt.bdecode(raw)
        info=obj[b'info']
        check(isinstance(info,dict) and b'pieces' in info and not info.get(b'symlink path') and b'l' not in info.get(b'attr',b''),'Нужна раздача v1 или гибрид без ссылок')
        # Retain only the hashed dictionary and optional v2 piece layers.
        clean={b'info':info}
        if b'piece layers' in obj:clean[b'piece layers']=obj[b'piece layers']
        meta=lt.bencode(clean)
        ti=lt.torrent_info(meta)
        check(ti.info_section()==lt.bencode(info) and ti.info_section()==lt.torrent_info(raw).info_section(),'Проверьте каноническое кодирование torrent')
        count=ti.num_files()
        check(0<count<=2500 and 0<ti.total_size()<=LIMIT and 0<ti.piece_length()<=16*MiB,'Предел 2500 файлов и 2 ТиБ')
        segment(info[b'name']);segment(info.get(b'name.utf-8',info[b'name']))
        names=set()
        for f in info.get(b'files',[]):
            check(b'l' not in f.get(b'attr',b'') and b'symlink path' not in f,'Символические ссылки запрещены')
            for key in (b'path',b'path.utf-8'):
                if key in f:
                    check(type(f[key])==list and 0<len(f[key])<=32)
                    for part in f[key]:segment(part)
        fs=ti.layout()
        for i in range(count):
            check(not (int(fs.file_flags(i)) & int(lt.file_storage.flag_symlink)),'Ссылки запрещены')
            name=fs.file_path(i).replace('\\','/')
            for part in name.split('/'):segment(part)
            check(name.casefold() not in names and len(name)<600,'Повтор или длинное имя')
            names.add(name.casefold())
        for name in names:
            parts=name.split('/')
            check(not any('/'.join(parts[:i]) in names for i in range(1,len(parts))),'Файл и каталог с одним именем')
        return str(ti.info_hashes().v1),meta,ti
    except (ValueError,UnicodeError):raise
    except Exception as e:raise ValueError('Повреждённый или неподдерживаемый .torrent') from e

def create_meta(path,name):
    lt=library()
    size=path.stat().st_size
    check(0<size<=LIMIT)
    block=256*1024
    while (size+block-1)//block>80000 and block<16*MiB:block*=2
    pieces=bytearray()
    with path.open('rb') as f:
        while buf:=f.read(block):pieces.extend(hashlib.sha1(buf).digest())
    return lt.bencode({b'info':{b'name':segment(name).encode(),b'length':size,b'piece length':block,b'pieces':bytes(pieces)}})
def number(d,key,low,high):
    n=d.get(key)
    check(type(n)==int and low<=n<=high,'Недопустимый параметр '+key)
    return n
def scope(ip,public):
    allowed=['10.0.0.0/8','172.16.0.0/12','192.168.0.0/16'] if ip!='127.0.0.1' else ['127.0.0.0/8']
    lt=library()
    filt=lt.ip_filter()
    filt.add_rule('::','ffff:ffff:ffff:ffff:ffff:ffff:ffff:ffff',1)
    if public:
        allowed+=['0.0.0.0/8','127.0.0.0/8','100.64.0.0/10','169.254.0.0/16','224.0.0.0/3']
    else:filt.add_rule('0.0.0.0','255.255.255.255',1)
    for network in allowed:
        n=ipaddress.ip_network(network);filt.add_rule(str(n.network_address),str(n.broadcast_address),int(public))
    return filt
class Engine:
    def __init__(self,root,enabled=lambda:True):
        self.root=Path(root).absolute()
        check(self.root.resolve()==self.root)
        self.root.mkdir(parents=True,exist_ok=True,mode=0o700)
        self.db=guarded(self.root,'queue.json')
        data=json.loads(self.db.read_bytes()) if self.db.exists() else {}
        self.prefs=data.get('prefs',dict(up=0,down=0,slots=2,begin=0,end=0))
        self.rows=data.get('rows',[])
        self.handles={};self.sessions={};self.pending={};self.error={};self.active=set()
        self.ip='';self.enabled=enabled;self.lock=threading.RLock()
        self.agent_key='';self.agent_until=0;self.agent_ticket=''
        self.until=0;self.wake=threading.Event();self.thread=None;self.closed=False
        self.meta={};self.last={};self.hashing=set()
        for r in self.rows:
            p=guarded(self.root,r['id']+'.torrent')
            if p.exists():
                try:
                    k,_,ti=decode(p.read_bytes());check(k==r['id']);self.meta[k]=ti
                except Exception:self.error[r['id']]='Метаданные не прошли проверку'
    def save(self):atomic(self.db,dump(dict(rows=self.rows,prefs=self.prefs)))
    def folder(self,k):
        check(re.fullmatch('[a-f0-9]{40}',k))
        return self.root/k
    def start(self,ip,public=False,port=0):
        check(self.enabled() and not self.closed,'Разрешите локальную сеть в Mango')
        private(ip);check(not self.sessions,'Сначала отключите предыдущий сеанс')
        lt=library();self.ip=ip
        try:
            for mode in ([False,True] if public else [False]):
                addr=ip+':'+str(0 if mode else port)
                cfg=dict(listen_interfaces=addr,outgoing_interfaces=ip,enable_upnp=False,enable_natpmp=False,enable_lsd=False,enable_dht=mode,
                         dht_bootstrap_nodes='dht.libtorrent.org:25401' if mode else '',enable_incoming_utp=mode,enable_outgoing_utp=mode,
                         enable_incoming_tcp=True,enable_outgoing_tcp=True,allow_multiple_connections_per_ip=False,connections_limit=70,
                         user_agent='Mango/37.1',anonymous_mode=True,max_metadata_size=MAX_META,listen_system_port_fallback=mode or port==0,max_retry_port_bind=0,
                         apply_ip_filter_to_trackers=True,apply_filter_to_dht=True,ssrf_mitigation=True,validate_https_trackers=True)
                s=lt.session(cfg);s.set_ip_filter(scope(ip,mode))
                self.sessions[mode]=s
            for _ in range(40):
                if all(s.listen_port() for s in self.sessions.values()):break
                time.sleep(.025)
            check(all(s.listen_port() for s in self.sessions.values()) and (not port or self.sessions[False].listen_port()==port),'Адрес или порт недоступен. Укажите IPv4 этого ПК и свободный порт.')
            self.limits()
            if not self.thread or not self.thread.is_alive():
                self.thread=threading.Thread(target=self.loop,name='MangoTorrent',daemon=True);self.thread.start()
        except Exception:
            self.off();raise
    def limits(self):
        for s in self.sessions.values():
            down=self.prefs['down']*1024;up=self.prefs['up']*1024
            s.apply_settings(dict(download_rate_limit=down,upload_rate_limit=up))
            for cls in (s.local_peer_class_id,s.global_peer_class_id):
                p=s.get_peer_class(cls);p.update(download_limit=down,upload_limit=up)
                s.set_peer_class(cls,p)
    def off(self):
        for s in self.sessions.values():s.pause()
        self.sessions.clear();self.handles.clear();self.active.clear();self.last.clear();self.ip=''
    def close(self):
        with self.lock:
            self.closed=True;self.off();self.agent_key='';self.agent_ticket='';self.wake.set()
            for key,(_,_,f) in list(self.pending.items()):
                if key not in self.hashing:
                    try:guarded(self.root,f.name).unlink(missing_ok=True)
                    except (ValueError,OSError):pass
            self.pending.clear()
    def row(self,k):
        r=next((x for x in self.rows if x['id']==k),None)
        check(r,'Раздача отсутствует');return r
    def register(self,d,remote=False,source=None):
        check(len(self.rows)<100,'В очереди уже 100 раздач')
        mode=d.get('public') is True
        check(not mode or not remote and True in self.sessions,'Для публичной загрузки включите DHT на ПК')
        ti=None;peer=''
        if d.get('magnet'):
            k,peer=magnet(d['magnet'],mode)
        else:
            raw=source[0] if source else base64.b64decode(d['body'],validate=True)
            k,meta,ti=decode(raw)
            check(not mode or not ti.priv(),'Частная раздача. Выберите домашний режим')
        peer=address(d.get('peer') or peer,mode)
        if peer and not mode and (remote or self.ip and self.ip!='127.0.0.1'):check(not peer.startswith('127.'),'Проверьте адрес пира')
        check(not any(x['id']==k for x in self.rows),'Раздача уже в очереди')
        dest=path_ok(self.folder(k))
        if source:
            check(not dest.exists(),'У этой копии уже есть папка. Добавьте её через .torrent')
            dest.mkdir();source[1].replace(dest/ti.name())
        if ti:
            atomic(guarded(self.root,k+'.torrent'),meta);self.meta[k]=ti
        r=dict(id=k,name=ti.name() if ti else 'Magnet '+k[:10],peer=peer,public=mode,paused=remote or bool(d.get('paused')),
               review=remote,at=now(),seed=bool(source),sequence=False,selected=None)
        self.rows.append(r);self.save();self.wake.set();return dict(id=k)
    def add(self,r):
        lt=library();k=r['id'];ti=self.meta.get(k);dest=path_ok(self.folder(k));dest.mkdir(exist_ok=True)
        a=lt.add_torrent_params()
        if ti:
            check(not r['public'] or not ti.priv(),'Частная раздача')
            sizes=sum(f['size'] for f in self.files(r) if f['selected'])
            used=sum(f.stat().st_size for f in dest.rglob('*') if f.is_file())
            if not r['seed']:check(shutil.disk_usage(dest).free>=max(0,sizes-used)+8*MiB,'Недостаточно места на диске')
            a.ti=ti
        else:a=lt.parse_magnet_uri('magnet:?xt=urn:btih:'+k)
        fl=lt.torrent_flags
        a.flags=(a.flags|fl.paused|fl.apply_ip_filter|fl.override_trackers|fl.override_web_seeds|fl.disable_lsd|fl.disable_pex)&~fl.auto_managed
        if not r['public']:a.flags|=fl.disable_dht
        if r['sequence']:a.flags|=fl.sequential_download
        if r['seed']:a.flags|=fl.upload_mode
        if not ti:a.flags|=fl.default_dont_download|fl.upload_mode
        if ti and r['selected'] is not None:a.file_priorities=[4 if i in r['selected'] else 0 for i in range(ti.num_files())]
        a.save_path=str(dest);a.trackers=[];a.url_seeds=[];a.http_seeds=[];a.dht_nodes=[]
        h=self.sessions[r['public']].add_torrent(a);h.replace_trackers([])
        self.handles[k]=h;return h
    def remove_handle(self,r):
        k=r['id'];h=self.handles.pop(k,None);self.active.discard(k);self.last.pop(k,None)
        if h and r['public'] in self.sessions:self.sessions[r['public']].remove_torrent(h)
    def receive_meta(self,r,h):
        lt=library();ti=h.torrent_file()
        if ti is None:return
        k=r['id']
        # A Magnet begins in metadata-only mode. Validate, recreate, then allow writes.
        info=ti.info_section()
        raw=b'd4:info'+info+b'e'
        key,meta,copy=decode(raw)
        check(key==k and (not r['public'] or not copy.priv()),'Запрещённая или неверная раздача')
        atomic(guarded(self.root,k+'.torrent'),meta)
        self.meta[k]=copy;r['name']=copy.name()
        self.remove_handle(r);self.save()
    def allowed(self):
        a,b=self.prefs['begin'],self.prefs['end'];h=time.localtime().tm_hour
        return a==b or (a<=h<b if a<b else h>=a or h<b)
    def pulse(self):
        if not self.sessions:return
        if not self.enabled():self.off();return
        for s in self.sessions.values():s.pop_alerts()
        left=self.prefs['slots'];window=self.allowed()
        for r in self.rows:
            k=r['id'];h=self.handles.get(k)
            try:
                if h and h.status().errc.value():raise ValueError('Ошибка диска или метаданных. Проверьте файлы и место.')
                if h and k not in self.meta and h.status().has_metadata:
                    self.receive_meta(r,h);continue
                seed=h is not None and h.status().is_finished and k in self.meta
                run=window and not r['paused'] and not r['review'] and not k in self.error and r['public'] in self.sessions and (seed or left>0 or r['seed'])
                if not run:
                    if k in self.active:h.pause();self.active.discard(k)
                    continue
                if not seed and not r['seed']:left-=1
                if h is None:h=self.add(r)
                if k not in self.active:h.resume();self.active.add(k)
                if r['peer'] and time.monotonic()-self.last.get(k,-100)>4 and not h.status().num_peers:
                    ip,port=address(r['peer'],r['public']).split(':')
                    if not r['public']:check(ip.startswith('127.')==(self.ip=='127.0.0.1'),'Укажите адрес пира в домашней сети')
                    h.connect_peer((ip,int(port)));self.last[k]=time.monotonic()
            except Exception as err:
                self.error[k]=str(err)[:160] if type(err)==ValueError else 'Ошибка движка. Проверьте раздачу и повторите.'
                self.remove_handle(r)
    def loop(self):
        while not self.closed:
            with self.lock:
                if self.closed:break
                self.pulse()
            self.wake.wait(.45);self.wake.clear()
    def files(self,r):
        k=r['id'];ti=self.meta.get(k)
        if not ti:return []
        fs=ti.layout();h=self.handles.get(k)
        progress=h.file_progress(library().file_progress_flags_t.piece_granularity) if h else []
        if not h and r['seed'] and ti.num_files()==1:
            original=guarded(self.folder(k),fs.file_path(0))
            if original.is_file() and original.stat().st_size==fs.file_size(0):progress=[fs.file_size(0)]
        result=[]
        for i in range(ti.num_files()):
            if int(fs.file_flags(i))&int(library().file_storage.flag_pad_file):continue
            name=fs.file_path(i).replace('\\','/')
            result.append(dict(i=i,name=name,size=fs.file_size(i),done=progress[i] if len(progress)>i else 0,selected=r['selected'] is None or i in r['selected']))
        return result
    def summary(self,r):
        k=r['id'];h=self.handles.get(k);s=h.status() if h else None
        ti=self.meta.get(k)
        done=s.total_wanted_done if s else sum(f['done'] for f in self.files(r)) if r['seed'] and ti else 0
        size=s.total_wanted if s and s.has_metadata and s.total_wanted else ti.total_size() if ti else 0
        status=('Ошибка' if k in self.error else 'Подтвердите на ПК' if r['review'] else 'Пауза' if r['paused'] else 'Сеть выключена' if r['public'] not in self.sessions else 'По расписанию' if not self.allowed() else 'В очереди' if k not in self.active else
                'Метаданные' if not ti else 'Проверка' if str(s.state).startswith('checking') else 'Раздача' if s.is_finished else 'Загрузка' if s.num_peers else 'Ждём пира')
        return dict(id=k,name=r['name'],public=r['public'],status=status,paused=r['paused'],review=r['review'],ready=bool(ti),sequence=r['sequence'],seed=r['seed'],
                    error=self.error.get(k,''),size=size,done=done,peers=s.num_peers if s else 0,down=s.download_payload_rate if s else 0,
                    up=s.upload_payload_rate if s else 0,sent=s.total_payload_upload if s else 0)
    def state(self,remote=False):
        with self.lock:return self._state(remote)
    def _state(self,remote):
        rows=[self.summary(r) for r in self.rows]
        return dict(rows=rows,online=bool(self.sessions),public=True in self.sessions,ip='' if remote else self.ip,
                    port=self.sessions[False].listen_port() if False in self.sessions else 0,prefs=self.prefs,
                    root='' if remote else str(self.root),free=shutil.disk_usage(self.root).free)
    def upload(self,d):
        op=d['op']
        if op=='begin':
            check(len(self.pending)<4,'Завершите предыдущую операцию')
            n=number(d,'size',1,LIMIT)
            check(shutil.disk_usage(self.root).free>n+8*MiB,'Недостаточно места для копии')
            name=segment(d['name']);t=uid();f=guarded(self.root,t+'.part');f.touch(exist_ok=False)
            self.pending[t]=(name,n,f);return dict(upload=t)
        t=d['upload'];check(t in self.pending and t not in self.hashing,'Передача завершена')
        name,n,f=self.pending[t];guarded(self.root,f.name)
        if op=='abort':
            f.unlink(missing_ok=True);del self.pending[t];return {}
        if op=='chunk':
            raw=base64.b64decode(d['body'],validate=True)
            check(0<len(raw)<=MiB and d['offset']==f.stat().st_size and d['offset']+len(raw)<=n,'Порядок блоков нарушен')
            with f.open('ab') as out:out.write(raw)
            return dict(offset=d['offset']+len(raw))
        check(op=='finish' and f.stat().st_size==n,'Переданы не все блоки')
        self.hashing.add(t)
        self.lock.release()
        try:meta=create_meta(f,name)
        finally:
            self.lock.acquire()
            self.hashing.discard(t)
            if self.closed:guarded(self.root,f.name).unlink(missing_ok=True)
        check(not self.closed and t in self.pending,'Сеанс закрыт')
        ret=self.register({},source=(meta,f));del self.pending[t];return ret
    def command(self,d,remote=False,can_file=False):
        with self.lock:
            check(not self.closed,'Сеанс закрыт')
            op=d['op']
            if remote:check(op in ('state','pause','resume','files','read','submit'),'Это действие выполняется на ПК')
            if op=='state':return self.state(remote)
            if op=='submit':
                v=self.register(d,remote);self.wake.set();return v
            if op in ('begin','chunk','abort','finish'):return self.upload(d)
            if op=='enable':
                check(d.get('confirm') is True);ip=private(d['ip']);check(not ip.startswith('127.'))
                self.start(ip,d.get('public') is True,number(d,'port',0,65535));return {}
            if op=='disable':self.off();return {}
            if op=='settings':
                self.prefs=dict(up=number(d,'up',0,1000000),down=number(d,'down',0,1000000),slots=number(d,'slots',1,12),begin=number(d,'begin',0,23),end=number(d,'end',0,23))
                self.limits();self.save();self.wake.set();return {}
            k=d['id'];r=self.row(k);h=self.handles.get(k)
            if op=='files':return dict(files=self.files(r))
            if op=='read':
                check(not remote or can_file,'На ПК разрешите канал «Файлы»')
                f=next((f for f in self.files(r) if f['i']==d['index']),None)
                check(not r['review'] and f and f['selected'] and f['size']>0 and f['done']==f['size'] and (r['seed'] or h and not str(h.status().state).startswith('checking')),'Дождитесь проверки и завершения файла')
                pos=number(d,'offset',0,f['size']-1)
                p=guarded(self.folder(k),f['name'])
                check(p.stat().st_size==f['size'],'Файл изменился')
                with p.open('rb') as src:
                    if r['seed']:
                        ti=self.meta[k];block=ti.piece_length();end=min(pos+CHUNK,f['size'])
                        check(ti.num_files()==1)
                        start=pos//block;src.seek(start*block);out=bytearray()
                        for i in range(start,(end-1)//block+1):
                            part=src.read(ti.piece_size(i))
                            check(hashlib.sha1(part).digest()==ti.hash_for_piece(i),'Копия файла изменилась. Повторите проверку.')
                            out.extend(part[max(0,pos-i*block):end-i*block])
                        buf=bytes(out)
                    else:src.seek(pos);buf=src.read(CHUNK)
                check(len(buf)==min(CHUNK,f['size']-pos),'Не удалось прочитать блок файла')
                return dict(name=p.name,size=f['size'],offset=pos,body=base64.b64encode(buf).decode(),hash=sha(buf))
            if op=='share':
                check(k in self.meta,'Сначала получите метаданные')
                raw=guarded(self.root,k+'.torrent').read_bytes()
                link='magnet:?xt=urn:btih:'+k+'&dn='+quote(r['name'])
                if self.sessions and not r['public']:link+='&x.pe='+self.ip+':'+str(self.sessions[False].listen_port())
                return dict(magnet=link,body=base64.b64encode(raw).decode(),path=str(self.folder(k)),peer=r['peer'])
            if op=='pause':r['paused']=True
            elif op=='resume':
                check(not r['review'] or not remote and d.get('approve') is True,'Нужно подтверждение на ПК')
                r['review']=False;r['paused']=False;self.error.pop(k,None)
            elif op=='forget':
                check(d.get('confirm') is True);self.remove_handle(r);self.rows.remove(r)
                self.meta.pop(k,None);self.error.pop(k,None)
                # A removed job never deletes user payloads.
            elif op=='first':self.rows.remove(r);self.rows.insert(0,r)
            elif op=='peer':
                r['peer']=address(d['peer'],r['public']);self.last.pop(k,None)
            elif op=='select':
                check(not r['seed'] and k in self.meta)
                indexes=d['selected'];available={f['i'] for f in self.files(r)}
                check(type(indexes)==list and indexes and all(type(i)==int and i in available for i in indexes),'Выберите хотя бы один файл')
                r['selected']=sorted(set(indexes));self.remove_handle(r)
            elif op=='recheck':
                self.error.pop(k,None)
                if h:h.force_recheck()
            elif op=='sequence':
                r['sequence']=not r['sequence']
                if h:
                    bit=library().torrent_flags.sequential_download
                    h.set_flags(bit) if r['sequence'] else h.unset_flags(bit)
            else:raise ValueError('Команда недоступна')
            self.save();self.wake.set();return {}

def stop(app):
    e=getattr(app,'torrent37',None)
    if e:e.close();app.torrent37=None

def instance(app):
    user=tasks367.profile(app)
    e=getattr(app,'torrent37',None)
    if e is None or e.user!=user or e.epoch!=app.sync.task_epoch or e.closed:
        stop(app)
        e=Engine(filespace(app.p)/('torrent-'+sha(user.encode())[:24]),app.sync.enabled)
        e.user=user;e.epoch=app.sync.task_epoch;e.serial=uid()
        app.torrent37=e
    return e
def desktop(app,d):
    with app.sync.guard:
        e=instance(app)
        if d['op']=='init':
            import speed37,platform36
            locked=app.offline or platform36.locked()
            return dict(session=e.serial,addresses=[] if locked else speed37.addresses(),locked=locked,
                        allowed=app.sync.enabled(),profile=e.user[:10],**e.state())
        check(e.serial==d.get('session'),'Профиль изменился. Обновите вкладку.')
        if d['op']=='grant':
            e.agent_ticket=secrets.token_urlsafe(32);e.until=time.monotonic()+120
            return dict(code=e.agent_ticket)
        if d['op']=='revoke':
            e.agent_ticket=e.agent_key='';return {}
    return e.command(d)
def gate(app,d):
    with app.sync.guard:
        e=instance(app);key=d.get('token')
        check(isinstance(key,str) and re.fullmatch('[a-zA-Z0-9_-]{43}',key))
        if d['op']=='pair':
            check(time.monotonic()<e.until and hmac.compare_digest(key,e.agent_ticket),'Код устарел')
            e.agent_ticket='';e.agent_key=secrets.token_urlsafe(32);e.agent_until=time.monotonic()+3600
            return dict(token=e.agent_key,**e.state())
        check(time.monotonic()<e.agent_until and hmac.compare_digest(key,e.agent_key),'Разрешите Web Agent в Mango 37 заново')
        check(not d.get('approve'),'Подтверждение доступно только владельцу в Mango 37')
        check(d['op'] in ('state','pause','resume','submit','share','read','files','settings','peer','sequence','select','first','recheck','begin','chunk','finish','abort','disable'),'Для этого действия откройте Mango 37')
    return e.command(d)
def mobile(app,a,d):
    check(type(d.get('generation'))==int and d.get('cap')=='torrent' and a['rights']['torrent'] and d.get('generation')==a['generation']['torrent'],'Нет разрешения на торренты')
    action=d['task'];check(type(action)==dict)
    file_ok=a['rights']['file'] and type(d.get('fileGeneration'))==int and d.get('fileGeneration')==a['generation']['file']
    return instance(app).command(action,True,file_ok)
