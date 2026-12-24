"""Repeat local metadata checks, with user-owned CAD archives outside the distribution."""
from fusion import ZipFile,BytesIO,entries,hashlib,json,re,Path
import csv,xml.etree.ElementTree as ET,ast,math
from collections import Counter
from datetime import datetime
def sha(x):return hashlib.sha256(x).hexdigest()
def load(p):return json.loads(Path(p).read_text())
def emit(n,v):Path('out/'+n+'.json').write_text(json.dumps(v,indent=2,ensure_ascii=False))
def table(n,rows):
 with open('out/'+n+'.csv','w',encoding='utf-8-sig',newline='') as f:csv.writer(f,delimiter=';').writerows(rows)
manifest=load('inputs/baseline.json')
q,j,s=manifest['snapshots']
board=Path('check/pcb/main_pcb')
sym=load('check/reports/C19.json')
sch=(board/'Power_control.kicad_sch').read_text()
raw=sch.split('(symbol "EasyEDA_Lib:EEFCX1E220R"',1)[1].split('\n\t\t(symbol "',1)[0]
assert sym['embedded_sha']==sha(raw.encode())
assert re.search(r'\(lib_id "EasyEDA_Lib:EEFCX1E220R"\)[\s\S]{1,470}?\(property "Reference" "C19"',sch)
lib=board/'EasyEDA_Lib/EasyEDA_Lib.elibz'
with ZipFile(lib) as z:
 obj=json.loads(z.read('device.json'))['symbols']
 meta=next(x for x in obj.values() if x['uuid']==sym['source'])
 assert meta['version']==sym['revision']
 esym=z.read('SYMBOL/'+meta['uuid']+'.esym')
pins=re.findall(r'\(pin (\w+) \w+\s+\(at ([^)]+)\)\s+\(length ([^)]+)\)(?:(?!\(pin ).)*?\(number "([^"]+)"',raw,re.S)
comparison=[]
for kind,coords,length,number in pins:
 x,y,rot=map(float,coords.split());a,b,c,d=sym['libraryPins'][number]
 lhs=[x,y,float(length),rot];rhs=[a*.254,-b*.254,c*.254,d]
 comparison.append(dict(pin=number,embedded=lhs,library=rhs,equal=all(math.isclose(i,k,abs_tol=1e-8) for i,k in zip(lhs,rhs))))
assert len(comparison)==len(sym['libraryPins'])==2 and all(x['equal'] for x in comparison)
sym.update(librarySHA256=sha(lib.read_bytes()),symbolFileSHA256=sha(esym),sheetSHA256=sha(sch.encode()),pinFields=['x_mm','y_mm','length_mm','angle_deg'],pinComparison=comparison,revisionMatch=None,reason='KiCad has no embedded EasyEDA version. Match by pin number and geometry, not version.')
emit('C19',sym)
nets={v.get('name'):sorted(set(x.get('ref') for x in v.findall('node') if x.get('ref','').startswith('J'))) for v in ET.parse('check/reports/before.xml').findall('.//net') if v.get('name') in ['+12V','GND']}
boards={};power=[]
for p in sorted(Path('check/reports').glob('*.erc.json')):
 d=load(p);r=[v for x in d['sheets'] for v in x['violations']];w=load(str(p).replace('.erc.','.drc.'))
 boards[p.name.split('.')[0]]={'ERC':dict(Counter(x['severity'] for x in r)),'DRC':dict(Counter(x['severity'] for x in w['violations'])),'unconnected':len(w.get('unconnected_items',[]))}
 if p.name.startswith('QuiverAttach'):
  power=[v['items'][0]['description'] for v in r if v['type']=='power_pin_not_driven']
assert len(power)==2 and all(any(n in line for line in power) for n in ['#PWR01','#PWR04'])
emit('Quiver',dict(revision=q['sha'],kicad=d['kicad_version'],counts=boards,power=power,connectors=nets,authorConfirmation=None,notice='No warnings waived. Review only.'))
print('Quiver',power,nets,boards)
checks=load('check/reports/comparison.json')
z=ZipFile('inputs/single.zip')
assert sha(Path('inputs/single.zip').read_bytes())==j['sha256'] and z.comment.decode()==j['sha'] and not z.testzip()
def get(n):return z.read(z.namelist()[0]+n)
desc=ZipFile(BytesIO(get('body.f3z')))
graph=json.loads(desc.read('DesignDescription.json'))['designDescription']['designGraphs'][0]
objects=[dict(name=i['displayName'],version=i['version'],sha256=sha(desc.read(i['relativePath']))) for i in graph['designObjects']]
assert objects[1]['sha256']!=sha(get('prop plate.f3d'))
partList=[['Категория','Обозначение','Файл','Статус','Количество в закупке']]
firmware=[['Механика','SHA-256 STEP','Форк','Ветка','Коммит','Совместимость','Основание']]
pairs=[]
for base,geom in zip(manifest['mechanics'],checks,strict=True):
 step,source=base['file'],base['fusion']
 cad,stp=get(source),get(step)
 assert sha(cad)==base['fusionSHA256'] and sha(stp)==geom['sha256']==base['sha256'] and step==geom['file'] and geom['isValid']
 assert f'\x60{source}\x60 | \x60{step}\x60' in get('README.md').decode()
 units=list(entries(cad))
 data=stp.decode('latin1')
 products=[v[1] for v in re.findall(r"PRODUCT\('([^']*)','([^']*)'",data)]
 stamp=re.search(r"/\* time_stamp \*/ '([^']+)'",data)[1]
 assert datetime.fromisoformat(stamp)
 formation=re.findall(r"PRODUCT_DEFINITION_FORMATION(?:_WITH_SPECIFIED_SOURCE)?\('([^']*)'",data)
 assert not any(formation)
 row=dict(fusion=source,step=step,fusionSHA256=sha(cad),stepSHA256=sha(stp),fusionVersion=12 if source=='body.f3z' else None,objects=objects if source=='body.f3z' else [],innerEntriesValidated=len(units),stepTimestamp=stamp,products=products,freecadValid=geom['isValid'],meshes=len(geom['parts']),boundsDifferenceMM=geom['mmDifference'],exportRevisionConfirmed=False,sourceCommit=j['sha'],basis='README pair + hashes + STEP product labels. STEP product formation has no revision.')
 pairs.append(row)
 for product in products:partList.append(['Объект CAD',product,step,'Имя PRODUCT в STEP',''])
 partList.append(['Файл проекта',source,step,'Парная запись из README',''])
 for fork in manifest['firmware']:
  for branch,v in [(fork['branch'],fork['revision']),('default',fork['defaultHead'])]:
   firmware.append([step,sha(stp),fork['repo'],branch,v,'Не подтверждена','README содержит ссылку на форк без таблицы совместимости'])
for name in ['Контроллер полёта','Контроллер мотора','Двигатель']:
 partList.append(['Покупная часть для уточнения',name,'','Роль, без подтверждённого артикула и количества',''])
table('Components',partList);table('Compatibility',firmware)
print('Fusion internal records',sum(p['innerEntriesValidated'] for p in pairs),'former product versions',objects,'pairs',len(pairs))
assert len(pairs)==4 and len(firmware)==17
ph=ZipFile('inputs/phantom.zip')
assert not ph.testzip() and ph.comment.decode()=='5231ca18449dd41a25685671371391b50d33b64e'
scripts=[f for f in ph.namelist() if f.endswith('.py')]
for f in scripts:ast.parse(ph.read(f))
links=[x for x in re.findall(r'''(?:src|href)=['"]([^'"]+)''',ph.read(ph.namelist()[0]+'docs/index.html').decode()) if x.startswith(('http:','https:','//'))]
print('Phantom',len(scripts),'external links',len(links))
m=dict(version='1.3.1',snapshots=manifest['snapshots'],firmware=manifest['firmware'],cad=pairs,rightsConfirmed=False,purchasedBOM=None,
       phantom=dict(revision=ph.comment.decode(),archive=sha(Path('inputs/phantom.zip').read_bytes()),scriptsParsed=len(scripts),independent=True),
       learningToThrow=dict(source='https://rpg.ifi.uzh.ch/learn_to_throw/',codeChecked=False,scope='Mango pendulum only'),
       quiver=dict(boards=boards,power=power,connectors=nets,libraryRevision=meta['version'],embeddedRevision=None,connectorConfirmedByAuthor=False))
emit('Evidence',m)
