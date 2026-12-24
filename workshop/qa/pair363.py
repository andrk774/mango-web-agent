"""Two independent workshop processes, no identity server or shared directories."""
from pathlib import Path
from urllib.parse import urlsplit
import sqlite3,sys,shutil,http.client,os,socket,json,tempfile,time,secrets,subprocess
q=Path(__file__).resolve().parents[1]
processes=[]
def launch(path):
    path.mkdir()
    shutil.copytree(q/'demo',path/'work')
    p=subprocess.Popen([sys.executable,'-I','-B',q/'app/server.py','--project',path/'work','--no-browser'],env=dict(os.environ,MANGO36_HOME=str(path/'owner')),stdout=subprocess.PIPE)
    processes.append(p)
    u=urlsplit(p.stdout.readline().decode().strip())
    assert u.hostname=='127.0.0.1'
    def call(op,endpoint='sync',fail=False,**data):
        c=http.client.HTTPConnection(u.hostname,u.port,timeout=9)
        try:
            c.request('POST','/api/'+endpoint,json.dumps(dict(op=op,**data)),{'Origin':'http://'+u.netloc,'X-Workshop':u.fragment})
            r=c.getresponse();v=json.loads(r.read());assert (r.status==400 if fail else r.status==200),(op,v.get('error'))
            return v
        finally:c.close()
    call('',endpoint='mode',lan=True)
    return call
def read(pc,app='Office'):
    return pc('dbread',app=app,key='note/one')
def put(pc,txt,app='Office'):
    return pc('dbput',app=app,key='note/one',value=dict(body=txt),base=read(pc,app)['rev'],nonce=secrets.token_hex(16))
def wait(pc,txt):
    for _ in range(75):
        if read(pc)['value']==dict(body=txt):return
        time.sleep(.2)
    raise AssertionError(str(pc('dbinfo').get('bridge')))
with tempfile.TemporaryDirectory() as temp:
    try:
        host=launch(Path(temp)/'A');pc=launch(Path(temp)/'B')
        with socket.socket() as s:
            s.bind(('127.0.0.1',0));port=s.getsockname()[1]
        pwd=secrets.token_urlsafe(22);second=secrets.token_urlsafe(22)
        first=host('register',create=True,name='Home',password=pwd)
        put(host,'first');put(host,'private','Messenger')
        host('start',ip='127.0.0.1',port=port)
        host('invite',fail=True,label='new',role='read',enroll=True,dbs=['Office'])
        code=host('invite',label='new',role='edit',enroll=True,dbs=['Office'])['code']
        pc('remote',action='join',code=code)
        assert pc('status')['linked']==first['id']
        pc('pairlocal',account='bad',password=second,fail=True)
        assert pc('pairlocal',account=first['id'],password=second)['id']==first['id']
        pc('pairlocal',account=first['id'],password=second,fail=True)
        wait(pc,'first');assert read(pc,'Messenger')['rev']==0
        put(pc,'second');wait(host,'second')
        pc('logout');put(host,'third')
        pc('dbinfo',fail=True)
        pc('register',password=second);wait(pc,'third')
        # Real application tables in two separate SQLite files. Never share a DB file.
        def attach(client):
            home=Path(client('dbinfo')['folder']);account=home.name
            file=home.parent.parent/'sample.sqlite'
            db=sqlite3.connect(file)
            db.execute("CREATE TABLE notes(mango_id TEXT NOT NULL,id TEXT NOT NULL,body TEXT,PRIMARY KEY(mango_id,id))")
            db.execute("INSERT INTO notes VALUES('other','one','private')")
            db.commit()
            (home/'sources.json').write_text(json.dumps(dict(sqlite=[dict(app='Office',table='notes',path=str(file),columns=['body'])])))
            client('dbauto',on=True)
            return db,account
        x,owner=attach(host);y,ident=attach(pc)
        assert owner==ident
        def row(db):
            return db.execute("SELECT body FROM notes WHERE mango_id=? AND id='one'",(ident,)).fetchone()
        def until(db,value):
            for _ in range(90):
                if row(db)==value:return
                time.sleep(.20)
            raise AssertionError((host('dbinfo')['reports'],pc('dbinfo')['reports']))
        x.execute("INSERT INTO notes VALUES(?,'one','Alice')",(ident,));x.commit()
        until(y,('Alice',))
        y.execute("UPDATE notes SET body='Bob' WHERE mango_id=?",(ident,));y.commit()
        until(x,('Bob',))
        x.execute("DELETE FROM notes WHERE mango_id=?",(ident,));x.commit()
        until(y,None)
        for db in [x,y]:
            assert db.execute('SELECT body FROM notes').fetchall()==[('private',)]
            db.close()
        print('SQLite insert/update/delete between two separate databases via TLS, other owner preserved',flush=True)
        host('revoke',key=host('status')['devices'][0]['key'])
        put(host,'fourth');time.sleep(5)
        assert read(pc)['value']==dict(body='third') and pc('dbinfo')['bridge']['error']
        print('Separate local profile roots, shared Mango ID, opt-in, 2-way auto-sync, scope isolation, relogin and revocation OK')
    finally:
        for p in processes:p.terminate();p.wait(timeout=5)
