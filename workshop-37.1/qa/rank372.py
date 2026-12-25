"""Real GGUF proof. Pass the path to a trusted local model."""
from pathlib import Path
import os,sys,tempfile,time
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'app'))
from server import Project,Workshop,dump

with tempfile.TemporaryDirectory() as td:
    p=Path(td).resolve()
    os.environ['MANGO36_HOME']=str(p/'home')
    os.environ.pop('MANGO_SHELF',None)
    (p/'project').mkdir()
    a=Workshop(Project(p/'project'),models=[Path(sys.argv[1]).resolve()])
    def hub(op,**kw):
        return a.dispatch(a.key,'hub',dump(dict(op=op,**kw)))
    start=hub('init')
    def run(action,**kw):
        return hub('offline',user=start['user'],epoch=start['epoch'],request=dict(action=action,**kw))
    try:
        texts=['утренний поезд','поиск по электронной библиотеке','лодочная станция']
        v=run('rank',query=texts[1],items=[dict(title=t,snippet='') for t in texts],model=0)
        while v['status']=='running':
            time.sleep(.5)
            v=run('rankStatus')
        print(v,flush=True)
        assert v['status']=='done' and v['items'][0]['title']==texts[1] and v['items'][0]['similarity']>.99
        job=hub('add',user=start['user'],epoch=start['epoch'],roles=[-1,0,-1],kind='doc',
                query='Как называется озеро? Ответь одним словом.',body='[1] В этом рассказе озеро называется Байкал.')
        while True:
            time.sleep(.4)
            data=hub('state',user=start['user'],epoch=start['epoch'])
            item=next(j for j in data['jobs'] if j['id']==job['id'])
            if item['status'] not in ('в очереди','в работе'):
                print(item['status'],item.get('error',''),flush=True)
                assert item['status']=='готово'
                print(item['steps'][1]['answer'][:240],flush=True)
                break
    finally:
        a.sync.stop(True)
