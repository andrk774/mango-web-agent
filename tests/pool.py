"""Run only against a test server with two workers, using MANGO_PORT."""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from mango import Mango
from browser import DEMO
m=Mango()
nodes=m.integrations()['nodes']
assert len(nodes)>=2 and all(n['online'] for n in nodes)
docs=m.run(mode='fetch',node='pool',urls=[DEMO,DEMO])['result']['docs']
assert len({d['worker'] for d in docs})==2
assert all('Мастерская Mango' in d['title'] for d in docs)
for n in nodes:
 r=m.run(mode='table',urls=[DEMO],node=n['name'],row='li',columns={'text':'li'})
 assert r['result']['docs'][0]['worker']==n['name'] and len(r['result']['rows'])==3
print('Two independent browser workers OK')

