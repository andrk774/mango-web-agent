"""Windows x64 acceptance test. Use a new work folder and Python 3.11+.

Select --source (workshop-37.1 at 41a6220, with unmodified Git line endings)
and --base (the official full ZIP), or --installed-base (a stock installation).
Only verified program files are copied. All profile and project data are synthetic.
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

sys.path.insert(0, str(Path(__file__).resolve().parent))
from device3811_win import (R2_MAIN, checked_file, digest, prepare_workspace,
                            require_files, seed_project, snapshot)

BASE_SHA = '5b0ff501ca52250332ad06504cf6b67c91daf69885bd08786296ae9c4a0a77f2'
BASE_INDEX = 'MANGO382-SHA256.txt'
BASE_INDEX_SHA = 'bdb2110211e2d9a13df07f3fb0b69433e79d6a7cf86c5bff5dcbaec7cb3c43bc'
BASE_ROOT = 'Mango-38.2-Update/'
PREFIX = 'Mango-38.2.1-Update/'


def restore(source, old, base=None):
    """Reconstruct the exact 38.2 components, ignoring any personal files."""
    if base is not None and digest(base) != BASE_SHA:
        raise ValueError('Expected the released full 38.2 kit')
    old.mkdir()
    (old / 'demo').mkdir()
    (old / 'GPU-Models').mkdir()

    def add(name, data, expected):
        if hashlib.sha256(data).hexdigest() != expected:
            raise ValueError(f'Unexpected base program file: {name}')
        target = old / name
        target.parent.mkdir(parents=True, exist_ok=True)
        with target.open('xb') as file:
            file.write(data)

    if base is not None:
        with ZipFile(base) as kit:
            files = json.loads(kit.read(BASE_ROOT + 'manifest.json'))['files']
            for name, (kind, expected) in files.items():
                data = (kit.read(BASE_ROOT + 'payload/' + name) if kind == 'new' else
                        checked_file(source, name).read_bytes())
                add(name, data, expected)
    else:
        index = checked_file(source, BASE_INDEX)
        if index.stat().st_size > 2 * 1024**2:
            raise ValueError('Unexpected size of base index')
        raw = index.read_bytes()
        add(BASE_INDEX, raw, BASE_INDEX_SHA)
        for row in raw.decode('utf-8').splitlines():
            expected, name = row.split('  ', 1)
            if not name.startswith(('demo/', 'GPU-Models/')):
                add(name, checked_file(source, name).read_bytes(), expected)

    if digest(old / BASE_INDEX) != BASE_INDEX_SHA:
        raise ValueError('Unexpected base index')
    print('PASS reconstructed 38.2 with all three databases', flush=True)


def acceptance(source, base, update, expected_sha, work):
    if digest(update) != expected_sha:
        raise ValueError('Unexpected 38.2.1 update ZIP')
    prepare_workspace(source, work, base is None)
    root = work / 'Тест Mango'
    root.mkdir()
    old, new = root / 'Mango-38.2', root / 'Mango-38.2.1'
    restore(source, old, base)
    seed_project(root, old)
    probe = root / 'probe.py'
    shutil.copyfile(Path(__file__).parent / 'fixtures3821win/profile.py', probe)
    profile = root / 'testprofile'
    env = dict(os.environ, MANGO3821_NO_PAUSE='1', MANGO_DEVICE_ONLY='1',
               MANGO36_HOME=str(profile), TMP=str(work), TEMP=str(work))

    def run(version, operation):
        subprocess.run([version / 'runtime-win64/python.exe', '-I', '-B', '-X', 'utf8', probe, operation],
                       cwd=root, env=env, check=True, timeout=900)

    with ZipFile(update) as package:
        manifest = json.loads(package.read(PREFIX + 'manifest.json'))
        assert manifest['version'] == '38.2.1' and manifest['previous'] == '38.2'
        expected = {k: sha for k, (_, sha) in manifest['files'].items()}
        assert all(manifest['files'][k][0] == 'new' for k in expected if k.startswith('ClamAV/'))
        assert all(expected[name] == sha for sha, name in (row.split('  ', 1) for row in R2_MAIN))
        package.extractall(root)

    run(old, 'seed')
    assert len(list(profile.rglob('video382/project.json'))) == 1
    before = {p: snapshot(p) for p in (old, root / 'Mango-37.9', root / 'Mango-38.0', profile)}
    assert all(before.values())
    cmd = [Path(os.environ['SystemRoot']) / 'System32/cmd.exe', '/d', '/c',
           r'Mango-38.2.1-Update\Update-Mango-38.2.1.cmd', old.name]
    subprocess.run(cmd, cwd=root, env=env, check=True, timeout=900)
    for path, records in before.items():
        require_files(path, records)
    expected['app/project373.txt'] = before[old]['app/project373.txt']
    expected['app/models375.json'] = digest(new / 'app/models375.json')
    require_files(new, expected)
    run(new, 'read')
    for path, records in before.items():
        require_files(path, records)
    run(new, 'edit')
    # Restart the embedded Python and server, then read the exact media and document back.
    run(new, 'reopen')
    for path, records in before.items():
        actual = snapshot(path)
        for name, digest_before in records.items():
            if path != profile or not name.endswith('video382/project.json'):
                assert actual.get(name) == digest_before, ('pre-existing data changed', name)
    assert list(profile.rglob('video382/project.json')), 'Missing user video draft'

    after = {path: snapshot(path) for path in (*before, new)}
    assert subprocess.run(cmd, cwd=root, env=env, timeout=90).returncode != 0
    for path, records in after.items():
        require_files(path, records)
    assert not list(root.glob('.mango-382-*'))
    print('PASS 38.2 to 38.2.1, previous data, draft after restart and repeat-install refusal', flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    base = parser.add_mutually_exclusive_group(required=True)
    base.add_argument('--source', type=Path)
    base.add_argument('--installed-base', type=Path)
    parser.add_argument('--base', type=Path)
    parser.add_argument('--update', type=Path, required=True)
    parser.add_argument('--sha256', required=True, help='Trusted SHA-256 of Mango-38.2.1-Update-Full.zip')
    parser.add_argument('--work', type=Path, required=True)
    args = parser.parse_args()
    if bool(args.source) != bool(args.base):
        parser.error('--source and --base must be used together')
    if sys.platform != 'win32' or not __debug__ or sys.version_info < (3, 11):
        parser.error('Use Windows Python 3.11+ without -O')
    acceptance((args.source or args.installed_base).resolve(strict=True),
               args.base.resolve(strict=True) if args.base else None,
               args.update.resolve(strict=True), args.sha256.lower(), args.work.resolve())
