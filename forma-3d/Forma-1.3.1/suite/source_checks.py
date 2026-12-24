"""Read-only syntax checks against the locally available upstream sources."""
import ast,hashlib,json,subprocess,re,sys,zipfile
from pathlib import Path
from html.parser import HTMLParser

class Scripts(HTMLParser):
 def __init__(self):
  super().__init__();self.buf=None;self.programs=[]
 def handle_starttag(self,tag,attrs):
  if tag=='script' and dict(attrs).get('type','') in ('','module','text/javascript'): self.buf=''
 def handle_data(self,data):
  if self.buf is not None:self.buf+=data
 def handle_endtag(self,tag):
  if tag=='script' and self.buf is not None:
   if self.buf.strip():self.programs.append(self.buf)
   self.buf=None
def syntax(data,lang='js'):
 if lang=='py':ast.parse(data);return
 subprocess.run(['node','--input-type=module','--check'],input=data.encode() if isinstance(data,str) else data,check=True)
src=Path(sys.argv[1])
assert (src/'src/optimization_algorithms.py').exists()
pys=sorted(src.rglob('*.py'))
for p in pys:syntax(p.read_bytes(),'py')
print('Soft Quadrotor: parsed',len(pys),'local Python files')
ph=zipfile.ZipFile(sys.argv[2])
assert ph.comment.decode()=='5231ca18449dd41a25685671371391b50d33b64e'
counts={'python':0,'js':0,'inline':0}
for f in ph.namelist():
 if f.endswith('.py'):syntax(ph.read(f),'py');counts['python']+=1
 if f.endswith(('.mjs','.js')): syntax(ph.read(f));counts['js']+=1
 if f.endswith('.html'):
  reader=Scripts();reader.feed(ph.read(f).decode());reader.close()
  for code in reader.programs:syntax(code);counts['inline']+=1
doc=ph.read(ph.namelist()[0]+'docs/index.html').decode()
print('Phantom Twist: parsed',counts)
print('External import map in upstream:',re.findall(r'"three[^"]*":\s*"([^"]+)"',doc))
