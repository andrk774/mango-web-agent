"""Reconstruct review-only KiCad 9 libraries from the embedded project data in a new directory."""
from pathlib import Path
from collections import Counter
import sys, re, json, hashlib, subprocess, pcbnew
if len(sys.argv)!=3: raise SystemExit('recover_library.py ORIGINAL_BATTERY_DIRECTORY NEW_REVIEW_DIRECTORY')
src,out=(Path(s).resolve() for s in sys.argv[1:])
if out.exists() or out.is_relative_to(src):raise SystemExit('Choose a new output directory outside the source tree')
sha=lambda p:hashlib.sha256(p.read_bytes().replace(b'\r\n',b'\n')).hexdigest()
files=json.loads(Path(__file__).with_name('hashes.json').read_text())
for name,h in files.items():
 if sha(src/name)!=h:raise SystemExit('Unsupported revision of '+name)
out.mkdir()
for name in files:(out/name).write_bytes((src/name).read_bytes())
def check(tag):
 rows={}
 for mode,action in [('sch','erc'),('pcb','drc')]:
  path=out/(tag+'-'+action+'.json')
  subprocess.run(['kicad-cli',mode,action,'--format','json','-o',str(path),str(out/('Front_PCB.kicad_'+mode))],check=True)
  raw=json.loads(path.read_text())
  rows[action]=[v for page in raw.get('sheets',[raw]) for v in page['violations']]
 return rows
before=check('before')
text=(out/'Front_PCB.kicad_sch').read_text()
first=text.index('(symbol "EasyEDA_Lib:SMCJ75CA_C310078"')
depth=0
for t in re.finditer(r'"(?:\\.|[^"\\])*"|[()]',text[first:]):
 if t[0]=='(':depth+=1
 if t[0]==')':depth-=1
 if not depth:break
if depth:raise ValueError('symbol boundaries')
sym=text[first:first+t.end()].replace('"EasyEDA_Lib:SMCJ75CA_C310078"','"SMCJ75CA_C310078"',1)
(out/'Recovered.kicad_sym').write_text('(kicad_symbol_lib (version 20241209) (generator "MangoReview")\n'+sym+'\n)\n')
board=pcbnew.LoadBoard(str(out/'Front_PCB.kicad_pcb'))
copies=[f for f in board.GetFootprints() if str(f.GetFPID().GetLibNickname())=='EasyEDA_Lib']
if len(copies)!=2 or len({str(f.GetFPID().GetLibItemName()) for f in copies})!=1:raise ValueError('unexpected footprints')
lib=out/'Recovered.pretty';lib.mkdir()
pcbnew.PCB_IO_KICAD_SEXPR().FootprintSave(str(lib),copies[0])
for kind,filename in [('sym','Recovered.kicad_sym'),('fp','Recovered.pretty')]:
 (out/(kind+'-lib-table')).write_text('('+kind+'_lib_table (lib (name "EasyEDA_Lib")(type "KiCad")(uri "$'+'{KIPRJMOD}/'+filename+'")(options "")(descr "Local review only. Embedded instances.")))\n')
after=check('after')
def items(rows):return Counter((k,v['type'],v['severity'],v['description'],tuple(sorted(i.get('uuid','') for i in v['items']))) for k in rows for v in rows[k])
def summary(rows):return {k:{'all':len(b),'EasyEDA':[v['description'] for v in b if 'EasyEDA' in str(v)]} for k,b in rows.items()}
r={'status':'Embedded copies for review only. No vendor authentication or manufacturing approval.','version':pcbnew.GetBuildVersion(),'hashes':files,'before':summary(before),'after':summary(after),'added':sum((items(after)-items(before)).values()),'removed':sum((items(before)-items(after)).values())}
for name,h in files.items():
 if sha(src/name)!=h or name.startswith('Front_') and sha(out/name)!=h: raise SystemExit('Project files changed')
print(json.dumps(r['after'],ensure_ascii=False),r['added'],r['removed'])
(out/'result.json').write_text(json.dumps(r,indent=2))
if r['added'] or any(v['EasyEDA'] for v in r['after'].values()):raise SystemExit('Review unresolved library differences.')
