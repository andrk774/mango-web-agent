"""Fixed application schemas. No SQL, paths or connection credentials accepted from peers."""
import contextlib,sqlite3,os,time,json,re,uuid,base64
from pathlib import Path
from project import check,sha,dump
from library36 import SPACES

class SQLite:
    def __init__(self,path,app,prefix):
        self.path=Path(path);self.app=app;self.prefix=prefix
        self.binding=app+'/'+prefix+'-'+sha(str(path).encode())[:12]
    def accept(self,k):return isinstance(k,str) and k.startswith(self.prefix+'/')
    @contextlib.contextmanager
    def transaction(self):
        p=self.path
        check(p.is_absolute() and p==p.resolve() and p.is_file() and p.stat().st_nlink==1,'База недоступна. Создайте её в приложении.')
        with contextlib.closing(sqlite3.connect(p.as_uri()+'?mode=rw',uri=True,timeout=4)) as c:
            with c:
                c.execute('PRAGMA trusted_schema=OFF')
                c.execute('PRAGMA foreign_keys=ON')
                c.execute('BEGIN IMMEDIATE')
                yield c

class Agent(SQLite):
    def __init__(self,path):super().__init__(path,'Web-Agent','agent')
    def read(self,c):
        out={}
        for kind,ident,body,result in c.execute("SELECT kind,id,body,result FROM items WHERE kind IN ('prompt','file','dataset')"):
            data=dict(body=json.loads(body),result=json.loads(result) if result else None)
            if kind=='file':
                rec=c.execute('SELECT raw FROM files WHERE id=?',(ident,)).fetchone()
                check(rec,'Библиотека Web Agent не согласована')
                data['raw']=base64.b64encode(rec[0]).decode()
            out['agent/'+kind+'/'+ident]=data
        return out
    def write(self,c,k,v):
        _,kind,key=k.split('/')
        check(kind in ('prompt','file','dataset') and re.fullmatch('[a-f0-9]{20}',key))
        old=c.execute('SELECT kind FROM items WHERE id=?',(key,)).fetchone()
        check(not old or old[0]==kind,'Занятый идентификатор')
        if not v:
            check(v is None)
            if kind=='file':c.execute('DELETE FROM files WHERE id=?',(key,))
            c.execute('DELETE FROM items WHERE kind=? AND id=?',(kind,key));return
        body=v['body'];check(body['id']==key)
        if kind=='prompt':
            check(set(body)<=set('id name prompt state area'.split()) and 0<len(body['prompt'])<=5000 and 0<len(body['name'])<=90 and body['state'] in ('pending','waiting','ready','retry','pause'))
        if kind=='file':
            raw=base64.b64decode(v['raw'],validate=True)
            check(len(raw)==body['size'] and sha(raw)==body['sha256'] and not re.search(r'[/\\:\x00-\x1f]',body['name']))
            c.execute('INSERT INTO files VALUES(?,?) ON CONFLICT(id) DO UPDATE SET raw=excluded.raw',(key,raw))
        result=v.get('result')
        c.execute('INSERT INTO items VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET updated=excluded.updated,body=excluded.body,result=excluded.result',
            (kind,key,int(time.time()),dump(body).decode(),dump(result).decode() if result is not None else None))

class Memory(SQLite):
    fields='source chat mid stamp author body media'.split()
    def __init__(self,path):super().__init__(path,'Memory','memory')
    def read(self,c):
        return {'memory/'+sha(dump([row[0],row[2]])):dict(zip(self.fields,row)) for row in c.execute('SELECT source,chat,mid,stamp,author,body,media FROM records WHERE source IS NOT NULL AND mid IS NOT NULL')}
    def write(self,c,k,v):
        if v is None:
            for source,mid in c.execute('SELECT source,mid FROM records'):
                if k=='memory/'+sha(dump([source,mid])):
                    c.execute('DELETE FROM records WHERE source=? AND mid=?',(source,mid));break
            return
        check(set(v)==set(self.fields) and k=='memory/'+sha(dump([v['source'],v['mid']])) and all(x is None or type(x)==str for x in v.values()))
        c.execute('INSERT INTO records(source,chat,mid,stamp,author,body,media) VALUES(?,?,?,?,?,?,?) ON CONFLICT(source,mid) DO UPDATE SET chat=excluded.chat,stamp=excluded.stamp,author=excluded.author,body=excluded.body,media=excluded.media',tuple(v[f] for f in self.fields))

# Each row is scoped by the native user's ID, resolved inside the same transaction.
# Column lists are fixed. Primary keys of shared objects never grant access on their own.
MODELS={
'SocialNet':[
 ('users','id',None,'first_name last_name'),
 ('post_drafts','user_id','scope','data'),
 ('news_preferences','user_id',None,'shared career sources'),
 ('feed_preferences','user_id',None,'topics hidden_topics hidden_words'),
 ('notification_settings','user_id',None,'muted_types email_digest push_enabled quiet_start quiet_end timezone')],
'Messenger':[
 ('users','id',None,'display_name bio'),
 ('conversation_members','user_id','conversation_id','is_favourite')],
'Docs':[('tags','user_id','name','color'),('favorites','user_id','node_id','')],
'CloudBox':[('tags','user_id','name','color'),('favorites','user_id','node_id','')]}
class Pg:
    def __init__(self,app,settings,claim,rule):
        self.app=app;self.settings=settings;self.claim=claim
        self.table,self.uidcol,self.pk,columns=rule
        self.fields=columns.split()
        self.prefix='pg/'+self.table+'/'
        self.binding=app+'/'+self.table+'-'+sha(dump([settings.get(k) for k in ('host','port','dbname')]))[:12]
    def accept(self,k):return k.startswith(self.prefix)
    @contextlib.contextmanager
    def transaction(self):
        check(self.claim,'Требуется активная сессия Mango ID')
        opts=self.settings
        check(set(opts)<={'host','port','dbname','user','sslrootcert'} and opts.get('dbname') and opts.get('user'))
        host=opts.get('host','127.0.0.1')
        check(host in ('127.0.0.1','::1') or (host.startswith('/') and ',' not in host),'Подключите PostgreSQL на этом ПК')
        import psycopg
        table='federated_identity_links' if self.app=='Messenger' else 'identity_links'
        field='user_id' if self.app in ('Docs','CloudBox') else 'local_user_id'
        with psycopg.connect(**dict(opts,host=host),connect_timeout=3) as c:
            c.execute("SET TRANSACTION ISOLATION LEVEL SERIALIZABLE")
            c.execute("SET LOCAL search_path TO pg_catalog,public")
            c.execute("SET LOCAL statement_timeout TO '5s'")
            rows=c.execute(f'SELECT {field} FROM public.{table} WHERE issuer=%s AND subject=%s FOR SHARE',self.claim).fetchall()
            check(len(rows)==1,'Нет однозначной привязки к Mango ID')
            self.user=rows[0][0]
            yield c
    def read(self,c):
        cols=','.join([self.pk or self.uidcol,*self.fields])
        where=' AND deleted_at IS NULL' if self.table=='users' and self.app=='Messenger' else ''
        out={}
        for row in c.execute(f'SELECT {cols} FROM public.{self.table} WHERE {self.uidcol}=%s{where}',(self.user,)):
            k=self.prefix+(str(row[0]) if self.pk else 'self')
            out[k]=dict(zip(self.fields,row[1:]))
        if self.table=='users':check(len(out)==1,'Аккаунт недоступен')
        return out
    def write(self,c,k,v):
        from psycopg.types.json import Jsonb
        t=self.table
        tail=k[len(self.prefix):]
        check(tail and (self.pk or tail=='self'))
        where=self.uidcol+'=%s';ids=[self.user]
        if self.pk:
            where+=' AND '+self.pk+'=%s'
            ids.append(uuid.UUID(tail) if self.pk in ('node_id','conversation_id') else tail)
        if v is None:
            check(t not in ('users','conversation_members'),'Нельзя удалять аккаунт или членство')
            if t=='tags':check(not c.execute('SELECT 1 FROM public.node_tags n JOIN public.tags t ON n.tag_id=t.id WHERE t.user_id=%s AND t.name=%s LIMIT 1',ids).fetchone(),'Метка используется')
            c.execute(f'DELETE FROM public.{t} WHERE {where}',ids);return
        check(set(v)==set(self.fields),'Состав полей изменился')
        args=[Jsonb(v[f]) if f=='data' else v[f] for f in self.fields]
        if t=='favorites':
            check(c.execute('SELECT 1 FROM public.nodes WHERE owner_id=%s AND id=%s AND deleted_at IS NULL',ids).fetchone(),'Объект недоступен')
        if t in ('users','conversation_members'):
            edits=','.join(f+'=%s' for f in self.fields)
            if t=='users':edits+=',updated_at=now()'
            check(c.execute(f'UPDATE public.{t} SET {edits} WHERE {where}',[*args,*ids]).rowcount==1,'Не найден участник')
            return
        names=[self.uidcol]+([self.pk] if self.pk else [])
        cols=','.join(names+self.fields)
        edits=','.join(f+'=excluded.'+f for f in self.fields)
        if t=='post_drafts':edits+=',revision=post_drafts.revision+1,updated_at=now()'
        conflict='DO UPDATE SET '+edits if edits else 'DO NOTHING'
        params=ids+args
        c.execute(f"INSERT INTO public.{t}({cols}) VALUES({','.join(['%s']*len(params))}) ON CONFLICT({','.join(names)}) {conflict}",params)

def bindings(vault,profile):
    home=vault.folder.parent.parent
    cfg=vault.folder/'sources.json'
    opts={}
    if cfg.is_file():
        check(cfg.resolve()==cfg and cfg.stat().st_size<=65536)
        opts=json.loads(cfg.read_bytes())
    agent=home/'libraries'/('Mango-'+vault.ident[:20])/'agent.sqlite'
    if agent.exists() and opts.get('agent',True):yield Agent(agent)
    if opts.get('memory'):yield Memory(opts['memory'])
    tables=opts.get('sqlite',[])
    check(type(tables)==list and len(tables)<=64)
    configured=[ScopedTable(definition,vault.ident) for definition in tables]
    check(len({(a.app,a.prefix) for a in configured})==len(tables),'Укажите один источник каждой таблицы')
    for ad in configured:
        check(ad.path!=vault.path,'Нельзя подключить журнал как источник')
        yield ad
    for name,settings in opts.get('postgres',{}).items():
        check(name in MODELS)
        for rule in MODELS[name]:yield Pg(name,settings,getattr(profile,'claim',None),rule)


class ScopedTable(SQLite):
    """Optional existing tables of user data. Requires a full, composite, owner-specific key."""
    TEXT=re.compile('[A-Za-z][A-Za-z0-9_]{0,48}')
    PRIVATE=re.compile('pass|private|secret|token|auth|credential|salt|session|cookie|keystore|api_?key|login|device|payment|cert|[Ee]ncrypt',re.I)
    def __init__(self,definition,account):
        check(type(definition)==dict and set(definition)=={'app','path','table','columns'},'Проверьте описание SQLite')
        a,t,cols=definition['app'],definition['table'],definition['columns']
        check(a in SPACES and isinstance(cols,list) and 1<=len(cols)<=40)
        check(all(type(x)==str and self.TEXT.fullmatch(x) and not self.PRIVATE.search(x) for x in [t,*cols]),'Недопустимое поле SQLite')
        check(len({s.lower() for s in ['mango_id','id',*cols]})==len(cols)+2)
        super().__init__(definition['path'],a,'sqlite/'+t)
        self.owner=account;self.table=t;self.columns=cols
        self.names=','.join('"'+k+'"' for k in cols)
    def read(self,c):
        row=c.execute("SELECT type,sql FROM sqlite_schema WHERE name=?",(self.table,)).fetchone()
        check(row and row[0]=='table' and 'VIRTUAL' not in row[1].upper(),'Нужна обычная таблица SQLite')
        check(not c.execute("SELECT 1 FROM sqlite_schema WHERE type='trigger' AND tbl_name=?",(self.table,)).fetchone(),'Нужна таблица без триггеров')
        check(not c.execute("SELECT 1 FROM sqlite_schema AS s,pragma_foreign_key_list(s.name) AS f WHERE s.type='table' AND f.[table]=? COLLATE NOCASE AND f.on_delete IN ('SET NULL','CASCADE','SET DEFAULT')",(self.table,)).fetchone(),'Недопустимо каскадное удаление')
        schema=c.execute(f'PRAGMA table_xinfo("{self.table}")').fetchall()
        check({s[1] for s in schema}=={'mango_id','id',*self.columns} and all(s[6]==0 for s in schema),'Перечислите все поля таблицы данных')
        check({s[5]:s[1] for s in schema if s[5]}=={1:'mango_id',2:'id'} and all(s[2].upper()=='TEXT' and s[3] for s in schema if s[5]),'Нужен ключ (mango_id, id) из двух текстовых столбцов NOT NULL')
        rows=c.execute(f'SELECT id,{self.names} FROM "{self.table}" WHERE mango_id=? COLLATE BINARY LIMIT 50001',(self.owner,))
        out={}
        for k,*values in rows:
            check(type(k)==str and k and all(x is None or type(x) in (str,int,float) for x in values),'Только текст и числа SQLite')
            out[self.prefix+'/'+k]=dict(zip(self.columns,values))
        return out
    def write(self,c,k,v):
        key=k[len(self.prefix)+1:]
        check(key)
        params=[self.owner,key]
        # Never let a user-defined collation or NOCASE compound key match a different identity.
        existing=c.execute(f'SELECT mango_id,id FROM "{self.table}" WHERE mango_id=? AND id=?',params).fetchone()
        check(not existing or existing==tuple(params),'Проверьте регистр ключа')
        if v is None:
            c.execute(f'DELETE FROM "{self.table}" WHERE mango_id=? COLLATE BINARY AND id=? COLLATE BINARY',params)
            return
        check(set(v)==set(self.columns) and all(x is None or type(x) in (str,int,float) for x in v.values()),'Поля SQLite не совпадают')
        values=[v[k] for k in self.columns]
        if existing:
            edits=','.join('"'+x+'"=?' for x in self.columns)
            c.execute(f'UPDATE OR ABORT "{self.table}" SET {edits} WHERE mango_id=? COLLATE BINARY AND id=? COLLATE BINARY',values+params)
        else:
            placeholders=','.join('?' for _ in params+values)
            c.execute(f'INSERT OR ABORT INTO "{self.table}" (mango_id,id,{self.names}) VALUES ({placeholders})',params+values)

