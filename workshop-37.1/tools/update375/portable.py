"""Produce both Windows bundles from the committed workshop-37.1 tree, never from user data."""
from contextlib import ExitStack
import hashlib
import os
from pathlib import Path
import subprocess
import sys
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED
import tempfile

HERE = Path(__file__).resolve().parent
if __package__:
    from .build import build, check_path, SEEDS, VERSION
else:
    sys.path.insert(0, str(HERE.parents[1]))
    from tools.update375.build import build, check_path, SEEDS, VERSION

def release(destination):
    out = Path(destination).resolve()
    out.mkdir(parents=True, exist_ok=True)
    folder = out / f'Mango-{VERSION}'
    update = out / f'Mango-{VERSION}-Update.zip'
    windows = out / f'Mango-{VERSION}-Windows-x64.zip'
    for target in (folder, update, windows):
        if target.exists() or target.is_symlink():
            raise FileExistsError(target)

    # Build and validate on the destination filesystem, under a unique name.
    with tempfile.TemporaryDirectory(dir=out, prefix='.mango-build-') as tmp:
        stage = Path(tmp)
        count, checksum = _assemble(stage)
        with ExitStack() as rollback:
            for target in (update, windows):
                source = stage / target.name
                # On Windows rename refuses existing targets. On POSIX a
                # hard link publishes the complete ZIP without replacing it.
                if os.name == 'nt':
                    source.rename(target)
                else:
                    target.hardlink_to(source)
                rollback.callback(target.unlink, missing_ok=True)
            (stage / folder.name).rename(folder)
            rollback.pop_all()
    print('PASS', count, checksum, windows)


def _assemble(out):
    portable = out/f'Mango-{VERSION}'
    portable.mkdir()
    with tempfile.TemporaryFile() as tmp:
        subprocess.run(['git','archive','--format=zip','HEAD:workshop-37.1'],cwd=HERE.parents[2],stdout=tmp,check=True)
        tmp.seek(0)
        with ZipFile(tmp) as tree:
            for entry in tree.infolist():
                name=entry.filename
                if entry.is_dir() or name.startswith(('docs/', 'dist-', 'tools/compute/', 'tools/offline/', 'tools/physics/')):
                    continue
                if name=='README.md':
                    continue
                if name.startswith(('demo/', 'GPU-Models/')) and name not in SEEDS:
                    raise RuntimeError('Unexpected project data')
                if name.endswith(('.keystore','.jks','.pem','.pyc','.sqlite','.sqlite3','.gguf','.log','.p12','.db','.env','project373.txt','models374.txt','models375.json')) or (entry.external_attr>>28)==10:
                    raise RuntimeError(name)
                check_path(name)
                p=portable/name
                p.parent.mkdir(parents=True,exist_ok=True)
                p.write_bytes(tree.read(entry))
    files=sorted(p for p in portable.rglob('*') if p.is_file())
    digest=lambda data:hashlib.sha256(data).hexdigest()
    index=portable/f"MANGO{VERSION.replace('.', '')}-SHA256.txt"
    index.write_bytes(''.join(digest(p.read_bytes())+'  '+p.relative_to(portable).as_posix()+'\n' for p in files).encode())
    files.append(index)
    build(portable,out/f'Mango-{VERSION}-Update.zip')
    output=out/f'Mango-{VERSION}-Windows-x64.zip'
    with ZipFile(output,'x') as archive:
        for p in files:
            info=ZipInfo(p.relative_to(out).as_posix(),date_time=(2026,12,28,0,0,0))
            info.create_system=0
            archive.writestr(info,p.read_bytes(),compress_type=ZIP_DEFLATED,compresslevel=6)
    with ZipFile(output) as z:
        assert len(z.namelist())==len(files) and z.testzip() is None
        for p in files:assert z.read(p.relative_to(out).as_posix())==p.read_bytes()
    return len(files), digest(output.read_bytes())

if __name__=='__main__':release(sys.argv[1])
