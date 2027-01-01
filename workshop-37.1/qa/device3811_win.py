"""Offline Windows x64 test of the released Mango 38.1, 38.1.1 and r3 installers.

Use Windows Python 3.11+ with --installed-r2 or --installed (original 38.1 folder),
stock databases, or --source (workshop-37.1 at 45bc33c8 including dist-381).
The input is read-only. The test requires a new work directory of its own
and leaves synthetic files there for inspection. No personal profile is opened.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
from zipfile import ZipFile


INDEX_SHA = '6adff539e5f33aff6d1e3c36399ece56e3c7838a9f20877f784651c7966cebb0'
R2_INDEX_SHA = 'a2a01406f530a00045eadfb255490caf6ae8ce8aafed46c7bf83c17af3b1fba3'
R3_SHA = '63500afa2a6fdbc3da0ea075da6d3291ed21d2a85a4cacc0728b1a890033e1ca'
R2_MAIN = [
    '0b2182d229f46981ec8f535382222f7c9dfdd656b250ad47988b910a8d302365  ClamAV/database/main.cvd',
    'c030a2235e0ac8b53f95bc6f79563c2b3ddfdcf4fd1d722634578a79530898e2  ClamAV/database/main-63.cvd.sign',
]
OLD_SHA = 'b6795dfe0f128dbc5c4e7f8f5d567a3e3e6d6bf25f900be0546b1624e8605970'
FULL_SHA = 'fe00d7dc4f2900c489a3bb70276bb42940cd72e6a3eae01849dc6f8428874887'


def digest(path):
    with path.open('rb') as src:
        return hashlib.file_digest(src, 'sha256').hexdigest()


def historical_qa(name, data):
    # The 38.1 tag merged two QA-only changes after the ZIP was built.
    # Restore those two originals, then require the same hash as every other file.
    if name == 'qa/compute_tests.py':
        data = data.replace(b'import identity\n', b'')
        data = data[:data.index(b'class ProfileStorage(')] + data[data.index(b'class Service('):]
        data = data.replace(b"base=Path(temp.name).resolve()\n        home=base/'project'\n        home.mkdir()",
                            b"home=Path(temp.name).resolve()")
        data = data.replace(b"str(base/'user')", b"str(home/'user')")
    elif name == 'qa/test_model_download.py':
        data = data[:data.index(b'\n\nif __name__ == "__main__":')]
    return data


def restore(source, archive, old):
    with ZipFile(archive) as patch:
        prefix = 'Mango-38.1-Update/'
        files = json.loads(patch.read(prefix + 'manifest.json'))['files']
        for name, (kind, sha) in files.items():
            data = patch.read(prefix + 'payload/' + name) if kind == 'new' else (source / name).read_bytes()
            if hashlib.sha256(data).hexdigest() != sha:
                data = historical_qa(name, data)
            assert hashlib.sha256(data).hexdigest() == sha, name
            file = old / name
            file.parent.mkdir(parents=True, exist_ok=True)
            with file.open('xb') as out:
                out.write(data)
    print('PASS exact 38.1 baseline', len(files), flush=True)


def checked_file(source, name):
    path = source / name
    if path.resolve(strict=True) != path or not path.is_file():
        raise ValueError(f'Unexpected link or non-file in the installed copy: {name}')
    return path


def from_installation(source, old, *, r2=False):
    """Only the original programs may run. Do not copy personal projects or model files."""
    index = 'MANGO3811-SHA256.txt' if r2 else 'MANGO381-SHA256.txt'
    path = checked_file(source, index)
    if path.stat().st_size > 2 * 1024**2:
        raise ValueError('Unexpected size of the program index')
    raw = path.read_bytes()
    if hashlib.sha256(raw).hexdigest() != (R2_INDEX_SHA if r2 else INDEX_SHA):
        raise ValueError('Unexpected release index for the selected version')
    old.mkdir()
    (old / index).write_bytes(raw)
    (old / 'demo').mkdir()
    (old / 'GPU-Models').mkdir()
    count = 0
    lines = raw.decode('utf-8').splitlines()
    if r2:
        lines.extend(R2_MAIN)
    for line in lines:
        checksum, name = line.split('  ', 1)
        if name.startswith(('demo/', 'GPU-Models/')):
            continue
        data = checked_file(source, name).read_bytes()
        if hashlib.sha256(data).hexdigest() != checksum:
            raise ValueError(f'Expected an unmodified Mango file: {name}')
        dst = old / name
        dst.parent.mkdir(parents=True, exist_ok=True)
        with dst.open('xb') as out:
            out.write(data)
        count += 1
    print('PASS verified installation files (no project or models copied)', count, flush=True)


def prepare_workspace(source, work, installed):
    protected = [source, Path.home() / '.mango-workshop']
    if os.getenv('MANGO36_HOME'):
        protected.append(Path(os.environ['MANGO36_HOME']))
    marker = 'app/project373.txt'
    if installed and os.path.lexists(source / marker):
        link = checked_file(source, marker)
        if link.stat().st_size > 131072:
            raise ValueError('Unexpected project marker')
        project = Path(link.read_text(encoding='utf-8-sig').rstrip('\r\n'))
        if not project.is_absolute():
            raise ValueError('Expected an absolute project location')
        protected.append(project)
    if any(work.is_relative_to(path.resolve()) for path in protected):
        raise ValueError('Choose a separate work folder outside Mango, the project and the profile')
    if any((parent / 'runtime-win64/python.exe').is_file() and (parent / 'app/server.py').is_file()
           for parent in work.parents):
        raise ValueError('Never run inside an existing installation')
    # Refuse pre-existing paths, including empty directories and interrupted test runs.
    work.mkdir(parents=True)


def seed_project(root, old):
    project = root / 'Mango-37.9/demo'
    for name in ('Mango-37.9', 'Mango-38.0'):
        (root / name / 'app').mkdir(parents=True)
        (root / name / 'app/server.py').write_bytes(b'')
        (root / name / 'GPU-Models').mkdir()
    project.mkdir()
    (project / 'заметки.txt').write_text('Мои данные 38.1', encoding='utf-8')
    (old / 'app/project373.txt').write_text(str(project), encoding='utf-8')
    (old / 'GPU-Models/local.gguf').write_bytes(b'My test model reference')
    (root / 'Mango-38.0/GPU-Models/earlier.gguf').write_bytes(b'Additional model')
    (old / 'app/models375.json').write_text('["Mango-38.0"]', encoding='utf-8')


def snapshot(root):
    return {p.relative_to(root).as_posix(): digest(p) for p in root.rglob('*') if p.is_file()}


def require_files(root, expected):
    actual = snapshot(root)
    changed = sorted(k for k in actual.keys() | expected.keys() if actual.get(k) != expected.get(k))
    assert not changed, (root.name, changed[:10])
    print('PASS unchanged', root.name, len(expected), flush=True)


def acceptance(source, update, work, expected_sha, installed, next_update=None, next_sha=None, r2=False):
    if next_update and digest(next_update) != next_sha:
        raise ValueError('Unexpected follow-up ZIP')
    assert digest(update) == expected_sha, 'Unexpected full ZIP'
    prepare_workspace(source, work, installed)
    root = work / 'Тест Mango'
    root.mkdir()
    old, new = root / 'Mango-38.1', root / 'Mango-38.1.1'
    probe = root / 'probe.py'
    shutil.copyfile(Path(__file__).parent / 'fixtures3811win/profile.py', probe)
    env = dict(os.environ, MANGO3811_NO_PAUSE='1', MANGO36_HOME=str(root / 'testprofile'),
               MANGO_DEVICE_ONLY='1', TEMP=str(work), TMP=str(work))

    def probe_profile(version, operation):
        subprocess.run([version / 'runtime-win64/python.exe', '-I', '-B', '-X', 'utf8', probe, operation],
                       cwd=root, env=env, check=True, timeout=900)

    command = [Path(os.environ['SystemRoot']) / 'System32/cmd.exe', '/d', '/c',
               r'Mango-38.1.1-Update\Update-Mango-38.1.1.cmd', old.name]
    if r2:
        # Build a verified disposable r2 from the program files alone. Leave
        # the actual project path, private model files and existing profile out.
        from_installation(source, new, r2=True)
        (old / 'app').mkdir(parents=True)
        (old / 'app/server.py').write_bytes(b'')
        (old / 'GPU-Models').mkdir()
        seed_project(root, old)
        shutil.copyfile(old / 'app/project373.txt', new / 'app/project373.txt')
        (new / 'app/models375.json').write_text('["Mango-38.1", "Mango-38.0"]', encoding='utf-8')
        probe_profile(new, 'seed-r2')
        probe_profile(new, 'read')
        before = [old, root / 'Mango-37.9', root / 'Mango-38.0', root / 'testprofile']
        next_update = update
    else:
        if installed:
            from_installation(source, old)
        else:
            archive = source / 'dist-381/Mango-38.1-Update.zip'
            assert digest(archive) == OLD_SHA, 'Unexpected base ZIP'
            restore(source, archive, old)
        seed_project(root, old)
        with ZipFile(update) as package:
            manifest = json.loads(package.read('Mango-38.1.1-Update/manifest.json'))
            expected = {k: sha for k, (_, sha) in manifest['files'].items()}
            for path in package.namelist():
                if '/optional/' in path:
                    expected[path.split('/optional/')[1]] = hashlib.sha256(package.read(path)).hexdigest()
            package.extractall(root)

        probe_profile(old, 'seed')
        before = {path: snapshot(path) for path in (old, root / 'Mango-37.9', root / 'Mango-38.0', root / 'testprofile')}
        assert all(before.values())
        subprocess.run(command, cwd=root, env=env, check=True, timeout=900)
        for path, previous in before.items():
            require_files(path, previous)
        for name in ('app/project373.txt', 'app/models375.json'):
            expected[name] = digest(new / name)
        require_files(new, expected)
        probe_profile(new, 'read')
        for path, previous in before.items():
            require_files(path, previous)
        print('PASS Windows offline upgrade from Mango 38.1 to 38.1.1', flush=True)
        if not next_update:
            return
    # Only touch the isolated installation created above. Seed a file *after*
    # the first upgrade so a reset to 38.1 cannot pass the second comparison.
    probe_profile(new, 'add')
    (new / 'GPU-Models/added-in-3811.gguf').write_bytes(b'newer synthetic model')
    before = {path: snapshot(path) for path in [*before, new]}
    target = root / 'Mango-38.1.1-r3'
    fresh = root / 'r3'
    fresh.mkdir()
    with ZipFile(next_update) as package:
        manifest = json.loads(package.read('Mango-38.1.1-Update/manifest.json'))
        assert manifest['revision'] == 'r3'
        expected = {k: sha for k, (_, sha) in manifest['files'].items()}
        for path in package.namelist():
            if '/optional/' in path:
                expected[path.split('/optional/')[1]] = hashlib.sha256(package.read(path)).hexdigest()
        package.extractall(fresh)
    # Use the real CMD from a separate unpacked directory, like a download.
    cmd = [*command[:3], r'r3\Mango-38.1.1-Update\Update-Mango-38.1.1.cmd', new.name]
    subprocess.run(cmd, cwd=root, env=env, check=True, timeout=900)
    for name in ('app/project373.txt', 'app/models375.json'):
        expected[name] = digest(target / name)
    require_files(target, expected)
    probe_profile(target, 'read-r3')
    # A second click must fail without overwriting either copy.
    after = snapshot(target)
    assert subprocess.run(cmd, cwd=root, env=env, timeout=90).returncode != 0
    require_files(target, after)
    for path, previous in before.items():
        require_files(path, previous)
    print('PASS Windows 38.1.1 to r3, verified previous data and repeat-install refusal', flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    base = parser.add_mutually_exclusive_group(required=True)
    base.add_argument('--source', type=Path)
    base.add_argument('--installed', type=Path)
    base.add_argument('--installed-r2', type=Path, help='Unmodified full r2 installation, read-only')
    parser.add_argument('--update', type=Path, required=True)
    parser.add_argument('--work', type=Path, required=True)
    parser.add_argument('--sha256', default=FULL_SHA, help='Trusted digest of a candidate full ZIP')
    parser.add_argument('--next-update', type=Path, help='Full r3 ZIP to install after testing 38.1.1')
    parser.add_argument('--next-sha256', help='Expected SHA-256 for the full r3 ZIP')
    args = parser.parse_args()
    if args.installed_r2:
        if args.next_update or args.next_sha256 or args.sha256 not in (FULL_SHA, R3_SHA):
            parser.error('--installed-r2 uses the released r3 ZIP as --update')
        args.sha256 = R3_SHA
    if bool(args.next_update) != bool(args.next_sha256):
        parser.error('--next-update and --next-sha256 must be used together')
    if len(args.sha256) != 64 or any(c not in '0123456789abcdef' for c in args.sha256.lower()):
        parser.error('--sha256 must contain 64 hex digits')
    if sys.platform != 'win32' or not __debug__:
        parser.error('Use Windows Python 3.11+ without -O')
    acceptance((args.installed_r2 or args.installed or args.source).resolve(strict=True), args.update.resolve(strict=True),
               args.work.resolve(), args.sha256.lower(), bool(args.installed or args.installed_r2), args.next_update,
               args.next_sha256.lower() if args.next_sha256 else None, r2=bool(args.installed_r2))
