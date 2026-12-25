"""Build the offline updater for both R2 and R2 with the physics add-on."""
from pathlib import Path
import hashlib
import json
import zipfile

root=Path(__file__).resolve().parents[2]
out=root/'dist-compute'
archive=out/'Mango-37.1-Compute.zip'
prefix='Mango-Compute-Update/'
engine_r2='f2acea1deeb0e15873e6f912a69345188388477e591eaa19fccd323ccfea080b'


def build():
    with zipfile.ZipFile(root/'dist-physics/Mango-37.1-Physics.zip') as source:
        prior=json.loads(source.read('Mango-Physics-Update/manifest.json'))
    included=set(prior['changed'])|{'app/engine.py','COMPUTE-RU.md'}
    for name in ('compute.py','compute_cuda.py','compute.js','compute-image.js','compute.css'):
        included.add('app/'+name)
    for name in ('compute_tests.py','compute_ui.py','compute_model.py'):
        included.add('qa/'+name)
    files={}
    changes={}
    for name in sorted(included):
        old=prior['changed'].get(name,{})
        default=engine_r2 if name=='app/engine.py' else None
        data=files[name]=(root/name).read_bytes()
        changes[name]=dict(r2=old.get('old',default),physics=old.get('new',default),
                           new=hashlib.sha256(data).hexdigest())
    unchanged=sorted(set(prior['unchanged'])-included)
    files['manifest.json']=json.dumps(dict(changed=changes,unchanged=unchanged),indent=2).encode()
    for name in ('Install-Compute.cmd','install.py'):
        files[name]=(root/'tools/compute'/name).read_bytes()
    out.mkdir(exist_ok=True)
    with zipfile.ZipFile(archive,'w') as z:
        for name,data in sorted(files.items()):
            z.writestr(zipfile.ZipInfo(prefix+name),data,compress_type=zipfile.ZIP_DEFLATED,compresslevel=9)
    with zipfile.ZipFile(archive) as z:
        if z.testzip() is not None:
            raise ValueError('ZIP verification failed')
    digest=hashlib.sha256(archive.read_bytes()).hexdigest()
    (out/'SHA256SUMS.txt').write_bytes((digest+'  '+archive.name+'\n').encode())
    print(archive.name,archive.stat().st_size,digest)


if __name__=='__main__':build()
