"""Use a NEW disposable PostgreSQL cluster on a private Unix socket. No running user DB."""
import tempfile,sys,os,re,subprocess,json,uuid,getpass
from pathlib import Path
q=Path(__file__).resolve().parents[1];sys.path.insert(0,str(q/'app'))
import psycopg
from vault import Vault,sha,dump,uid
from native36 import Pg,MODELS
b=Path(os.environ['PGBIN'])
r=Path(os.environ['R'])
def cmd(name,*args):
    subprocess.run([str(b/name),*args],check=True,stdout=subprocess.DEVNULL)
def table(root,pattern,name):
    sql=next(root.glob(pattern)).read_text()
    m=re.search(r'CREATE TABLE (?:IF NOT EXISTS )?'+name+r'\s*\(.*?\n\);',sql,re.S)
    assert m,name
    return m[0]
def run(d):
    sock=dict(host=str(d),dbname='postgres',user=getpass.getuser())
    claim=('https://id.mango.local/realms/mango-ecosystem','synthetic')
    v=Vault(d,sha(dump(claim)))
    def edit(app,k,data):
        existing=v.command(dict(op='dbread',app=app,key=k))
        return v.command(dict(op='dbput',app=app,key=k,value=data,base=existing['rev'],nonce=uid()))
    for app,folder in [('SocialNet','socialnet'),('Messenger','mango-messenger'),('CloudBox','cloudbox'),('Docs','mango-ecosystem/mango-docs')]:
        db=app.lower()
        with psycopg.connect(**sock,autocommit=True) as c:c.execute('CREATE DATABASE '+db)
        params=dict(sock,dbname=db)
        root=r/folder/'internal/db/migrations'
        with psycopg.connect(**params,autocommit=True) as c:
            if app in ('SocialNet','Messenger'):c.execute('CREATE EXTENSION citext')
            if app=='SocialNet':
                for i,t in [('0001','users'),('0072','identity_links'),('0050','post_drafts'),('0086','news_preferences'),('0049','feed_preferences'),('0004','notification_settings')]:
                    c.execute(table(root,i+'*',t))
                c.execute("INSERT INTO users(email,username,password_hash,first_name) VALUES ('qa1@example.org','tester1','NoAccess','One'),('qa2@example.org','tester2','NoAccess','Other')")
                c.execute("INSERT INTO identity_links(local_user_id,provider_id,issuer,subject) VALUES(1,'mango',%s,%s)",claim)
                c.execute("""INSERT INTO post_drafts(user_id,scope,data) VALUES(1,'page','{"body":"My text"}'),(2,'page','{"body":"hidden"}')""")
                c.execute("INSERT INTO notification_settings(user_id) VALUES(1)")
            elif app=='Messenger':
                root=r/folder/'backend/app/src/main/resources/db/migration'
                c.execute(table(root,'V001*','users'))
                c.execute(table(root,'V020*','federated_identity_links'))
                c.execute('CREATE TABLE conversations(id uuid PRIMARY KEY)')
                c.execute(table(root,'V001*','conversation_members'))
                c.execute('ALTER TABLE conversation_members ADD COLUMN is_favourite boolean NOT NULL DEFAULT false')
                user=uuid.uuid4()
                c.execute("INSERT INTO users(id,email,password_hash,username,display_name) VALUES(%s,'qa@example.org','NoAccess','tester','Before')",(user,))
                c.execute("INSERT INTO federated_identity_links(id,local_user_id,provider_id,issuer,subject) VALUES(%s,%s,'mango',%s,%s)",(uuid.uuid4(),user,*claim))
            else:
                for i,t in [('001','users'),('008','identity_links'),('001','nodes'),('002','tags'),('002','favorites'),('002','node_tags')]:
                    c.execute(table(root,i+'*',t))
                c.execute("INSERT INTO users(username,password_hash) VALUES('tester','NoAccess')")
                c.execute("INSERT INTO identity_links(user_id,provider,issuer,subject) VALUES(1,'mango',%s,%s)",claim)
                c.execute("INSERT INTO tags(user_id,name,color) VALUES(1,'Travel','#000000')")
                file=uuid.uuid4()
                c.execute("INSERT INTO nodes(id,owner_id,name,is_dir) VALUES(%s,1,'test',false)",(file,))
            ads=[Pg(app,params,claim,rule) for rule in MODELS[app]]
            for ad in ads:v.reconcile(ad)
            if app=='SocialNet':
                edit(app,'pg/post_drafts/page',dict(data=dict(body='Updated')))
                edit(app,'pg/news_preferences/self',dict(shared=True,career=False,sources=['test']))
            elif app=='Messenger':edit(app,'pg/users/self',dict(display_name='Updated',bio='QA'))
            else:
                edit(app,'pg/tags/Travel',dict(color='#333333'))
                edit(app,'pg/favorites/'+str(file),{})
            for ad in ads:v.reconcile(ad)
            for ad in ads:assert v.reconcile(ad)['changed']==0
            if app=='SocialNet':
                assert c.execute('SELECT data,revision FROM post_drafts ORDER BY user_id').fetchall()==[({'body':'Updated'},2),({'body':'hidden'},1)]
            elif app=='Messenger':assert c.execute("SELECT display_name FROM users").fetchone()[0]=='Updated'
            else:
                assert c.execute("SELECT color FROM tags").fetchone()[0]=='#333333'
                assert c.execute("SELECT node_id FROM favorites").fetchone()[0]==file
            wrong=Pg(app,params,('https://different.invalid','synthetic'),MODELS[app][0])
            try:v.reconcile(wrong)
            except ValueError:pass
            else:raise AssertionError('wrong issuer')
            print(app,'native tables',len(ads),'OK',flush=True)
    assert 'NoAccess' not in json.dumps(v.command(dict(op='dbdelta')))
with tempfile.TemporaryDirectory(dir=os.getenv('MANGO_PG_TMP')) as td:
    d=Path(td);data=d/'cluster'
    cmd('initdb','-D',str(data),'--locale=C','-E','UTF8','--auth-local=trust','--auth-host=reject')
    cmd('pg_ctl','-D',str(data),'-l',str(d/'test.log'),'-o',"-c listen_addresses='' -k "+str(d)+' -c shared_buffers=16MB','-w','start')
    try:run(d)
    finally:cmd('pg_ctl','-D',str(data),'-w','stop')

