"""python -B tools/webupdate321/test_patch.py ORIGINAL.zip FULL.zip UPDATE.zip"""
from pathlib import Path
import os
import subprocess
import sys
import tempfile
from zipfile import ZipFile

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build
import update


def test(base, full, patch):
    with tempfile.TemporaryDirectory() as tmp:
        root=Path(tmp).resolve()
        with ZipFile(base) as z:
            z.extractall(root)
        with ZipFile(patch) as z:
            z.extractall(root)
        folder=root/'Программа 32'
        (root/'Mango-Web-Agent').rename(folder)
        work=root/'Mango-Web-Agent-32.1-Update'
        def run(*args, valid=True):
            result=subprocess.run([sys.executable,'-I','-B','-X','utf8',str(work/'update.py'),str(folder),*args],
                                  cwd=root,stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
            assert (result.returncode==0)==valid, result.stdout.decode('utf-8','replace')
        personal=['data/agent.sqlite','models/local.gguf','.env','profile/config.json','settings.json']
        for name in personal:
            path=folder/name
            path.parent.mkdir(exist_ok=True,parents=True)
            path.write_bytes(b'private')
        run('--check')
        original=(folder/'app.py').read_bytes()
        payload=work/'payload.zip'
        saved=payload.read_bytes()
        payload.write_bytes(saved+b'x')
        run(valid=False)
        payload.write_bytes(saved)
        (folder/'app.py').write_bytes(b'custom')
        run(valid=False)
        assert (folder/'app.py').read_bytes()==b'custom'
        (folder/'app.py').write_bytes(original)
        new=folder/'archive33.py'
        new.write_bytes(b'conflict')
        run(valid=False)
        new.unlink()
        if os.name!='nt':
            (folder/'public').rename(root/'public')
            (folder/'public').symlink_to(root/'public',target_is_directory=True)
            run(valid=False)
            (folder/'public').unlink()
            (root/'public').rename(folder/'public')
            os.link(folder/'app.py', root/'hard')
            run(valid=False)
            (root/'hard').unlink()
        assert not list(root.glob('Mango-32-backup-*'))
        if os.name == 'nt':
            env = dict(os.environ, MANGO321_NO_PAUSE='1')
            env['PATH']=str(Path(sys.executable).parent)+os.pathsep+os.environ.get('PATH','')
            subprocess.run(['cmd.exe','/d','/c','Update.cmd',str(folder)],cwd=work,
                           env=env,stdin=subprocess.DEVNULL,timeout=180,check=True)
        else:
            run()
        backup,=root.glob('Mango-32-backup-*')
        assert (backup/'app.py').read_bytes()==original
        expected=build.source(Path(full).read_bytes())
        received={p.relative_to(folder).as_posix():p.read_bytes() for p in folder.rglob('*') if p.is_file()}
        for n in personal:
            assert received.pop(n)==b'private' and not (backup/n).exists()
        assert received==expected
        for n in update.METADATA:
            assert (backup/n).is_file()
        run(valid=False)
        print(f'PASS {len(received)} files, backup, data, secrets, models, integrity, conflicts, repeat install')


if __name__=='__main__':
    test(*sys.argv[1:])
