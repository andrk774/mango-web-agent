"""Build a 32 -> 32.1 delta from verified release inputs, never from the live folder."""
import argparse
import io
from pathlib import Path
import json
import stat
import subprocess
import sys
from zipfile import ZIP_DEFLATED, ZipFile

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import update

BASE = '227857224db370411b8cfeb72f31087001567c0a262d3cc20a4b42eb16a04253'


def source(blob):
    with ZipFile(io.BytesIO(blob)) as z:
        update.names([f.filename.rstrip('/') for f in z.infolist()])
        tree = {}
        for f in z.infolist():
            update.require(f.filename.startswith('Mango-Web-Agent/') and not stat.S_ISLNK(f.external_attr >> 16),
                           'Ожидается архив исходников Mango-Web-Agent/.')
            if not f.is_dir():
                tree[f.filename.partition('/')[2]] = z.read(f)
        return tree


def build(base, output, target=None):
    original = Path(base).read_bytes()
    update.require(update.digest(original)==BASE, 'Ожидается оригинальный Mango-Web-Agent-32.zip.')
    old = source(original)
    current = source(subprocess.check_output(['git','archive','--format=zip','--prefix=Mango-Web-Agent/',
                                              'HEAD:agent32'], cwd=HERE.parents[2]))
    if target:
        update.require(source(Path(target).read_bytes())==current, 'Полная версия отличается от HEAD.')
    update.require(old.keys()-current.keys()==update.METADATA, 'Изменился состав исходной поставки.')
    diff = sorted(n for n,v in current.items() if old.get(n)!=v)
    for name in diff:
        update.require(update.editable(name),'Отклонён путь — '+name)
    manifest = [{n:update.digest(v) for n,v in tree.items()} for tree in (old,current)]
    tmp = io.BytesIO()
    with ZipFile(tmp,'w',ZIP_DEFLATED) as z:
        z.writestr('manifest.json',json.dumps(manifest,sort_keys=True,separators=(',',':')))
        for n in diff:
            z.writestr('files/'+n,current[n])
    payload = tmp.getvalue()
    update.require(len(payload)<=16*1024*1024, 'Слишком большой пакет.')
    script = current['tools/webupdate321/update.py'].replace(b'BUILD_TIME_SHA256',update.digest(payload).encode(),1)
    with ZipFile(output,'x',ZIP_DEFLATED) as z:
        folder = 'Mango-Web-Agent-32.1-Update/'
        z.writestr(folder+'update.py',script)
        z.writestr(folder+'payload.zip',payload)
        for name in ['README-RU.md','Update.cmd']:
            z.writestr(folder+name,current['tools/webupdate321/'+name])
    print(f'{len(old)} -> {len(current)}, поставляется {len(diff)}. SHA-256 {update.digest(Path(output).read_bytes())}')


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('base')
    parser.add_argument('output')
    parser.add_argument('--target')
    args=parser.parse_args()
    build(args.base,args.output,args.target)
