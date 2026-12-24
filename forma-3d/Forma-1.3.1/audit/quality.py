"""Run on a trusted local Quiver checkout. Reports never modify source files."""
import csv,io,json,hashlib,sys,difflib,math,argparse,collections
from pathlib import Path
from unittest.mock import patch
def status(r):
 if r.get('included_in'):return 'included'
 if r.get('price_status')=='quote':return 'quote'
 v=r.get('unit_cost_usd')
 return 'missing' if v is None else 'free' if v==0 else 'priced'
def validate(row,file,paths):
 key=f"{file} / {row.get('id','?')} / "
 def require(ok,s):
  if not ok:raise ValueError(key+s)
 def positive(n):return type(n)==int and n>0
 n=row.get('qty')
 require(positive(n) or n=='AR' and str(row.get('id')).startswith(('TOOL-','CONS-')),'qty')
 order=row.get('purchase',{})
 require(isinstance(order,dict) and ('qty' not in order or positive(order['qty'])),'purchase.qty')
 v=row.get('unit_cost_usd')
 require(v is None or type(v) in (int,float) and 0<=v<=sys.float_info.max and math.isfinite(v),'unit_cost_usd')
 suppliers=row.get('suppliers',[])
 require(isinstance(suppliers,list),'suppliers')
 for i,s in enumerate(suppliers):
  require(isinstance(s,dict) and isinstance(s.get('name'),str) and s['name'].strip() and all(x is None or isinstance(x,str) for x in s.values()),f'suppliers[{i}]')
 path=row.get('design_ref')
 if path:require(isinstance(path,str) and (path in paths or (path.endswith('/') and any(p.startswith(path) for p in paths))),'design_ref / '+str(path))
 return status(row)
def all_suppliers(bom,render):
 data=io.StringIO(render.render_csv(bom))
 r=csv.DictReader(data)
 out=io.StringIO()
 w=csv.DictWriter(out,fieldnames=r.fieldnames+['all_suppliers'],lineterminator='\n')
 w.writeheader()
 for row,item in zip(r,bom.items(),strict=True):
  w.writerow(dict(row,all_suppliers=json.dumps([vars(s) for s in item.suppliers],ensure_ascii=False,sort_keys=True)))
 return out.getvalue()
def main():
 import yaml
 parser=argparse.ArgumentParser()
 parser.add_argument('checkout',type=Path)
 parser.add_argument('--inventory',type=Path)
 parser.add_argument('--out',type=Path,default=Path('quality'))
 parser.add_argument('--sha',required=True)
 parser.add_argument('--baseline',type=Path,default=Path(__file__).with_name('Mango-all.sha256'))
 parser.add_argument('--check',action='store_true')
 args=parser.parse_args();root=args.checkout.resolve();out=args.out;out.mkdir(exist_ok=True,parents=True)
 sys.path.insert(0,str(root/'src'))
 import quiver.bom as bom
 import quiver.bom.render as r
 paths=set(json.loads(args.inventory.read_text())['paths']) if args.inventory else {p.relative_to(root).as_posix() for p in root.rglob('*')}
 groups=[];src={};issues=[];summary=collections.Counter()
 for path in sorted((root/'bom').glob('*.yaml')):
  src[path.name]=hashlib.sha256(path.read_bytes()).hexdigest()
  doc=yaml.safe_load(path.read_text(encoding='utf-8'))
  if path.name=='meta.yaml':meta=doc;continue
  c=collections.Counter()
  for row in doc['items']:
   try:c[validate(row,path.name,paths)]+=1
   except ValueError as e:issues.append(str(e))
  summary.update(c)
  groups.append({'category':doc['name'],'priced':c['priced']+c['free'],'rows':len(doc['items']),'date':str(doc.get('cost_as_of',''))})
 if issues:raise ValueError('\n'.join(issues))
 for g in groups:g['date']=g['date'] or str(meta['cost_as_of'])
 exists=Path.exists
 def covered(p):
  if not args.inventory or not p.is_relative_to(root):return exists(p)
  x=p.relative_to(root).as_posix();return x in paths or any(p.startswith(x+'/') for p in paths)
 with patch.object(Path,'exists',covered):data=bom.load_bom()
 def render():return [r.render_markdown(data),r.render_csv(data),all_suppliers(data,r)]
 text=render()
 alt=data.by_id()['2430'].suppliers[1];original=alt.name;alt.name='test supplier'
 try:
  new=render()
  if any(text[i]==new[i] for i in (0,2)):raise RuntimeError('2430 regression / alternate supplier')
  first=data.by_id()['2430'].suppliers[0];name=first.name;first.name='temporary primary'
  try:
   if render()[1]==text[1]:raise RuntimeError('2430 regression / primary supplier')
  finally:first.name=name
 finally:alt.name=original
 diffs=[]
 for i,n in enumerate(['BOM.md','quiver-bom.csv','Mango-all.csv']):
  (out/n).write_text(text[i],encoding='utf-8',newline='')
  if i<2:
   old=(root/'docs/Manufacturing'/n).read_text(encoding='utf-8')
   diffs.extend(difflib.unified_diff(old.splitlines(True),text[i].splitlines(True),'published/'+n,'regenerated/'+n,n=0))
 current=hashlib.sha256(text[2].encode()).hexdigest()
 if not args.baseline.is_file() or current!=args.baseline.read_text().strip():
  diffs.append('Supplier table SHA-256 mismatch. Review Mango-all.csv before updating the baseline.\n')
 (out/'BOM.diff').write_text(''.join(diffs))
 data={'revision':args.sha,'sourceFiles':src,'categories':groups,'states':dict(summary),'outputsDiffer':bool(diffs),'test2430':'pass'}
 (out/'bom-result.json').write_text(json.dumps(data,indent=2))
 (out/'SHA256SUMS').write_text(''.join(hashlib.sha256(p.read_bytes()).hexdigest()+'  '+p.name+'\n' for p in sorted(out.iterdir()) if p.is_file() and p.name!='SHA256SUMS'))
 print(summary,'differences',len(diffs),'supplier 2430 regression OK')
 if args.check and diffs:raise SystemExit(1)
if __name__=='__main__':main()
