"""A separate, short-lived capability for an immutable local editor and a single draft."""
from pathlib import Path
import base64,hashlib,time,secrets,re
from project import check,sha

ROOT=Path(__file__).resolve().parent
PAGES={
 'Forma': ('Forma.html','6d202b25cf5a5cb65c3f7f37c03344c210876eb100c722f22a17766b3f1cc723','draft/recovery','MangoFormaRecovery'),
 'Review': ('Mango-Review.html','7da0d7b4569e9bcd46868492a92b2bd673e43b1b9a9b3cb6cdf95f4503d86e24','draft/annotations','MangoReview34')
}
def available():
    return [name for name,(file,*_) in PAGES.items() if (ROOT.parent/file).is_file()]
def page(name,quality='normal'):
    file,h,_,label=PAGES[name]
    raw=(ROOT.parent/file).read_bytes()
    check(sha(raw)==h,'Версия редактора отличается от проверенной')
    doc=raw.decode().replace('\r\n','\n')
    before,script=doc.split('<script>')
    script,after=script.rsplit('</script>',1)
    script=script.replace('"'+label+'"','mangoLocal').replace("'"+label+"'",'mangoLocal').replace('"forma.character.v1"','mangoLocal+".avatar"')
    if name=='Forma' and quality in ('auto','fast'):
        # Match only the reviewed, hash-pinned Forma bundle. Leave fixed-size exports intact.
        mode='powerPreference:"high-performance",'
        if quality=='fast':
            script=script.replace('antialias:!0','antialias:!1')
            script=script.replace('Math.min(devicePixelRatio,2)','Math.min(devicePixelRatio,1)').replace('Math.min(1.65,window.devicePixelRatio)','Math.min(1,window.devicePixelRatio)')
        script=script.replace('preserveDrawingBuffer:!0',mode+'preserveDrawingBuffer:!0')
        before=before.replace('<title>', '<meta name="mango-render" content="'+quality+'"><title>',1)
    prefix=(ROOT/'draft.js').read_text().replace('APP_NAME',name).replace('IDB_NAME',label)
    body=prefix+'\nfunction startEditor(mangoLocal){\n'+script+'\n}\n'
    signature=base64.b64encode(hashlib.sha256(body.encode()).digest()).decode()
    policy=("default-src 'none'; connect-src 'self' data: blob:; img-src data: blob:; script-src 'sha256-"+signature+"' 'wasm-unsafe-eval'; style-src 'unsafe-inline'; worker-src blob:; media-src data: blob:; font-src data: blob:; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
    if name=='Forma':
        policy+="; frame-src 'self'"
    before=re.sub('<meta http-equiv="Content-Security-Policy" content="[^"]+">','',before,count=1)
    return (before+'<script>'+body+'</script>'+after).encode(),policy

class Drafts:
    def __init__(self):
        self.clients={}
    def issue(self,owner,app):
        check(app in available(),'Для открытия редактора запустите Мастерскую из ZIP')
        t=time.monotonic()
        self.clients={k:v for k,v in self.clients.items() if v[2]>t}
        check(len(self.clients)<64,'Закройте лишние окна редактора и войдите заново')
        token=secrets.token_hex(32)
        self.clients[token]=(owner,app,t+90)
        return dict(path='/'+app+'.html#'+token)
    def access(self,sync,token,data):
        with sync.guard:
            grant=self.clients.get(token)
            check(grant and grant[2]>time.monotonic(),'Доступ закрыт. Войдите в Mango ID и откройте редактор из Мастерской.')
            owner,app,_=grant
            check(sync.profile.authorize()['id']==owner,'Профиль изменился')
            check(data['app']==app)
            self.clients[token]=(owner,app,time.monotonic()+3600)
            if app=='Forma' and data['action']=='cores':
                return sync.app.gpu.command(dict(op='cores'))
            v=sync.vault(owner)
            key=PAGES[app][2]
            if data['action']=='read':
                row=v.command(dict(op='dbread',app=app,key=key))
                if row['rev']==data.get('since'):return dict(rev=row['rev'])
                return dict(rev=row['rev'],value=row['value'])
            check(data['action']=='write')
            value=data['value']
            if value is not None:
                check(type(value)==dict and set(value)<=({'data','date','auto','avatar'} if app=='Forma' else {'doc','idx'}))
            return v.command(dict(op='dbput',app=app,key=key,base=data['base'],value=value,nonce=data['nonce']))

