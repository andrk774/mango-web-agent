"""python -B tools/webupdate322/test_patch.py ORIGINAL.zip FULL.zip UPDATE.zip"""
import importlib.util
import os
from pathlib import Path
import sqlite3
import subprocess
import sys
import tempfile
from unittest.mock import patch
from zipfile import ZipFile

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build


def fault_checks(module, folder, payload, check_original):
    """Interrupt the real installer without touching any non-fixture data."""
    def interrupt(fn, when):
        def wrapped(*args, **kwargs):
            if not failed[0] and when(*args, **kwargs):
                failed[0] = True
                fn(*args, **kwargs)
                raise OSError(28, 'simulated full disk')
            return fn(*args, **kwargs)
        return wrapped

    for name, when in [
        ('write', lambda path,*args: 'next' in path.parts),       # Staging.
        ('publish', lambda src,dst,replace: replace),             # Already replaced.
        ('publish', lambda src,dst,replace: not replace),         # New path published.
    ]:
        failed = [False]
        with patch.object(module, name, interrupt(getattr(module,name), when)):
            try:
                module.apply(folder,payload)
            except OSError as exc:
                assert failed[0] and exc.errno == 28, exc
            else:
                raise AssertionError('missing injected failure')
        check_original()

    # A new file appearing after the preflight check must survive even if a
    # concurrent writer has produced exactly the same bytes as the update.
    publish = module.publish
    collision = []
    def conflict(src,dst,replace):
        if not replace and not collision:
            collision.append(dst)
            dst.write_bytes(src.read_bytes())
        publish(src,dst,replace)
    with patch.object(module, 'publish', conflict):
        try:
            module.apply(folder,payload)
        except FileExistsError:
            assert collision and collision[0].is_file()
        else:
            raise AssertionError('concurrent write overwritten')
    collision[0].unlink()
    check_original()
    print('PASS incomplete staging, failures after replacement/addition, race with extra file')


def test(base, full, patch_file):
    for path in ('public/biz322/voice/wasm/whisper-node.wasm', 'public/biz322/voice/local.bin', 'public/biz322/voice/local.bin.gz', 'public/biz322/voice/local.wasm',
                 'public/biz322/vendor/eng.traineddata.gz', 'public/biz322/print/DejaVuSans.ttf',
                 'native/android/web322/BusinessActivity.java'):
        assert build.update.editable(path), path
    for path in ('models/main.bin', 'public/biz322/voice/models/file.bin', 'private/file.js',
                 'public/biz322/data/note.js', 'public/biz322/vendor/keystore.bin', '.env',
                 'public/biz322/voice/credentials.json', 'public/biz322/voice/other.gguf'):
        assert not build.update.editable(path), path
    before = build.source(Path(base).read_bytes())
    after = build.source(Path(full).read_bytes())
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp).resolve()
        with ZipFile(base) as z:
            z.extractall(root)
        with ZipFile(patch_file) as z:
            z.extractall(root)
        folder = root/'Программа 32.1.1'
        (root/'Mango-Web-Agent').rename(folder)
        work = root/build.FOLDER
        payload = work/'payload.zip'
        source = work/'update.py'
        def run(*args, valid=True):
            result = subprocess.run([sys.executable,'-I','-B','-X','utf8',str(source),str(folder),*args],
                                    cwd=root,stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
            assert (result.returncode==0)==valid, result.stdout.decode('utf-8','replace')

        db = folder/'data/mango.sqlite'
        db.parent.mkdir()
        conn = sqlite3.connect(db)
        conn.execute('create table items (id text, result text)')
        conn.execute('insert into items values (?,?)', ('watch', '980 ₽'))
        conn.commit()
        conn.close()
        extra = {'data/mango.sqlite':db.read_bytes()}
        for name in ('models/local.gguf','.env','profile/config.json','settings.json','data/archive.zip','public/biz322/personal.txt'):
            path = folder/name
            path.parent.mkdir(exist_ok=True,parents=True)
            with path.open('xb') as stream:
                stream.write(b'private')
            extra[name]=b'private'
        external = root/'.mango-agent/Mango-00000000000000000000/mango.sqlite'
        external.parent.mkdir(parents=True)
        external.write_bytes(extra['data/mango.sqlite'])
        def verify(expected):
            names = {p.relative_to(folder).as_posix() for p in folder.rglob('*') if p.is_file()}
            assert names==expected.keys() | extra.keys()
            for name,data in (expected | extra).items():
                assert (folder/name).read_bytes()==data, name
            assert external.read_bytes()==extra['data/mango.sqlite']
            assert not (folder/'.mango-update-322-lock').exists()

        run('--check')
        saved = payload.read_bytes()
        payload.write_bytes(saved+b'x')
        run(valid=False)
        payload.write_bytes(saved)
        (folder/'app.py').write_bytes(b'custom')
        run(valid=False)
        assert (folder/'app.py').read_bytes()==b'custom'
        (folder/'app.py').write_bytes(before['app.py'])
        new = folder/'tools/webupdate322/update.py'
        new.parent.mkdir(parents=True,exist_ok=True)
        new.write_bytes(b'conflict')
        run(valid=False)
        assert new.read_bytes()==b'conflict'
        new.unlink()
        new.parent.rmdir()
        if os.name!='nt':
            (folder/'public').rename(root/'public')
            (folder/'public').symlink_to(root/'public',target_is_directory=True)
            run(valid=False)
            (folder/'public').unlink()
            (root/'public').rename(folder/'public')
            os.link(folder/'app.py', root/'hard')
            run(valid=False)
            (root/'hard').unlink()
            lock = folder/'.mango-update-322-lock'
            lock.mkdir()
            run(valid=False)
            lock.rmdir()
        assert not list(root.glob('Mango-32.1.1-backup-*'))
        verify(before)
        if os.name=='nt':
            env = dict(os.environ, MANGO322_NO_PAUSE='1')
            env['PATH']=str(Path(sys.executable).parent)+os.pathsep+os.environ.get('PATH','')
            subprocess.run(['cmd.exe','/d','/c','Update.cmd',str(folder)],cwd=work,
                           env=env,stdin=subprocess.DEVNULL,timeout=900,check=True)
        else:
            run()
        backup, = root.glob('Mango-32.1.1-backup-*')
        verify(after)
        assert not any((backup/n).exists() for n in extra)
        run(valid=False)
        changed = next(name for name in before if before[name]!=after[name])
        copy = backup/changed
        assert copy.read_bytes()==before[changed]
        copy.write_bytes(b'damaged')
        run('--restore',str(backup),valid=False)
        verify(after)
        copy.write_bytes(before[changed])
        run('--restore',str(backup),'--check')
        run('--restore',str(backup))
        verify(before)
        print(f'PASS {len(after)} files, metadata, SQLite, separate profile, extra files, corrupt input, restore')
        if os.name!='nt':
            # Exercised on Linux. Wine runs the real batch launcher above.
            spec=importlib.util.spec_from_file_location('packed_update',source)
            module=importlib.util.module_from_spec(spec)
            spec.loader.exec_module(module)
            fault_checks(module,folder,payload,lambda:verify(before))


if __name__=='__main__':
    test(*sys.argv[1:])
