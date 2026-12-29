"""Produce both Windows bundles from the committed workshop-37.1 tree, never from user data."""
import hashlib
from pathlib import Path
import subprocess
import sys
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED, ZIP_STORED
import tempfile

HERE = Path(__file__).resolve().parent
if __package__:
    from .build import build, check_release, VERSION
else:
    sys.path.insert(0, str(HERE.parents[1]))
    from tools.update378.build import build, check_release, VERSION

def release(destination):
    out = Path(destination).resolve()
    out.mkdir(parents=True,exist_ok=True)
    portable = out/f'Mango-{VERSION}'
    portable.mkdir()
    with tempfile.TemporaryFile() as tmp:
        # Exclude older installers before writing the temporary archive. Their
        # binaries would otherwise require hundreds of extra megabytes per build.
        exclusions = ('dist-*', 'docs', 'tools/compute', 'tools/offline', 'tools/physics', 'README.md')
        subprocess.run(['git','archive','--format=zip','-0','HEAD:workshop-37.1','--','.',
                        *(':(exclude)'+name for name in exclusions)],
                       cwd=HERE.parents[2],stdout=tmp,check=True)
        tmp.seek(0)
        with ZipFile(tmp) as tree:
            for entry in tree.infolist():
                name=entry.filename
                if entry.is_dir() or name.startswith(('docs/', 'dist-', 'tools/compute/', 'tools/offline/', 'tools/physics/')):
                    continue
                if name=='README.md':
                    continue
                if entry.external_attr >> 28 == 10:
                    raise RuntimeError("Unexpected symbolic link in release")
                check_release(name)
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
            info=ZipInfo(p.relative_to(out).as_posix(),date_time=(2026,12,29,0,0,0))
            info.create_system=0
            archive.writestr(info,p.read_bytes(),compress_type=ZIP_STORED if p.suffix in ('.zip','.cvd') else ZIP_DEFLATED,compresslevel=6)
    with ZipFile(output) as z:
        assert len(z.namelist())==len(files) and z.testzip() is None
        for p in files:assert z.read(p.relative_to(out).as_posix())==p.read_bytes()
    print('PASS',len(files),digest(output.read_bytes()),output)

if __name__=='__main__':release(sys.argv[1])
