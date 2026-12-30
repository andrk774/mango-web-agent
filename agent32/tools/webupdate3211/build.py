"""Build a reproducible Web Agent 32.1 to 32.1.1 delta using two verified Git trees."""
import argparse
import io
from pathlib import Path
import stat
import subprocess
import sys
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import update

BASE = '48d81200f34401dc9f6715fda1f1149e2bd4e7ee6f03efa7c1ee6f8a1a758754'
FOLDER = 'Mango-Web-Agent-32.1.1-Update'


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


def archive(entries):
    contents = io.BytesIO()
    with ZipFile(contents, 'w') as z:
        for name, data in entries.items():
            info = ZipInfo(name)
            info.create_system = 3
            info.external_attr = 0o100600 << 16
            z.writestr(info, data, compress_type=ZIP_DEFLATED, compresslevel=9)
    return contents.getvalue()


def build(base, output, target=None):
    original = Path(base).read_bytes()
    update.require(update.digest(original)==BASE, 'Ожидается оригинальный Mango-Web-Agent-32.1.zip.')
    old = source(original)
    current = source(subprocess.check_output(['git','archive','--format=zip','--prefix=Mango-Web-Agent/',
                                              'HEAD:agent32'], cwd=HERE.parents[2]))
    if target:
        update.require(source(Path(target).read_bytes())==current, 'Полная версия отличается от HEAD.')
    manifest = [{n:update.digest(v) for n,v in tree.items()} for tree in (old,current)]
    diff = update.changes(*manifest)
    files = {'manifest.json':update.encode(manifest), **{'files/'+n:current[n] for n in diff}}
    update.require(sum(map(len,files.values()))<=update.MAX_SIZE, 'Слишком большой объём изменений.')
    payload = archive(files)
    update.require(len(payload)<=update.MAX_SIZE, 'Слишком большой пакет.')
    directory = 'tools/webupdate3211/'
    script = current[directory+'update.py']
    update.require(b"EXPECTED = 'BUILD_TIME_SHA256'" in script, 'Не найдена метка для сборки.')
    script = script.replace(b'BUILD_TIME_SHA256',update.digest(payload).encode(),1)
    result = archive({
        FOLDER+'/update.py':script,
        FOLDER+'/payload.zip':payload,
        FOLDER+'/Update.cmd':current[directory+'Update.cmd'],
        FOLDER+'/README-RU.md':current[directory+'README-RU.md'],
    })
    with Path(output).open('xb') as stream:
        stream.write(result)
    print(f'{len(old)} -> {len(current)}, поставляется {len(diff)}. SHA-256 {update.digest(result)}')


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('base')
    parser.add_argument('output')
    parser.add_argument('--target')
    args=parser.parse_args()
    build(args.base,args.output,args.target)
