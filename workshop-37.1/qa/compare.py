"""Run the frozen suite on two existing local GGUF files. No downloads."""
import os,sys,tempfile,hashlib,shutil,json
from pathlib import Path
q=Path(__file__).resolve().parents[1];sys.path.insert(0,str(q/'app'))
from server import Workshop,Project,dump
models=[Path(os.environ[k]) for k in ['GGUF_ONE','GGUF_TWO']]
def digest(f):
    h=hashlib.sha256()
    with f.open('rb') as stream:
        for b in iter(lambda:stream.read(2**20),b''):h.update(b)
    return h.hexdigest()
checksums={m.name:digest(m) for m in models}
assert len(set(checksums.values()))==2
print(checksums,flush=True)
with tempfile.TemporaryDirectory() as tmp:
    root=Path(tmp)/'demo';shutil.copytree(q/'demo',root)
    app=Workshop(Project(root),models=models);app.offline=True
    def do(op,**kw):return app.dispatch(app.key,op,dump(kw))
    t=do('create',title='Две локальные модели')
    def bench(memory):
        a=do('prepare',action='bench',suite=True,memory=memory,**t)
        return do('run',nonce=a['nonce'])['answers']
    rows=bench(4096)
    for row in rows:print({k:row.get(k) for k in ('model','kind','passed','seconds','peakMiB','error')},flush=True)
    assert len(rows)==4 and all('passed' in v and v['peakMiB']>0 and v['seconds']>0 for v in rows),rows
    for a,b in zip(rows[:2],rows[2:]):assert a['prompt']==b['prompt'] and a['kind']==b['kind']
    app.models=[models[0]]
    if models[0].stat().st_size>424*1024**2:assert all('памяти' in x['error'] for x in bench(1024))
    print('Same prompts, per-model metrics, 1 GiB preflight OK')
