from pathlib import Path
import sys,os,subprocess
root=Path(__file__).resolve().parents[1]
source=Path(os.environ['HUB37_BASE'])
model=next((source.parents[1]/'artifacts/Mango-36.8').glob('Qwen*.gguf'))
s="""from pathlib import Path
import sys,time
sys.path.insert(0,str(Path('app').resolve()))
from server import Workshop,Project,dump
import hub37
app=Workshop(Project('demo'),0,[Path(sys.argv[1])])
app.offline=True
state=hub37.command(app,dict(op='init'))
d=dict(user=state['user'],epoch=state['epoch'])
result=hub37.command(app,dict(op='add',roles=[0,0,0],kind='doc',query='Отвечай очень кратко. Сколько груш осталось?',body='Было 5 груш, съели 2.',**d))
worker=app.hub37.worker
if worker:worker.join(200)
j=hub37.command(app,dict(op='state',**d))['jobs'][0]
print(j['status'],j.get('error',''),[(s['source'],s['seconds'],s['answer'][:70]) for s in j['steps']])
assert j['status']=='готово' and len(j['steps'])==3 and app.running is None
"""
subprocess.run([str(source.parent/'mango-web-agent/.venv/bin/python'),'-I','-B','-c',s,str(model)],check=True)
