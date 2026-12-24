from pathlib import Path
from collections import Counter
import json,sys,xml.etree.ElementTree as ET
def net(p):
 return {n.get('name'):sorted((e.get('ref'),e.get('pin')) for e in n.findall('node')) for n in ET.parse(p).findall('nets/net')}
def compare(a,b):
 assert net(a)==net(b),'netlist changed'
def classify(folder):
 groups={'libraries':[],'mechanical':[],'electrical':[],'keepout':[]}
 for f in sorted(Path(folder).glob('*.*rc.json')):
  d=json.loads(f.read_text())
  for page in d.get('sheets',[d]):
   for v in page['violations']:
    t=v['type']
    key='libraries' if t.startswith(('lib_','footprint_link')) else 'mechanical' if t.startswith(('silk','missing_court','courtyard')) else 'keepout' if t=='items_not_allowed' else 'electrical'
    groups[key].append(dict(board=f.name,sheet=page.get('path','/'),rule=t,severity=v['severity'],items=[{k:i.get(k) for k in ['uuid','description','pos']} for i in v['items']]))
 return groups
def keys(g):
 return Counter((v['board'],v['sheet'],v['rule'],v['severity'],tuple(sorted((i['uuid'] or '',str(i['pos'])) for i in v['items']))) for a in g.values() for v in a)
if __name__=='__main__':
 folder=Path(sys.argv[1]);out=Path(sys.argv[2]);out.mkdir(exist_ok=True)
 g=classify(folder);print({k:len(v) for k,v in g.items()})
 for k,v in g.items():(out/(k+'.json')).write_text(json.dumps(v,indent=1))
 if len(sys.argv)>3:
  current=keys(g);old=keys(classify(sys.argv[3]));print('added',sum((current-old).values()),'removed',sum((old-current).values()))
  if current!=old:raise SystemExit(1)
