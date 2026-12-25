import sys,os,tempfile,base64,shutil
from pathlib import Path
q=Path(__file__).resolve().parents[1];sys.path.insert(0,str(q/'app'))
from server import *
from playwright.sync_api import sync_playwright
def main(root):
    shutil.copytree(q/'demo',root)
    p=Project(root);app=Workshop(p)
    def call(op,**args):return app.dispatch(app.key,op,dump(args))
    old=Path(os.environ.get('D',str(q)),'Mango-Review.html').read_text()
    def viewer():
        pw=sync_playwright().start();browser=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--disable-dev-shm-usage'])
        page=browser.new_page()
        page.route('**/*',lambda r:r.fulfill(body=old,content_type='text/html'))
        page.goto('http://localhost/');return pw,browser,page
    pw,browser,page=viewer()
    try:
        raw=base64.b64decode(page.evaluate("""async()=>{const set=d=>doc=d;let c=makeCanvas(390,844);let g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,390,844);g.fillStyle='#143c36';g.font='28px sans-serif';g.fillText('Сад на крыше',40,100);g.strokeStyle='#bf5d1d';g.strokeRect(24,40,430,255);let p=packPage(c,'Мобильная версия');p.notes=[{id:uid(),kind:'box',r:[24,40,365,255],text:'Убрать прокрутку по горизонтали',status:0}];set({id:uid(),name:'Выставка'});return btoa(String.fromCharCode(...new Uint8Array(await (await bundle([p])).arrayBuffer())))}"""))
    finally:browser.close();pw.stop()
    # Use the generated package in memory. The bundled fixture stays unchanged.
    notes=p.review(raw);tid=notes['notes'][0]['id']
    assert p.review(raw,[tid])['added']==1 and p.review(raw,[tid])['added']==0
    def task():return call('state')['tasks'][tid]
    call('save',id=tid,token=task()['token'],files=['index.html'],route='index.html',criteria='Прокрутка 0',steps=[dict(op='click',role='button',name='Подробнее')])
    def go(act,**data):
        a=call('prepare',id=tid,action=act,**data)
        with concurrent.futures.ThreadPoolExecutor() as pool:
            job=pool.submit(call,'run',nonce=a['nonce'])
            granted=0
            while not job.done():
                if c:=call('progress').get('challenge'):
                    call('grant',token=c['token']);granted+=1
                    try:call('grant',token=c['token']);raise AssertionError('Replay')
                    except ValueError:pass
                time.sleep(.04)
            r=job.result()
            if act in ('before','after'):assert granted==3
        print(act,str(r)[:135],flush=True);return r
    go('dry');go('before');assert task()['captures']['before']['390']['overflow']>0
    doc=call('read',name='index.html')
    go('patch',files={'index.html':{'from':doc['hash'],'body':doc['body'].replace('430px','0px')}})
    go('test');go('dry');go('after')
    assert task()['captures']['after']['390']['overflow']==0
    call('verify',id=tid,proof='Сверено');assert task()['status']=='verified'
    out=call('get',hash=call('result',id=tid)['hash'])
    assert call('result',id=tid)==dict(hash=sha(out),reused=True)
    pw,browser,page=viewer()
    try:
        count=page.evaluate('async s=>(await unpack(new Blob([Uint8Array.from(atob(s),c=>c.charCodeAt(0))]))).pages.length',base64.b64encode(out).decode());assert count==6
        print('Mango Review 34 unpack',count)
    finally:browser.close();pw.stop()
    (root/'index.html').write_text('manual')
    assert task()['status']=='outdated'
    assert go('undo')['conflicts']==['index.html']
    assert (root/'index.html').read_text()=='manual'
    print('OK')
with tempfile.TemporaryDirectory() as temp:main(Path(temp)/'project')

