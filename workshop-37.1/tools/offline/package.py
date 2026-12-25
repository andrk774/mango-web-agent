"""Build a deterministic, side-by-side Windows update from 37.1 R2, Physics or Compute."""
from pathlib import Path
import json,hashlib,zipfile

root=Path(__file__).resolve().parents[2]
out=root/'dist-372'
out.mkdir(exist_ok=True)
prefix='Mango-37.2-Update/'
archive=out/'Mango-37.2.zip'
with zipfile.ZipFile(root/'dist-compute/Mango-37.1-Compute.zip') as z:
    prev=json.loads(z.read('Mango-Compute-Update/manifest.json'))
baseline=json.loads((root/'tools/offline/previous.json').read_bytes())
included=set(prev['changed']) | set(baseline) | {
    'OFFLINE-RU.md','Start-Library.cmd','Start-Mango-37.2.cmd','Start-Mango-37.2-Offline.cmd',
    'app/atlas372.py','app/offline372.js','app/offline372.py','app/offline372.css','app/maps372.js','app/depot372.py',
    'qa/rank372.py','qa/test_offline372.py','qa/ui372.py','examples/Offline/Trail.geojson',
    'examples/Offline/Guide.md','examples/Offline/Guide.zim'}
for package in ['backports/zstd','backports_zstd-1.9.0.dist-info']:
    for file in (root/'runtime-win64/Lib/site-packages'/package).rglob('*'):
        if file.is_file() and file.suffix!='.pyc' and '__pycache__' not in file.parts:
            included.add(file.relative_to(root).as_posix())
files={}
changes={}
def digest(b):
    return hashlib.sha256(b).hexdigest()

for name in sorted(included):
    raw=files[name]=(root/name).read_bytes()
    old=prev['changed'].get(name,{})
    changes[name]=dict(r2=old.get('r2',baseline.get(name)),physics=old.get('physics',baseline.get(name)),
                       compute=old.get('new',baseline.get(name)),new=digest(raw))

unchanged=sorted(set(prev['unchanged'])-included)
files['manifest.json']=json.dumps(dict(changed=changes,unchanged=unchanged),indent=2).encode()
for name in ('install.py','Install-37.2.cmd'):
    files[name]=(root/'tools/offline'/name).read_bytes()
with zipfile.ZipFile(archive,'w') as z:
    for name,raw in sorted(files.items()):
        z.writestr(zipfile.ZipInfo(prefix+name),raw,compress_type=zipfile.ZIP_DEFLATED,compresslevel=9)
with zipfile.ZipFile(archive) as z:
    assert z.testzip() is None
records=[]
for p in (archive,out/'Mango-Mail-1.2.apk'):
    if p.exists():
        records.append(digest(p.read_bytes())+'  '+p.name+'\n')
(out/'SHA256SUMS.txt').write_bytes(''.join(records).encode())
print(''.join(records),end='')
