"""Local collection. The feed cursor, FTS index and revision journal commit together."""
from contextlib import closing
from datetime import datetime,timedelta
import json
import os
import shutil
import sqlite3
import threading
import time
import re
from pathlib import Path
from . import feeds24 as feeds,channels24,telegram_link,downloads24,media25

MIB=1024**2
SCHEMA="""
CREATE TABLE IF NOT EXISTS sources24(
 id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT, url TEXT, rule TEXT, field TEXT,
 name TEXT, project TEXT, minutes INTEGER, active INTEGER, due INTEGER DEFAULT 0,
 checked INTEGER DEFAULT 0, success INTEGER DEFAULT 0, failures INTEGER DEFAULT 0,
 cooldown INTEGER DEFAULT 0, error TEXT DEFAULT '', cursor TEXT DEFAULT '',
 peer TEXT DEFAULT '',account TEXT DEFAULT '',note TEXT DEFAULT '',epoch INTEGER DEFAULT 0,
 UNIQUE(kind,url,rule,field,project));
CREATE TABLE IF NOT EXISTS history24(
 id INTEGER PRIMARY KEY AUTOINCREMENT, sid INTEGER, mid TEXT, version INTEGER, at INTEGER,
 digest TEXT, title TEXT, body TEXT, link TEXT, stamp TEXT, media TEXT,
 UNIQUE(sid,mid,version));
CREATE INDEX IF NOT EXISTS bytime24 ON history24(at);
CREATE INDEX IF NOT EXISTS byhash24 ON history24(digest);
CREATE TABLE IF NOT EXISTS prefs24(k TEXT PRIMARY KEY,v TEXT);
"""
def now():
    return int(time.time())


def check_space(root,estimate=0):
    if shutil.disk_usage(root).free < 128*MIB+estimate:
        raise ValueError('Мало места. Для продолжения оставьте 128 МиБ сверх размера операции.')


def pref(db,k,default=''):
    row=db.execute('SELECT v FROM prefs24 WHERE k=?',(k,)).fetchone()
    return row[0] if row else default


def savepref(db,k,v):
    db.execute('INSERT OR REPLACE INTO prefs24 VALUES(?,?)',(k,str(v)))


def published(item):
    # The journal is displayed by descending row ID. Append the newest first-party
    # publication last within each atomic poll, including RFC 822 dates from RSS.
    value=item.get('stamp','')
    try:
        moment=datetime.fromisoformat(value.replace('Z','+00:00'))
    except ValueError:
        try:
            moment=feeds.parsedate_to_datetime(value)
        except (TypeError,ValueError,OverflowError,IndexError):
            return 0
    try:
        return moment.timestamp()
    except (ValueError,OverflowError,OSError):
        return 0


def safe_md(text):
    # Quote untrusted data as code to prevent transclusion, links or raw HTML in Obsidian.
    return '\n'.join('    '+s for s in str(text).splitlines())


def snapshot(lab,folder):
    check_space(lab.root,lab.dbpath.stat().st_size*2+MIB)
    folder.mkdir(exist_ok=False,mode=0o700)
    file=folder/'memory.sqlite'
    with closing(lab.connect()) as src,closing(sqlite3.connect(file)) as dest:
        src.backup(dest)
        # Copies must not resume network access upon opening.
        with dest:
            dest.execute('PRAGMA secure_delete=ON')
            dest.execute('UPDATE sources24 SET active=0')
            dest.execute("DELETE FROM jobs25")
            dest.execute("DELETE FROM prefs24 WHERE k LIKE 'auto25-%'")
            savepref(dest,'backup',0)
        if dest.execute('PRAGMA integrity_check').fetchone()[0]!='ok':
            raise ValueError('Не удалось проверить копию.')
        return dest.execute('SELECT count(*) FROM records').fetchone()[0]


class Hub:
    def __init__(self,lab,background,sync=None):
        self.lab=lab
        self.sync=sync
        self.lock=threading.Lock()
        self.stop=threading.Event()
        self.wake=threading.Event()
        self.worker=None
        self.current=0
        self.problem=''
        with closing(lab.connect()) as db:
            db.executescript(SCHEMA)
        self.media=media25.Queue(lab,sync,background)
        self.downloads=downloads24.Queue(lab.root,background)
        if background:
            self.worker=threading.Thread(target=self.loop,daemon=True,name='MangoSources')
            self.worker.start()

    def close(self):
        self.stop.set()
        self.wake.set()
        self.media.close()
        self.downloads.close()
        if self.worker:
            self.worker.join(1)

    def loop(self):
        last=0
        while not self.stop.is_set():
            try:
                if now()-last>=60:
                    last=now()
                    self.daily()
                if self.step():
                    continue
            except Exception as e:
                self.problem=str(e)[:170] if isinstance(e,ValueError) else 'Проверьте базу и свободное место.'
            self.wake.wait(15)
            self.wake.clear()

    def daily(self):
        self.problem=''
        today=datetime.now()
        day=today.strftime('%Y-%m-%d')
        with closing(self.lab.connect()) as db,db:
            if pref(db,'backup')=='1' and pref(db,'copied')!=day:
                if sum(1 for _ in self.lab.root.glob('AutoBackup-*'))>=7:
                    self.problem='Сохранено 7 автоматических копий. Перенесите старые копии, чтобы освободить место.'
                else:
                    self.backup(auto=True)
                    savepref(db,'copied',day)
            if pref(db,'digest')=='1' and today.hour>=8 and pref(db,'reported')!=day:
                start=int(pref(db,'last_report',now()-86400))
                end=now()
                items=db.execute("""SELECT h.*,s.name FROM history24 h JOIN sources24 s ON s.id=h.sid
                          WHERE at>=? AND at<? ORDER BY h.id DESC""",(start,end)).fetchall()
                lines=['# Mango · '+day,'','Обновлений · '+str(len(items))]
                for r in items:
                    lines+=['',safe_md(r['name']+' · '+r['title']+' · v'+str(r['version'])),
                            safe_md(r['body'][:350]),safe_md(r['link'])]
                for r in db.execute("SELECT name,error FROM sources24 WHERE error<>''"):
                    lines+=['',safe_md('Ошибка · '+r['name']+' · '+r['error'])]
                path=self.lab.vault/('Mango-Daily-'+day+'.md')
                check_space(self.lab.root)
                with path.open('x',encoding='utf8') as f:
                    f.write('\n'.join(lines))
                savepref(db,'last_report',end)
                savepref(db,'reported',day)

    def backup(self,auto=False):
        folder=self.lab.root/(('AutoBackup-' if auto else 'Backup-')+datetime.now().strftime('%Y%m%d-%H%M%S-%f'))
        count=snapshot(self.lab,folder)
        return {'path':str(folder),'count':count}

    def commit(self,db,src,items,meta):
        if sum(len(str(item).encode()) for item in items)>6*MIB:
            raise ValueError('Слишком много материала для одного обновления.')
        check_space(self.lab.root,8*sum(len(i['body'].encode()) for i in items))
        added=edited=0
        sid=src['id']
        seen=set()
        t=now()
        for item in sorted(items,key=published):
            mid=item['mid']
            if mid in seen:
                continue
            seen.add(mid)
            values=tuple(item[k] for k in ['title','body','link','stamp','media'])
            old=db.execute("""SELECT title,body,link,stamp,media,version FROM history24
                WHERE sid=? AND mid=? ORDER BY version DESC LIMIT 1""",(sid,mid)).fetchone()
            if old and tuple(old[:5])==values:
                continue
            version=old['version']+1 if old else 1
            edited+=int(bool(old))
            added+=int(not old)
            digest=feeds.sha((item['body'] if len(item['body'])>80 else item['title']+' '+item['body']).casefold())
            event=db.execute('INSERT INTO history24(sid,mid,version,at,digest,title,body,link,stamp,media) VALUES(?,?,?,?,?,?,?,?,?,?)',
                       (sid,mid,version,t,digest,*values))
            if src['kind']=='telegram' and item['media'] and not old and src['success']:
                self.media.auto(db,sid,event.lastrowid,item['media'])
            db.execute("""INSERT INTO records(source,chat,mid,stamp,author,body,media) VALUES(?,?,?,?,?,?,?)
                ON CONFLICT(source,mid) DO UPDATE SET chat=excluded.chat,stamp=excluded.stamp,
                author=excluded.author,body=excluded.body,media=excluded.media""",
                ('hub24:'+str(sid),src['project']+' · '+src['name'],mid,datetime.fromtimestamp(t).isoformat(timespec='seconds'),
                 item['title'],item['body'],' '.join(filter(None,(item['link'],item['media'])))))
        db.execute("""UPDATE sources24 SET due=?,checked=?,success=?,failures=0,error='',cooldown=0,
                  cursor=?,peer=?,note=? WHERE id=?""",
                  (t+(60 if meta.get('more') else src['minutes']*60),t,t,
                   meta.get('cursor',src['cursor']),meta.get('peer',src['peer']),meta.get('note',''),sid))
        return dict(added=added,edited=edited)

    def step(self):
        with self.lock,closing(self.lab.connect()) as db:
            t=now()
            src=db.execute('''SELECT * FROM sources24 WHERE active=1 AND kind!='local'
                           AND due<=? AND cooldown<=? ORDER BY due,id LIMIT 1''',(t,t)).fetchone()
            if not src:
                return False
            self.current=src['id']
            try:
                check_space(self.lab.root)
                meta={}
                if src['kind']=='telegram':
                    items,meta=channels24.collect(src,self.sync)
                elif src['kind']=='tgpublic':
                    items=channels24.public(src['url'])
                    meta={'note':'Последние публичные публикации, только текст и ссылки.'}
                elif src['kind']=='github':
                    items,meta=feeds.releases(src)
                else:
                    items=feeds.collect(src)
                    if src['kind'] in ('rss','youtube'):
                        gap=src['cursor'] and not any(i['mid']==src['cursor'] for i in items)
                        meta=dict(cursor=items[0]['mid'] if items else src['cursor'],
                                  note='Возможен пропуск. Предыдущая запись исчезла из ленты.' if gap else '')
                with db:
                    db.execute('BEGIN IMMEDIATE')
                    current=db.execute('SELECT epoch FROM sources24 WHERE id=? AND active=1',(src['id'],)).fetchone()
                    if current and src['epoch']==current[0] and not self.stop.is_set():
                        self.commit(db,src,items,meta)
            except Exception as err:
                wait=max(min(3600,60*2**min(6,src['failures'])),getattr(err,'seconds',0))
                label=str(err)[:190] if isinstance(err,ValueError) and not isinstance(err,UnicodeError) else 'Нет ответа или неподдерживаемый формат. Проверьте адрес и сеть.'
                with db:
                    db.execute("""UPDATE sources24 SET checked=?,failures=failures+1,due=?,cooldown=?,error=?
                                  WHERE id=? AND epoch=?""",(now(),now()+wait,now()+getattr(err,'seconds',0),label,src['id'],src['epoch']))
            finally:
                self.current=0
            return True

    def add(self,data):
        kind,url,rule,field,name=feeds.spec(data)
        project=feeds.clean(data.get('project'),60) or 'Общее'
        minutes=int(data.get('minutes',60))
        if minutes not in (15,60,360,1440):
            raise ValueError('Выберите интервал.')
        if data['op']=='hubSamples':
            if kind!='page':
                raise ValueError('Нужен адрес страницы.')
            return dict(samples=feeds.samples(url))
        if data['op']=='hubPreview':
            if kind!='page':
                raise ValueError('Выберите страницу.')
            return {'sample':feeds.extract(feeds.fetch(url),rule,field)}
        account=''
        if kind=='telegram':
            cfg=telegram_link.config(self.sync.home) if self.sync else None
            if not cfg:
                raise ValueError('Сначала выполните Connect-Telegram.cmd. Обмен файлами включать не требуется.')
            account=cfg['link']
        items=feeds.local_items(data) if kind=='local' else None
        with closing(self.lab.connect()) as db,db:
            db.execute('BEGIN IMMEDIATE')
            src=db.execute('SELECT * FROM sources24 WHERE kind=? AND url=? AND rule=? AND field=? AND project=?',
                           (kind,url,rule,field,project)).fetchone()
            if src and kind!='local':
                raise ValueError('Этот источник уже есть в проекте.')
            if not src:
                if db.execute('SELECT count(*) FROM sources24').fetchone()[0]>=120:
                    raise ValueError('Предел в 120 источников достигнут.')
                cur=db.execute('''INSERT INTO sources24(kind,url,rule,field,name,project,minutes,active,account)
                              VALUES(?,?,?,?,?,?,?,?,?)''',(kind,url,rule,field,name,project,minutes,int(kind!='local'),account))
                src=db.execute('SELECT * FROM sources24 WHERE id=?',(cur.lastrowid,)).fetchone()
            result=self.commit(db,src,items,{}) if items is not None else {}
        self.wake.set()
        return dict(id=src['id'],**result)

    def status(self,db):
        since=int(pref(db,'read',0))
        stats=db.execute("""SELECT count(*) AS events,coalesce(sum(version=1),0) AS fresh FROM history24 WHERE id>?""",(since,)).fetchone()
        rows=db.execute("""SELECT s.id,kind,url,rule,field,name,project,minutes,active,due,checked,success,error,note,
                   EXISTS(SELECT 1 FROM prefs24 WHERE k='auto25-'||s.id AND v='1') AS auto25,
                   count(h.id) AS revisions,coalesce(sum(h.version=1),0) AS total,
                   coalesce(sum(h.id>?),0) AS unread,coalesce(sum(length(cast(h.body as blob))),0) AS bytes
                   FROM sources24 s LEFT JOIN history24 h ON s.id=h.sid GROUP BY s.id ORDER BY s.id DESC""",(since,))
        return dict(sources=[dict(r) for r in rows],current=self.current,read=since,problem=self.problem,
                    latest=db.execute('SELECT coalesce(max(id),0) FROM history24').fetchone()[0],
                    fresh=stats['fresh'],edits=stats['events']-stats['fresh'],free=shutil.disk_usage(self.lab.root).free,
                    digest=pref(db,'digest')=='1',backup=pref(db,'backup')=='1',folder=str(self.lab.vault),
                    watches=self.lab.monitor.command({'op':'watchlist'})['items'])

    def events(self,db,data):
        cond=['1']
        args=[]
        if data.get('id'):
            cond.append('h.sid=?')
            args.append(int(data['id']))
        if data.get('project'):
            cond.append('s.project=?')
            args.append(str(data['project']))
        if data.get('mid'):
            cond.append('h.mid=?')
            args.append(str(data['mid']))
        if data.get('unread'):
            cond.append('h.id>?')
            args.append(int(pref(db,'read',0)))
        if data.get('hours'):
            cond.append('h.at>=?')
            args.append(now()-3600*min(24*365,max(1,int(data['hours']))))
        if data.get('before'):
            cond.append('h.id<?')
            args.append(int(data['before']))
        if data.get('q'):
            q=feeds.clean(data['q'],120).casefold()
            db.create_function('fold',1,str.casefold)
            cond.append("instr(fold(h.title||' '||h.body||' '||s.name),?)>0")
            args.append(q)
        rows=db.execute("""SELECT h.*,s.name,s.project,s.kind,
           (SELECT count(DISTINCT sid) FROM history24 WHERE digest=h.digest) AS copies,
           (SELECT substr(body,1,600) FROM history24 WHERE sid=h.sid AND mid=h.mid AND version=h.version-1) AS previous
           FROM history24 h JOIN sources24 s ON s.id=h.sid WHERE """+' AND '.join(cond)+' ORDER BY h.id DESC LIMIT 51',args).fetchall()
        return dict(items=[dict(r) for r in rows[:50]],more=len(rows)>50)

    def markdown(self,db,id):
        r=db.execute('SELECT h.*,s.name,s.project FROM history24 h JOIN sources24 s ON s.id=h.sid WHERE h.id=?',(id,)).fetchone()
        if not r:
            raise ValueError('Запись недоступна.')
        uid=f"Mango-{r['sid']}-{r['mid'][:20]}"
        folder=self.lab.vault
        first=folder/(uid+'.md')
        old=first.exists()
        # Never overwrite a note edited in Obsidian. Each subsequent version gets a separate note.
        path=first if not old else folder/(uid+'-v'+str(r['version'])+'.md')
        md='# '+uid+'\n\n'+safe_md(r['project']+' · '+r['name']+' · v'+str(r['version']))+'\n\n'+safe_md(r['title'])+'\n\n'+safe_md(r['stamp'] or datetime.fromtimestamp(r['at']).isoformat())+'\n\n'+safe_md(r['link'])+'\n\n'+safe_md(r['body'])+'\n'
        if old and not first.is_symlink() and first.read_text(encoding='utf8')==md:
            return dict(path=str(first),conflict=False)
        try:
            with path.open('x',encoding='utf8') as note:
                note.write(md)
        except FileExistsError:
            if path.is_symlink() or path.read_text(encoding='utf8')!=md:
                raise ValueError('Заметка изменена вручную. Существующий файл сохранён.')
        return dict(path=str(path),conflict=old)

    def command(self,data):
        op=data['op']
        if op.startswith('media'):
            return self.media.command(data)
        if op.startswith('dl'):
            return self.downloads.command(data)
        if op not in ('hubState','hubEvents') and data.get('confirm') is not True:
            raise ValueError('Требуется подтверждение.')
        if op in ('hubAdd','hubPreview','hubSamples'):
            return self.add(data)
        if op=='hubBackup':
            return self.backup()
        with closing(self.lab.connect()) as db,db:
            if op=='hubState':
                return self.status(db)
            if op=='hubEvents':
                return self.events(db,data)
            if op=='hubSettings':
                for k in ('digest','backup'):
                    if k in data:
                        savepref(db,k,int(data[k] is True))
            elif op=='hubRead':
                latest=db.execute('SELECT coalesce(max(id),0) FROM history24').fetchone()[0]
                savepref(db,'read',max(int(pref(db,'read',0)),min(latest,int(data['latest']))))
            else:
                sid=int(data['id'])
                if op=='hubMD':
                    return self.markdown(db,sid)
                if op=='hubDrop':
                    db.execute('DELETE FROM records WHERE source=?',('hub24:'+str(sid),))
                    db.execute('DELETE FROM history24 WHERE sid=?',(sid,))
                    db.execute('DELETE FROM prefs24 WHERE k=?',('auto25-'+str(sid),))
                    db.execute('DELETE FROM sources24 WHERE id=?',(sid,))
                elif op=='hubPause':
                    db.execute("""UPDATE sources24 SET epoch=epoch+1,active=?,due=max(?,cooldown)
                            WHERE id=? AND kind!='local'""",(int(data.get('enabled') is True),now(),sid))
                elif op=='hubCheck':
                    db.execute('UPDATE sources24 SET due=max(cooldown,checked+30) WHERE id=? AND active=1',(sid,))
                else:
                    raise ValueError('Неизвестное действие.')
        self.wake.set()
        return dict(ok=True)

