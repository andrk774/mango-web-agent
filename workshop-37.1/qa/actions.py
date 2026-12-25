import sys,tempfile,time,shutil
from pathlib import Path
q=Path(__file__).resolve().parents[1];sys.path.insert(0,str(q/'app'))
from server import *
def check_page(root):
    (root/'index.html').write_text('''<html><body><h2 style="font:40px Arial">Visible Mango</h2>
    <p style="font:55px Arial">OTP 723658</p><input type=password value="maple">
    <iframe src="https://example.invalid/"></iframe>
    <div data-private style="font:50px Arial">MELON</div><div data-sensitive style="font:45px Arial">BANANA</div>
    <p style="font:50px Arial">4111 1111 1111 1111</p>
    <button>Apply</button><button>Apply</button></body></html>''')
    original=(root/"index.html").read_text()
    p=Project(root);app=Workshop(p)
    ref={}
    def do(op,**kw):return app.dispatch(app.key,op,dump(dict(**ref,**kw)))
    ref=do('create',title='Результаты')
    def task():return do('state')['tasks'][ref['id']]
    def save(label,**extra):
        do('save',token=task()['token'],files=['index.html'],route='index.html',steps=[dict(op='click',name=label,role='button',**extra)])
    def go(action):return do('run',nonce=do('prepare',action=action)['nonce'])
    save('Apple')
    assert go('dry')['problems']
    assert task()['options'][0]['rank']>60
    try:go('before');raise AssertionError()
    except ValueError:pass
    save('Apply')
    assert go('dry')['problems']
    assert [v['which'] for v in task()['options']]==[1,2]
    save('Apply',which=2,expected='Visible Mango')
    assert not go('dry')['problems']
    for outcome in ['stop','expired','changed','pass']:
        with concurrent.futures.ThreadPoolExecutor() as pool:
            job=pool.submit(go,'before')
            grants=0
            while not job.done():
                c=do('progress').get('challenge')
                if c:
                    assert c['step']['which']==2
                    if outcome=='stop':
                        do('stop');break
                    if outcome=='expired':
                        app.running['expiry']=0;break
                    if outcome=='changed':
                        (root/'index.html').write_text('<button>New</button>')
                    do('grant',token=c['token']);grants+=1
                time.sleep(.03)
            if outcome=='pass':
                assert not job.result()['problems'] and grants==3
            else:
                assert isinstance(job.exception(),ValueError)
                if outcome=='changed':(root/'index.html').write_text(original)
                if outcome=='stop':assert [x['state'] for x in task()['runs'][-1]['steps']]==['cancelled','skipped','skipped']
                assert not go('dry')['problems']
            print(outcome,'OK',flush=True)
    png=base64.b64decode(do('picture',key='before-768')['img'][22:])
    text=extract(png,'eng')
    print('OCR:',text[:100])
    assert 'Mango' in text and '723658' not in text and 'maple' not in text
    assert '723658' not in json.dumps(p.load())
    assert not any(k in text for k in ['BANANA','MELON','4111'])
    (root/'index.html').write_text(original+'<div><template shadowrootmode="closed">test</template></div>')
    try:go('dry');raise AssertionError('unreviewable')
    except ValueError as e:assert 'Непроверяемая область' in str(e),e
    print('rank, duplicate selection, visibility, expiry, change, cancel, masks OK')
with tempfile.TemporaryDirectory() as tmp:
    root=Path(tmp)/'p';root.mkdir()
    check_page(root)
