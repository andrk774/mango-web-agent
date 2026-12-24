"""Real loopback Keycloak test. KC36 must point to a disposable freshly extracted 26.8.2 directory."""
from pathlib import Path
import os,sys,time,shutil,secrets,socket,tempfile,subprocess,base64,hashlib
q=Path(__file__).resolve().parents[1];sys.path.insert(0,str(q/'app'))
from server import *
from playwright.sync_api import sync_playwright
from identity import endpoint,provider
kc=Path(os.environ['KC36'])
r=kc.parent
assert not (kc/'data/h2').exists()
os.environ.update(MANGO36_HOME=str(r/'accounts'),JAVA_HOME=str(Path(os.environ['J']).parent),HOME=str(r))
base=Path(os.environ['E'])/'mango-id'
realm=json.loads(subprocess.check_output(['node','--input-type=module','-e',"""import {realm} from './scripts/realm.js';import {randomBytes} from 'node:crypto';
const config=realm(Object.fromEntries(['mango-portal','socialnet-web','mango-messenger-web','cloudbox-web','mango-mobile-bridge'].map(k=>[k,randomBytes(48).toString('hex')])),{local:true});
console.log(JSON.stringify(config))"""],cwd=base))
realm['clients'].append(json.loads((q/'Mango-ID/mango-workshop.json').read_bytes()))
pw=secrets.token_urlsafe(27)
realm['users']=[dict(username='mango-qa',email='mango-qa@example.invalid',enabled=True,emailVerified=True,firstName='Local',lastName='QA',credentials=[dict(type='password',value=pw,temporary=False)])]
(kc/'data/import').mkdir(exist_ok=True,parents=True)
(kc/'data/import/mango-ecosystem-realm.json').write_bytes(dump(realm))
shutil.copytree(base/'themes/mango',kc/'themes/mango')
key=r/'realm.key';crt=r/'realm.pem';os.environ['MANGO_ID_CA']=str(crt)
subprocess.run(['openssl','req','-x509','-newkey','rsa:2048','-nodes','-days','2','-subj','/CN=localhost','-addext','subjectAltName=IP:127.0.0.1','-keyout',str(key),'-out',str(crt)],check=True,stderr=subprocess.DEVNULL)
der=subprocess.check_output(['openssl','pkey','-in',str(key),'-pubout','-outform','DER'])
finger=base64.b64encode(hashlib.sha256(der).digest()).decode()
with socket.socket() as srv:
    srv.bind(('127.0.0.1',0));port=srv.getsockname()[1]
origin='https://127.0.0.1:'+str(port)
os.environ.update(JAVA_OPTS_APPEND='-Xmx900m -XX:ActiveProcessorCount=3 -Djava.io.tmpdir='+str(r),KC_HOSTNAME=origin,KC_HTTP_ENABLED='false',KC_HTTP_HOST='127.0.0.1')
root=r/'myproject';root.mkdir();app=Workshop(Project(root));h=serve(app,38611);threading.Thread(target=h.serve_forever,daemon=True).start()
with open(r/'kc.log','w') as log:
    proc=subprocess.Popen(['bash','bin/kc.sh','start-dev','--http-host=127.0.0.1','--https-port='+str(port),'--https-certificate-file='+str(crt),'--https-certificate-key-file='+str(key),'--http-enabled=false','--import-realm'],cwd=kc,stdout=log,stderr=log)
    try:
        for _ in range(130):
            if proc.poll()!=None:break
            if 'Listening on:' in (r/'kc.log').read_text():break
            time.sleep(1)
        assert 'Listening on:' in (r/'kc.log').read_text(),(r/'kc.log').read_text()[-1000:]
        print('Local realm ready',flush=True)
        os.environ['NODE_EXTRA_CA_CERTS']=str(crt)
        with sync_playwright() as driver:
            b=driver.chromium.launch(executable_path='/usr/bin/chromium',args=['--ignore-certificate-errors-spki-list='+finger])
            try:
                page=b.new_page()
                app.lan=True
                login=app.sync.command(dict(op='login',origin=origin))
                page.goto(login['url']);page.locator('input#username').fill('mango-qa',timeout=10000)
                page.locator('input#password').fill(pw);page.locator('[type=submit]').first.click()
                page.wait_for_url('http://127.0.0.1:38611/mangoid?*',timeout=15000)
                print(page.locator('body').inner_text()[:85])
                assert app.sync.profile.authorize()['name']=='mango-qa'
                app.sync.profile.check_at=0;app.sync.profile.authorize()
                print('Mango ID realm, sign-in PKCE, callback and token refresh OK')
                # Exercise each registered web client with the same fresh browser session.
                # Stop before the redirect to the service. Only synthetic clients and data.
                from urllib.parse import urlencode,parse_qs,urlsplit
                from identity import REALM
                for client in realm['clients']:
                    cid=client['clientId']
                    if cid not in ['mango-portal','socialnet-web','mango-messenger-web','cloudbox-web','mango-mobile-bridge']:continue
                    redirect=client['redirectUris'][0]
                    verifier=secrets.token_urlsafe(48);state=secrets.token_urlsafe(27)
                    challenge=base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).decode().rstrip('=')
                    params=dict(response_type='code',client_id=cid,scope='openid profile',redirect_uri=redirect,code_challenge=challenge,code_challenge_method='S256',state=state,prompt='none')
                    res=page.request.get(origin+REALM+'/protocol/openid-connect/auth?'+urlencode(params),max_redirects=0)
                    assert res.status in (302,303),res.status
                    location=res.headers['location']
                    params=parse_qs(urlsplit(location).query)
                    assert location.split('?',1)[0]==redirect and params.get('state')==[state] and params.get('code'),cid
                    pair=provider(origin,'token',dict(grant_type='authorization_code',code=params['code'][0],client_id=cid,client_secret=client.get('secret',''),redirect_uri=redirect,code_verifier=verifier))
                    who=provider(origin,'userinfo',access=pair['access_token'])
                    assert app.sync.profile.active==sha(dump([origin+REALM,who['sub']]))
                    print(cid,'SSO with same user and no further password OK',flush=True)
                other=r/'SecondProject';other.mkdir()
                second=Workshop(Project(other));second.lan=True
                second.sync.profile.redirect=app.sync.profile.redirect
                h.app=second
                try:
                    url=second.sync.command(dict(op='login',origin=origin))['url']
                    page.goto(url)
                    page.wait_for_url('http://127.0.0.1:38611/mangoid?*',timeout=8000)
                    assert second.sync.profile.active==app.sync.profile.active
                    assert second.sync.command(dict(op='library'))['path']==app.sync.command(dict(op='library'))['path']
                    print('Two registered Workshop projects, same account directory OK')
                finally:
                    h.app=app
                    second.sync.stop(True)
                with socket.socket() as srv:
                    srv.bind(('127.0.0.1',0));endpoint_port=srv.getsockname()[1]
                app.sync.command(dict(op='start',ip='127.0.0.1',port=endpoint_port))
                invite=app.sync.command(dict(op='invite',label='QA',role='edit',spaces=['Docs']))
                dest=r/'another';dest.mkdir()
                peer=Workshop(Project(dest));peer.lan=True
                joined=peer.sync.remote(dict(action='join',code=invite['code']))
                assert joined['account']==app.sync.profile.active[:12] and 'token' not in joined
                docs=Path(app.sync.command(dict(op='library'))['path'])/'Docs';(docs/'Mango.txt').write_bytes(b'Offline')
                assert peer.sync.remote(dict(action='send',request=dict(op='catalog')))['items']['Docs/Mango.txt'][1]==7
                tid=secrets.token_hex(12)
                def update(**event):
                    return peer.sync.remote(dict(action='send',request=dict(op='sync',event=dict(id=tid,**event))))
                assert update(seq=1,kind='create',title='Real Mango ID')['changed'][tid]['title']=='Real Mango ID'
                assert update(seq=2,kind='edit',base=dict(plan=''),fields=dict(plan='LAN'))['seq']==2
                assert app.p.load()['tasks'][tid]['plan']=='LAN'
                app.sync.stop(True);assert not app.sync.profile.active
                try:update(seq=3,kind='comment',body='logout')
                except ValueError:pass
                else:raise AssertionError('Expected logout')
                print('Real Mango ID to TLS peer, create, update, logout OK')
            finally:b.close()
    finally:
        proc.terminate()
        try:proc.wait(timeout=20)
        except subprocess.TimeoutExpired:proc.kill();proc.wait()
        h.shutdown();h.server_close()
