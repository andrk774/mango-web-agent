"""Mango ID for a self-hosted realm or one local owner. No cloud discovery."""
import socket,ssl,ipaddress,http.client,time,os,secrets,hashlib,hmac,base64,json,re
from urllib.parse import urlsplit,urlencode,parse_qs
from pathlib import Path
from project import atomic,dump,sha,check,text,uid

REALM='/realms/mango-ecosystem'
CLIENT='mango-workshop'
def private(ip):
    x=ipaddress.IPv4Address(ip)
    check(x.is_loopback or any(x in ipaddress.ip_network(n) for n in ('10.0.0.0/8','172.16.0.0/12','192.168.0.0/16')),'Нужен IPv4 локальной сети')
    return str(x)

def filespace(p):
    name=sha(str(p.root).encode())[:24]
    root=Path(os.getenv('MANGO36_HOME') or Path.home()/'.mango-workshop')/name
    root=root.absolute()
    check(root.resolve()==root and not root.resolve().is_relative_to(p.root),'Хранилище профиля должно быть вне проекта')
    root.mkdir(parents=True,exist_ok=True,mode=0o700)
    return root

def endpoint(origin):
    u=urlsplit(origin)
    check(u.scheme=='https' and not(u.username or u.password or u.path or u.query or u.fragment) and u.hostname and re.fullmatch('[a-z0-9.-]+',u.hostname),'Нужен адрес локального сервера Mango ID без пути')
    addresses=socket.getaddrinfo(u.hostname,u.port or 443,socket.AF_INET,socket.SOCK_STREAM)
    return u,private(addresses[0][4][0])
def provider(origin,op,params=None,access=None):
    u,ip=endpoint(origin)
    ctx=ssl.create_default_context()
    if os.getenv('MANGO_ID_CA'):ctx.load_verify_locations(os.environ['MANGO_ID_CA'])
    c=http.client.HTTPSConnection(u.hostname,u.port or 443,timeout=6,context=ctx)
    c._create_connection=lambda endpoint,timeout,*a,**kw:socket.create_connection((ip,u.port or 443),timeout)
    try:
        headers={'Accept':'application/json'}
        if access:headers['Authorization']='Bearer '+access
        if params:headers['Content-Type']='application/x-www-form-urlencoded'
        c.request('POST' if params else 'GET',REALM+'/protocol/openid-connect/'+op,urlencode(params) if params else None,headers)
        r=c.getresponse();check(r.status==200,'Локальный Mango ID отклонил вход. Повторите авторизацию.')
        return json.loads(r.read(131072))
    finally:c.close()

class Profile:
    def __init__(self,p):
        self.p=p;self.path=None;self.pending=None;self.active=None;self.redirect=None
        self.next_try=0;self.failures=0;self.check_at=0;self.tokens=None
    def read(self):
        if self.path is None:self.path=filespace(self.p)/'identity.json'
        return json.loads(self.path.read_bytes()) if self.path.exists() else {}
    def write(self,data):
        atomic(self.path,dump(data))
    def shared(self):
        filespace(self.p)
        f=self.path.parent.parent/'local-owner.json'
        return json.loads(f.read_bytes()) if f.exists() else {}
    def info(self):
        owner=self.read()
        local=not owner and self.shared()
        if local:return dict(kind='',name=local['name'],origin='',active=False,id=local['id'][:12],existing=True)
        return dict(kind=owner.get('kind',''),name=owner.get('name',''),origin=owner.get('origin',''),active=bool(self.active),id=owner.get('id','')[:12])
    def local(self,d,paired=None):
        data=self.read()
        check(not data or data['kind']=='local','Используйте свой сервер Mango ID')
        check(time.monotonic()>=self.next_try,'Пауза после неверного пароля')
        password=d.get('password')
        check(type(password)==str and 12<=len(password)<=240,'Пароль от 12 до 240 символов')
        previous=data
        if not data and self.shared():data=dict(self.shared(),devices={})
        if paired:
            check(not data and re.fullmatch('[a-f0-9]{32}',paired),'Создайте привязку на ПК без другого профиля')
            home=self.path.parent.parent
            check(not (home/'databases'/paired).exists() and not (home/'libraries'/('Mango-'+paired[:20])).exists(),'На ПК уже есть сведения этого профиля')
        if not data:
            check(d.get('create') is True,'Сначала создайте профиль')
            data=dict(id=paired or uid(),name=text(d['name'],72),kind='local',salt=secrets.token_hex(16),devices={})
        digest=hashlib.scrypt(password.encode(),salt=bytes.fromhex(data['salt']),n=32768,r=8,p=1,maxmem=64*1024**2).hex()
        if 'digest' not in data:
            data['digest']=digest
            f=self.path.parent.parent/'local-owner.json'
            try:
                with f.open('xb') as out:
                    os.chmod(f,0o600);out.write(dump({k:v for k,v in data.items() if k!='devices'}))
            except FileExistsError:raise ValueError('Профиль уже создан. Откройте вход заново.')
        if not hmac.compare_digest(data['digest'],digest):
            self.failures+=1;self.next_try=time.monotonic()+min(60,2**min(6,self.failures))
            raise ValueError('Проверьте пароль')
        if not previous:self.write(data)
        # Preserve legacy device lists locally. Never merge two identities by display name.
        if previous and not self.shared():
            f=self.path.parent.parent/'local-owner.json'
            try:
                with f.open('xb') as out:
                    os.chmod(f,0o600);out.write(dump({k:previous[k] for k in ['id','name','kind','digest','salt']}))
            except FileExistsError:pass
        self.active=data['id'];self.failures=0
        return self.info()
    def begin(self,d):
        owner=self.read();origin=text(d['origin'],256).rstrip('/')
        check(not owner or (owner['kind']=='oidc' and owner['origin']==origin),'Этот проект привязан к другому профилю')
        endpoint(origin)
        state=secrets.token_urlsafe(32);verifier=secrets.token_urlsafe(48)
        challenge=base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).decode().rstrip('=')
        self.pending=(origin,state,verifier,time.monotonic()+240)
        fields=dict(response_type='code',client_id=CLIENT,scope='openid profile',redirect_uri=self.redirect,code_challenge=challenge,code_challenge_method='S256',state=state)
        return dict(url=origin+REALM+'/protocol/openid-connect/auth?'+urlencode(fields))
    def finish(self,query):
        check(self.pending,'Вход не запрошен')
        origin,state,v,until=self.pending
        params=parse_qs(query,max_num_fields=12)
        check(params.get('state')==[state] and time.monotonic()<until,'Срок входа истёк')
        self.pending=None
        check(len(params.get('code',[]))==1 and params.get('iss',[origin+REALM])==[origin+REALM])
        pair=provider(origin,'token',dict(grant_type='authorization_code',code=params['code'][0],client_id=CLIENT,redirect_uri=self.redirect,code_verifier=v))
        who=provider(origin,'userinfo',access=pair['access_token'])
        ident=sha(dump([origin+REALM,text(who['sub'],240)]))
        owner=self.read();check(not owner or owner['id']==ident,'Другой профиль')
        if not owner:
            owner=dict(id=ident,name=text(who.get('preferred_username') or 'Mango ID',100),kind='oidc',origin=origin,devices={})
            self.write(owner)
        self.claim=(origin+REALM,who['sub'])
        self.active=ident;self.tokens=pair;self.check_at=time.monotonic()+min(30,max(1,int(pair['expires_in'])-10))
    def authorize(self):
        check(self.active,'Сначала войдите в профиль')
        data=self.read();check(self.active==data.get('id'),'Смена профиля')
        if data.get('kind')=='oidc' and time.monotonic()>=self.check_at:
            try:
                pair=provider(data['origin'],'token',dict(grant_type='refresh_token',client_id=CLIENT,refresh_token=self.tokens['refresh_token']))
                who=provider(data['origin'],'userinfo',access=pair['access_token'])
                check(self.active==sha(dump([data['origin']+REALM,who['sub']])))
                self.tokens=pair;self.check_at=time.monotonic()+min(30,max(1,int(pair['expires_in'])-10))
            except Exception:
                self.logout();raise ValueError('Повторите вход в Mango ID')
        return data
    def logout(self):
        self.active=self.tokens=self.pending=self.claim=None

