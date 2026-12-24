"""Private, per-subject row journal. Application data only, never authentication data."""
from pathlib import Path
import sqlite3,json,os,re,contextlib,time,threading
from project import check,sha,dump,uid,now
from library36 import SPACES
LIMIT=2*1024*1024
SCHEMA="""
CREATE TABLE IF NOT EXISTS metadata(k TEXT PRIMARY KEY,v TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS journal(
 rev INTEGER PRIMARY KEY AUTOINCREMENT, app TEXT NOT NULL, k TEXT NOT NULL,
 body TEXT, changed TEXT NOT NULL, actor TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS trail ON journal(app,k,rev);
CREATE TABLE IF NOT EXISTS heads(app TEXT,k TEXT,rev INTEGER UNIQUE, PRIMARY KEY(app,k));
CREATE TABLE IF NOT EXISTS forks(id TEXT PRIMARY KEY,app TEXT,k TEXT,base INTEGER,
 body TEXT,actor TEXT,changed TEXT);
CREATE TABLE IF NOT EXISTS receipts(actor TEXT,nonce TEXT,request TEXT,response TEXT,
 PRIMARY KEY(actor,nonce));
CREATE TABLE IF NOT EXISTS links(binding TEXT,app TEXT,k TEXT,baseline TEXT,rev INTEGER,
 PRIMARY KEY(binding,app,k));
"""
def canon(value):
    if value is None:return None
    check(type(value)==dict,'Запись должна быть объектом JSON')
    raw=json.dumps(value,sort_keys=True,allow_nan=False,ensure_ascii=False,separators=(',',':'))
    check(len(raw.encode())<=LIMIT,'Запись превышает 2 МиБ')
    return raw
def item(raw):
    return None if raw is None else json.loads(raw)
def digest(raw):
    return '-' if raw is None else sha(raw.encode())
def keycheck(scope,key):
    check(scope in SPACES and isinstance(key,str) and 0<len(key)<=240 and key.strip()==key and not re.search(r'[\x00-\x1f]',key) and key not in ('__proto__','constructor','prototype'),'Недопустимый раздел или ключ')
def latest(c,a,k):
    row=c.execute('SELECT h.rev,j.body FROM heads h JOIN journal j ON j.rev=h.rev WHERE h.app=? AND h.k=?',(a,k)).fetchone()
    return row or (0,None)
def append(c,a,k,body,who):
    rev=c.execute('INSERT INTO journal(app,k,body,actor,changed) VALUES(?,?,?,?,?)',(a,k,body,who,now())).lastrowid
    c.execute('INSERT INTO heads VALUES(?,?,?) ON CONFLICT(app,k) DO UPDATE SET rev=excluded.rev',(a,k,rev))
    return rev
def fork(c,a,k,base,body,actor):
    ident=sha(dump([a,k,base,digest(body),actor]))
    c.execute('INSERT OR IGNORE INTO forks VALUES(?,?,?,?,?,?,?)',(ident,a,k,base,body,actor,now()))
    return ident
class Vault:
    def __init__(self,home,ident):
        check(re.fullmatch('[0-9a-f]{32,64}',ident))
        folder=Path(home)/'databases'/ident
        check(folder.resolve()==folder,'Нужен отдельный каталог данных')
        folder.mkdir(mode=0o700,parents=True,exist_ok=True)
        self.ident=ident;self.folder=folder;self.path=folder/'mango.sqlite'
        self.reports={};self.lock=threading.Lock()
        with self.open() as con:
            con.executescript(SCHEMA)
            con.execute("INSERT OR IGNORE INTO metadata VALUES('subject',?)",(ident,))
            con.execute("INSERT OR IGNORE INTO metadata VALUES('generation',?)",(uid(),))
            check(con.execute("SELECT v FROM metadata WHERE k='subject'").fetchone()==(ident,))
            self.gen=con.execute("SELECT v FROM metadata WHERE k='generation'").fetchone()[0]
    @contextlib.contextmanager
    def open(self):
        check(self.path.resolve()==self.path)
        with contextlib.closing(sqlite3.connect(self.path,timeout=7)) as c:
            c.execute('PRAGMA trusted_schema=OFF')
            with c:yield c
    def command(self,d,scopes=SPACES,actor='owner',edit=True):
        op=d['op'];owner=actor=='owner'
        check(scopes,'Доступ к записям не выдан')
        with self.open() as c:
            if op=='dbinfo':
                check(owner)
                totals={a:n for a,n in c.execute('SELECT h.app,count(*) FROM heads h JOIN journal j ON j.rev=h.rev WHERE j.body IS NOT NULL GROUP BY h.app')}
                clashes=[dict(id=i,app=a,key=k,base=v,at=t) for i,a,k,v,t in c.execute('SELECT id,app,k,base,changed FROM forks ORDER BY changed DESC LIMIT 150')]
                return dict(counts=totals,apps=SPACES,conflicts=clashes,generation=self.gen,folder=str(self.folder),reports=self.reports)
            if op=='dbdelta':
                cursor=d.get('after',0);check(type(cursor)==int and cursor>=0)
                check(not d.get('generation') or d['generation']==self.gen,'Изменился журнал. Сохраните очередь и подключите устройство заново.')
                current=c.execute('SELECT coalesce(max(rev),0) FROM journal').fetchone()[0]
                check(cursor<=current,'Журнал был восстановлен из копии')
                entries=[];size=0;more=False
                sql='SELECT h.rev,h.app,h.k,j.body,j.changed FROM heads h JOIN journal j ON h.rev=j.rev WHERE h.rev>? AND h.rev<=? AND h.app IN ('+','.join('?' for _ in scopes)+') ORDER BY h.rev LIMIT 101'
                for rev,a,k,b,t in c.execute(sql,(cursor,current,*scopes)):
                    n=len((b or '').encode())
                    if len(entries)>=100 or size+n>4*1024**2:more=True;break
                    entries.append(dict(app=a,key=k,rev=rev,value=item(b),at=t));size+=n
                return dict(rows=entries,more=more,after=entries[-1]['rev'] if more else current,generation=self.gen)
            a=d.get('app');k=d.get('key')
            check(a in scopes,'Нет разрешения на эту базу')
            if op=='dblist':
                check(owner)
                return dict(rows=[dict(key=name,rev=r,deleted=not live) for name,r,live in c.execute('SELECT h.k,h.rev,j.body IS NOT NULL FROM heads h JOIN journal j ON h.rev=j.rev WHERE h.app=? ORDER BY h.rev DESC LIMIT 501',(a,))])
            keycheck(a,k)
            if op=='dbread':
                check(owner)
                rev,body=latest(c,a,k)
                if 'version' in d:
                    v=c.execute('SELECT body FROM journal WHERE rev=? AND app=? AND k=?',(d['version'],a,k)).fetchone()
                    check(v);body=v[0]
                if 'conflict' in d:
                    v=c.execute('SELECT body FROM forks WHERE id=? AND app=? AND k=?',(d['conflict'],a,k)).fetchone()
                    check(v);body=v[0]
                trail=[dict(rev=r,at=t) for r,t in c.execute('SELECT rev,changed FROM journal WHERE app=? AND k=? ORDER BY rev DESC LIMIT 30',(a,k))]
                return dict(value=item(body),rev=rev,history=trail)
            check(op=='dbput' and edit,'Только чтение')
            base=d.get('base');check(type(base)==int and base>=0)
            nonce=d.get('nonce');check(type(nonce)==str and re.fullmatch('[a-f0-9]{24,64}',nonce))
            if not owner:check(d.get('generation')==self.gen,'Обновите состояние базы')
            req=sha(dump(d));raw=canon(d['value'])
            c.execute('BEGIN IMMEDIATE')
            old=c.execute('SELECT request,response FROM receipts WHERE actor=? AND nonce=?',(actor,nonce)).fetchone()
            if old:
                check(old[0]==req,'Запрос уже использован');return json.loads(old[1])
            rev,body=latest(c,a,k)
            check(base==0 or c.execute('SELECT 1 FROM journal WHERE app=? AND k=? AND rev=?',(a,k,base)).fetchone(),'Неизвестная версия записи')
            result=dict(rev=rev)
            if d.get('resolve'):
                check(owner and base==rev,'Сначала обновите запись')
                check(c.execute('DELETE FROM forks WHERE id=? AND app=? AND k=?',(d['resolve'],a,k)).rowcount==1)
            if body!=raw or d.get('resolve'):
                if base!=rev:result['conflict']=fork(c,a,k,base,raw,actor)
                else:result['rev']=append(c,a,k,raw,actor)
            c.execute('INSERT INTO receipts VALUES(?,?,?,?)',(actor,nonce,req,dump(result).decode()))
            return result
    def reconcile(self,adapter):
        # Compare one consistent native snapshot against the last committed pair.
        # Native commit first. Identical heads make a retry safe after a lost ACK.
        a=adapter.app;binding=adapter.binding
        check(a in SPACES)
        with self.open() as c:
            c.execute('BEGIN IMMEDIATE')
            with adapter.transaction() as db:
                local={k:canon(v) for k,v in adapter.read(db).items()}
                check(len(local)<=50000,'Слишком много записей для одного источника')
                state={k:(h,r) for k,h,r in c.execute('SELECT k,baseline,rev FROM links WHERE binding=? AND app=?',(binding,a))}
                remote={k:(r,b) for k,r,b in c.execute('SELECT h.k,h.rev,j.body FROM heads h JOIN journal j ON j.rev=h.rev WHERE h.app=?',(a,)) if adapter.accept(k)}
                changes=clashes=0
                for k in sorted(set(local)|set(state)|set(remote)):
                    keycheck(a,k);check(adapter.accept(k))
                    old,base=state.get(k,('-',0))
                    src=local.get(k);rev,value=remote.get(k,(0,None))
                    if src!=value:
                        if digest(src)!=old:
                            if rev!=base or c.execute("SELECT 1 FROM forks WHERE app=? AND k=? AND actor=?",(a,k,binding)).fetchone():
                                fork(c,a,k,base,src,binding);clashes+=1
                                # Do not overwrite the native edit before resolution.
                                c.execute('INSERT OR REPLACE INTO links VALUES(?,?,?,?,?)',(binding,a,k,digest(src),rev))
                                continue
                            rev=append(c,a,k,src,binding);value=src
                        else:
                            if c.execute('SELECT 1 FROM forks WHERE app=? AND k=? AND actor=?',(a,k,binding)).fetchone():clashes+=1;continue
                            adapter.write(db,k,item(value))
                        changes+=1
                    if (digest(value),rev)!=(old,base):
                        c.execute('INSERT OR REPLACE INTO links VALUES(?,?,?,?,?)',(binding,a,k,digest(value),rev))
                return dict(changed=changes,conflicts=clashes,rows=len(local),at=now())
    def refresh(self,profile):
        if not self.lock.acquire(False):return self.reports
        try:
            from native36 import bindings
            reports={}
            for adapter in bindings(self,profile):
                try:reports[adapter.binding]=self.reconcile(adapter)
                except Exception as ex:
                    reports[adapter.binding]={'error':str(ex)[:140] if type(ex)==ValueError else 'Проверьте конфигурацию, схему и доступ к локальной БД'}
            self.reports=reports
            return reports
        finally:self.lock.release()


    def bridge(self,conn,send):
        """Reconcile this authenticated account with another owner station; never trust a QR alone."""
        check(conn['identity']==self.ident and conn['role']=='edit','Войдите в тот же Mango ID на двух ПК')
        binding='peer/'+conn['device']
        with self.open() as c:
            c.execute('CREATE TABLE IF NOT EXISTS remote_heads(binding TEXT,app TEXT,k TEXT,rev INTEGER,local_rev INTEGER,PRIMARY KEY(binding,app,k))')
            def load(key):
                r=c.execute('SELECT v FROM metadata WHERE k=?',(binding+key,)).fetchone()
                return r[0] if r else ''
            cursor=int(load('cursor') or 0);gen=load('generation')
            r=send(dict(op='dbdelta',after=cursor,generation=gen))
            check(not gen or gen==r['generation'])
            c.execute('BEGIN IMMEDIATE')
            for row in r['rows']:
                a=row['app'];k=row['key'];keycheck(a,k);check(a in conn['dbs'])
                v=canon(row['value']);old=latest(c,a,k)
                last=c.execute('SELECT local_rev FROM remote_heads WHERE binding=? AND app=? AND k=?',(binding,a,k)).fetchone()
                rev=old[0]
                if old[1]!=v:
                    if rev!=(last[0] if last else 0) or c.execute('SELECT 1 FROM forks WHERE app=? AND k=?',(a,k)).fetchone():fork(c,a,k,rev,v,binding)
                    else:rev=append(c,a,k,v,binding)
                c.execute('INSERT OR REPLACE INTO remote_heads VALUES(?,?,?,?,?)',(binding,a,k,row['rev'],rev))
            for key,value in [('generation',r['generation']),('cursor',r['after'])]:
                c.execute('INSERT OR REPLACE INTO metadata VALUES(?,?)',(binding+key,str(value)))
            c.commit()
            if r['more']:return dict(more=True)
            queue=c.execute("""SELECT h.app,h.k,h.rev,j.body,coalesce(r.rev,0)
             FROM heads h JOIN journal j ON j.rev=h.rev LEFT JOIN remote_heads r
             ON h.app=r.app AND h.k=r.k AND r.binding=?
             WHERE h.rev>coalesce(r.local_rev,0) AND h.app IN ("""+','.join('?' for _ in conn['dbs'])+""")
             AND NOT EXISTS (SELECT 1 FROM forks f WHERE f.app=h.app AND f.k=h.k)
             ORDER BY h.rev LIMIT 20""",(binding,*conn['dbs'])).fetchall()
            for a,k,rev,body,base in queue:
                request=dict(op='dbput',app=a,key=k,base=base,value=item(body),generation=r['generation'],
                             nonce=sha(dump([self.gen,binding,a,k,rev,base])))
                response=send(request)
                if response.get('conflict'):break
                c.execute('INSERT OR REPLACE INTO remote_heads VALUES(?,?,?,?,?)',(binding,a,k,response['rev'],rev))
                c.commit()
            return dict(received=len(r['rows']),sent=len(queue),at=now())

