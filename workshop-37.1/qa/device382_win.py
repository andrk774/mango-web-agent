"""Windows x64 acceptance test. Use a new work folder and Python 3.11+.

Select --source (workshop-37.1 at bdd3148, with unmodified Git line endings)
and --r3 (the official full ZIP), or --installed-r3 (a stock installation).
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
from device3811_win import (R2_MAIN, R3_SHA, checked_file, digest, prepare_workspace,
                            require_files, seed_project, snapshot)

R3_INDEX = 'MANGO3811-SHA256.txt'
R3_INDEX_SHA = '3dec2bfd65a82fabfbb6e7776ec52c502258f7bb2345fd99312dc70858538cf7'
R3_ROOT = 'Mango-38.1.1-Update/'
PREFIX = 'Mango-38.2-Update/'


def restore(source, old, r3=None):
    """Reconstruct the exact r3 components, ignoring any personal files."""
    if r3 is not None and digest(r3) != R3_SHA:
        raise ValueError('Expected the released full 38.1.1 r3 kit')
    old.mkdir()
    (old / 'demo').mkdir()
    (old / 'GPU-Models').mkdir()

    def add(name, data, expected):
        if hashlib.sha256(data).hexdigest() != expected:
            raise ValueError(f'Unexpected r3 program file: {name}')
        target = old / name
        target.parent.mkdir(parents=True, exist_ok=True)
        with target.open('xb') as file:
            file.write(data)

    if r3 is not None:
        with ZipFile(r3) as kit:
            files = json.loads(kit.read(R3_ROOT + 'manifest.json'))['files']
            for name, (kind, expected) in files.items():
                data = (kit.read(R3_ROOT + 'payload/' + name) if kind == 'new' else
                        checked_file(source, name).read_bytes())
                add(name, data, expected)
            for row in R2_MAIN:
                expected, name = row.split('  ', 1)
                add(name, kit.read(R3_ROOT + 'optional/' + name), expected)
    else:
        index = checked_file(source, R3_INDEX)
        if index.stat().st_size > 2 * 1024**2:
            raise ValueError('Unexpected size of r3 index')
        raw = index.read_bytes()
        add(R3_INDEX, raw, R3_INDEX_SHA)
        for row in raw.decode('utf-8').splitlines() + R2_MAIN:
            expected, name = row.split('  ', 1)
            if not name.startswith(('demo/', 'GPU-Models/')):
                add(name, checked_file(source, name).read_bytes(), expected)

    if digest(old / R3_INDEX) != R3_INDEX_SHA:
        raise ValueError('Unexpected r3 index')
    print('PASS reconstructed 38.1.1 r3 with all three databases', flush=True)


def acceptance(source, r3, update, expected_sha, work):
    if digest(update) != expected_sha:
        raise ValueError('Unexpected 38.2 update ZIP')
    prepare_workspace(source, work, r3 is None)
    root = work / 'Тест Mango'
    root.mkdir()
    old, new = root / 'Mango-38.1.1-r3', root / 'Mango-38.2'
    restore(source, old, r3)
    seed_project(root, old)
    probe = root / 'probe.py'
    shutil.copyfile(Path(__file__).parent / 'fixtures382win/profile.py', probe)
    profile = root / 'testprofile'
    env = dict(os.environ, MANGO382_NO_PAUSE='1', MANGO_DEVICE_ONLY='1',
               MANGO36_HOME=str(profile), TMP=str(work), TEMP=str(work))

    def run(version, operation):
        subprocess.run([version / 'runtime-win64/python.exe', '-I', '-B', '-X', 'utf8', probe, operation],
                       cwd=root, env=env, check=True, timeout=900)

    with ZipFile(update) as package:
        manifest = json.loads(package.read(PREFIX + 'manifest.json'))
        assert manifest['version'] == '38.2' and manifest['previous'] == '38.1.1 r3'
        expected = {k: sha for k, (_, sha) in manifest['files'].items()}
        assert all(manifest['files'][k][0] == 'new' for k in expected if k.startswith('ClamAV/'))
        assert all(expected[name] == sha for sha, name in (row.split('  ', 1) for row in R2_MAIN))
        package.extractall(root)

    run(old, 'seed')
    before = {p: snapshot(p) for p in (old, root / 'Mango-37.9', root / 'Mango-38.0', profile)}
    assert all(before.values())
    cmd = [Path(os.environ['SystemRoot']) / 'System32/cmd.exe', '/d', '/c',
           r'Mango-38.2-Update\Update-Mango-38.2.cmd', old.name]
    subprocess.run(cmd, cwd=root, env=env, check=True, timeout=900)
    for path, records in before.items():
        require_files(path, records)
    expected['app/project373.txt'] = before[old]['app/project373.txt']
    expected['app/models375.json'] = digest(new / 'app/models375.json')
    require_files(new, expected)
    run(new, 'save')
    # Restart the embedded Python and server, then read the exact media and document back.
    run(new, 'reopen')
    for path, records in before.items():
        actual = {k: v for k, v in snapshot(path).items() if 'video382' not in Path(k).parts}
        assert actual == records, ('pre-existing data changed', path.name)
    assert list(profile.rglob('video382/project.json')), 'Missing user video draft'

    after = {path: snapshot(path) for path in (*before, new)}
    assert subprocess.run(cmd, cwd=root, env=env, timeout=90).returncode != 0
    for path, records in after.items():
        require_files(path, records)
    assert not list(root.glob('.mango-382-*'))
    print('PASS 38.1.1 r3 to 38.2, previous data, draft after restart and repeat-install refusal', flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    base = parser.add_mutually_exclusive_group(required=True)
    base.add_argument('--source', type=Path)
    base.add_argument('--installed-r3', type=Path)
    parser.add_argument('--r3', type=Path)
    parser.add_argument('--update', type=Path, required=True)
    parser.add_argument('--sha256', required=True, help='Trusted SHA-256 of Mango-38.2-Update-Full.zip')
    parser.add_argument('--work', type=Path, required=True)
    args = parser.parse_args()
    if bool(args.source) != bool(args.r3):
        parser.error('--source and --r3 must be used together')
    if sys.platform != 'win32' or not __debug__ or sys.version_info < (3, 11):
        parser.error('Use Windows Python 3.11+ without -O')
    acceptance((args.source or args.installed_r3).resolve(strict=True),
               args.r3.resolve(strict=True) if args.r3 else None,
               args.update.resolve(strict=True), args.sha256.lower(), args.work.resolve())
