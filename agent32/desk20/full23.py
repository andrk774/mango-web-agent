"""Create platform-specific distributions from a known Desktop ZIP and pinned runtime components."""
import hashlib
import json
from pathlib import Path
import sys
import zipfile

HERE=Path(__file__).resolve().parent
SRC=HERE.parent
WORK=SRC/'work'/'v23'
CZX={'win':'eb7c2009d2dd49cf5202acbd65370caece0a3f819b9515e727cedb1ec088ed1a',
     'linux':'61e7e8ac3f42338957ddc0739df653b9df6ff2958cab3b4cce14663b39c40843'}


def fingerprint(data):
    return hashlib.sha256(data).hexdigest()


def build(directory,platform):
    windows=platform=='win'
    name='Mango-24-Windows-x64.zip' if windows else 'Mango-24-Linux-Tools.zip'
    prefix='Mango-Desktop/' if windows else ''
    extra='czkawka_cli'+('.exe' if windows else '')
    components={'tools23/'+extra:(WORK/extra,CZX[platform])}
    for rel,digest in json.loads((HERE/'voice23.json').read_text()).items():
        if not rel.endswith('.so' if windows else '.dll'):
            components['voice23/'+rel]=(WORK/'voice23'/rel,digest)
    manifest={}
    dest=directory/name
    with zipfile.ZipFile(dest,'w',zipfile.ZIP_DEFLATED,compresslevel=5) as z:
        if windows:
            with zipfile.ZipFile(SRC/'public/Mango-Desktop.zip') as base:
                for f in base.namelist():
                    if f==prefix+'MANIFEST22.json':
                        continue
                    assert f.startswith(prefix) and '..' not in Path(f).parts
                    data=base.read(f)
                    z.writestr(f,data)
                    manifest[f[len(prefix):]]=fingerprint(data)
                assert manifest==json.loads(base.read(prefix+'MANIFEST22.json'))
        else:
            z.write(HERE/'LICENSE23.txt','LICENSE23.txt')
        for part,(source,expected) in components.items():
            data=source.read_bytes()
            assert fingerprint(data)==expected,part
            manifest[part]=expected
            z.writestr(prefix+part,data)
        if windows:
            z.writestr(prefix+'MANIFEST22.json',json.dumps(manifest,sort_keys=True,indent=2))
    with zipfile.ZipFile(dest) as z:
        assert not z.testzip() and len(z.namelist())==len(set(z.namelist()))
        for part,expected in manifest.items():
            assert fingerprint(z.read(prefix+part))==expected
        assert not any(n.lower().endswith(('.jks','.log','.env','.sqlite','.pem','.gguf','.pfx','.session')) for n in z.namelist())
        print(name, 'verified',len(manifest),dest.stat().st_size,flush=True)


if __name__=='__main__':
    folder=Path(sys.argv[1])
    folder.mkdir(parents=True,exist_ok=True)
    build(folder,'win')
    build(folder,'linux')
