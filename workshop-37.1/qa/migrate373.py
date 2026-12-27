"""Verify the published Windows delta using disposable copies of a trusted 37.2 release."""
import hashlib
import json
import os
from pathlib import Path
import secrets
import shutil
import subprocess
import sys
import tempfile
from zipfile import ZipFile

def exercise(installation, mode):
    sys.path.insert(0, str(installation/'app'))
    from server import Workshop, Project, dump
    project = installation/'demo'
    if mode == 'verify':
        project = Path((installation/'app/project373.txt').read_text(encoding='utf8'))
    app = Workshop(Project(project))
    try:
        app.sync.command(dict(op='register',name='Mango migration',password=os.environ['MANGO_TEST_PASS'],create=mode=='seed'))
        def hub(op, **payload):
            return app.dispatch(app.key,'hub',dump(dict(op=op,**payload)))
        first=hub('init')
        assert first['user']!='guest'
        def local(op, **d):
            return hub('local',user=first['user'],epoch=first['epoch'],request=dict(op=op,**d))
        if mode=='seed':
            local('note',path='Урок.md',body='Заметка 37.2')
            local('draft',title='Черновик',body='До обновления')
        data=local('state')
        assert data['notes'][0]['body']=='Заметка 37.2'
        assert data['mail'][0]['state']=='draft' and data['mail'][0]['body']=='До обновления'
        before = dict(profile=first['user'], path=str(app.hub37.root),project=app.p.load()['id'],
                      mail=data['mail'][0]['id'],note=data['notes'][0]['id'])
        marker=Path(os.environ['MANGO36_HOME'])/'before.json'
        if mode=='seed':marker.write_bytes(dump(before))
        else:assert json.loads(marker.read_bytes())==before
    finally:
        app.hub37.close()
        app.sync.stop(True)

def run(update, source):
    with tempfile.TemporaryDirectory() as tmp:
        root=Path(tmp).resolve()
        old=root/'Старая Mango'
        shutil.copytree(source,old,ignore=shutil.ignore_patterns('dist-*','docs','GPU-Models','demo','.git'))
        (old/'demo').mkdir()
        (old/'demo/index.html').write_text('local project')
        (old/'GPU-Models').mkdir()
        (old/'GPU-Models/sample.gguf').write_bytes(b'placeholder')
        env=dict(os.environ,MANGO36_HOME=str(root/'profiles'),MANGO_DEVICE_ONLY='1',
                 MANGO_TEST_PASS=secrets.token_hex(24),MANGO373_NO_PAUSE='1')
        def python(folder):
            return folder/'runtime-win64/python.exe' if os.name=='nt' else sys.executable
        def probe(folder,mode):
            subprocess.run([python(folder),'-I','-B','-X','utf8',str(Path(__file__).resolve()),mode,str(folder)],
                           check=True,env=env,timeout=80,cwd=folder)
        def inventory():
            return {p:hashlib.sha256(p.read_bytes()).digest() for p in (old,root/'profiles') for p in p.rglob('*') if p.is_file()}
        probe(old,'seed')
        original=inventory()
        with ZipFile(update) as z:z.extractall(root)
        bundle=root/'Mango-37.3-Update'
        cmd=(['cmd.exe','/d','/c','Update-Mango-37.3.cmd',str(old)] if os.name=='nt'
             else [python(old),'-I','-B','apply.py',str(old)])
        subprocess.run(cmd,cwd=bundle,env=env,check=True,timeout=160)
        assert inventory()==original
        new=root/'Mango-37.3'
        probe(new,'verify')
        assert (old/'GPU-Models/sample.gguf').read_bytes()==b'placeholder'
        print('PASS published delta, project path, profile, model, Mango ID, note and draft IDs retained')

if __name__=='__main__':
    if sys.argv[1] in ('seed','verify'):exercise(Path(sys.argv[2]),sys.argv[1])
    else:run(Path(sys.argv[1]),Path(sys.argv[2]))
