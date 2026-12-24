from pathlib import Path
import json, re, zipfile,hashlib
p=Path('pcb/main_pcb')
sch=(p/'Power_control.kicad_sch').read_text()
raw=sch.split('(symbol "EasyEDA_Lib:EEFCX1E220R"',1)[1].split('\n\t\t(symbol "',1)[0]
numbers=re.findall(r'\(number "([^"]+)"',raw)
at=re.findall(r'\(pin \w+ \w+\s+\(at ([^)]+)',raw)
file=p/'EasyEDA_Lib/EasyEDA_Lib.elibz'
z=zipfile.ZipFile(file)
meta=next(s for s in json.loads(z.read('device.json'))['symbols'].values() if s.get('display_title')=='EEFCX1E220R')
rows=[json.loads(l) for l in z.read("SYMBOL/"+meta['uuid']+".esym").decode().splitlines() if l.strip()]
pins={x[1]:x[4:8] for x in rows if x[0]=='PIN'}
lib={x[4]:pins[x[2]] for x in rows if x[0]=='ATTR' and x[3]=='NUMBER'}
report=dict(ref='C19',source=meta['uuid'],revision=meta['version'],embedded_sha=hashlib.sha256(raw.encode()).hexdigest(),embeddedNumbers=numbers,embeddedAt=at,libraryPins=lib,sameNumbers=sorted(lib)==sorted(numbers),embeddedVersion=None)
print(report)
Path('reports/C19.json').write_text(json.dumps(report,indent=2))
for f in Path('pcb').glob('*/*.kicad_pcb'):
 s=f.read_text()
 print(f.name,re.findall(r'\(rev "([^"]+)"',s)[:2])
 for v in json.load(open('reports/'+f.stem+'.drc.json'))['violations']:
  if v['type']=='items_not_allowed':
   u=v['items'][0]['uuid'];i=s.index(u);start=s.rfind('\n\t(zone',0,i);a=s[start:s.find('\n\t)',i)]
   print(u,re.findall(r'\(net_name "([^"]*)"\)',a)[:1],re.findall(r'\(keepout(.{0,210})',a,re.S)[0].strip()[:140] if '(keepout' in a else 'copper')
