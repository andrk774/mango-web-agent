"""Repackage the verified, unchanged ClamAV runtime, signatures and sources offline."""
import argparse
from pathlib import Path
import sys
import tarfile
import zipfile

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1] / 'app'))
import clamwin377 as av

WINDOWS = 'clamav-1.5.5.win.x64.zip'
SOURCE = 'clamav-1.5.5.tar.gz'
INPUTS = {
    WINDOWS: '90169f5e551010bfbd0208b50d9b2fa8988ef396cccbd46b0cc8cae03e22a4a4',
    SOURCE: '90284644e5568732c15fc4f4312fd0f09ac14c14e5b29fba3909d4da4e281b1e',
    'cvd.tar.gz': 'a131fc1aea6a0910e0fd4f445667ae7e7085320b2031e4f797339e542a7c73d3',
}


def put(archive, name, content):
    info = zipfile.ZipInfo(name, (2026, 12, 14, 0, 0, 0))
    info.external_attr = 0o100644 << 16
    encoding = zipfile.ZIP_STORED if name.endswith(('.cvd', '.gz')) else zipfile.ZIP_DEFLATED
    archive.writestr(info, content, compress_type=encoding)


def build(source, target):
    for name, pin in INPUTS.items():
        av._verify(source / name, pin)
    target.mkdir(parents=True, exist_ok=True)
    prefix = WINDOWS[:-4] + '/'
    with (zipfile.ZipFile(source / WINDOWS) as original,
          tarfile.open(source / 'cvd.tar.gz', 'r:gz') as layer,
          zipfile.ZipFile(target / 'Mango-37.7-ClamAV-1.5.5-x64.zip', 'x') as full,
          zipfile.ZipFile(target / 'Mango-37.7-ClamAV-main63.zip', 'x') as extra):
        instructions = (HERE / 'README-RU.md').read_bytes()
        for archive in full, extra:
            put(archive, 'README-RU.md', instructions)
        for path in sorted(av.PINNED):
            put(full, 'ClamAV/' + path, original.read(prefix + path.removeprefix('bin/')))
        for name in sorted(original.namelist()):
            path = name.removeprefix(prefix)
            if path in ('README.md', 'COPYING.txt', 'NEWS.md') or (path.startswith('COPYING/') and not path.endswith('/')):
                put(full, 'ClamAV/' + path, original.read(name))
        for key, (revision, _, _) in av.DATABASES.items():
            for name in (key + '.cvd', f'{key}-{revision}.cvd.sign'):
                path = 'ClamAV/database/' + name
                with layer.extractfile('var/lib/clamav/' + name) as data:
                    blob = data.read()
                put(full, path, blob)
                if key == 'main':
                    put(extra, path, blob)
        put(full, 'Source/' + SOURCE, (source / SOURCE).read_bytes())


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('inputs', type=Path)
    parser.add_argument('output', type=Path)
    options = parser.parse_args()
    build(options.inputs, options.output)
