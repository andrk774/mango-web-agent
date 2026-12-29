"""Offline in-place update of the stock Web Agent 32 source package."""
import argparse
import hashlib
import io
import json
import os
from pathlib import Path
import re
import stat
import sys
import tempfile
from zipfile import ZipFile, BadZipFile


# build.py embeds the digest of the specific package in the distributed script.
EXPECTED = 'BUILD_TIME_SHA256'
METADATA = {'SHA256SUMS', 'RELEASE-INPUTS.json'}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def digest(content):
    return hashlib.sha256(content).hexdigest()


def names(items):
    seen = set()
    for name in items:
        parts = name.split('/')
        require(re.fullmatch(r'[-./a-zA-Z0-9_+@() ]+', name)
                and all(x and not x.endswith((' ', '.')) and
                        not re.fullmatch(r'(con|prn|aux|nul|com[0-9]|lpt[0-9])', x.split('.')[0], re.I)
                        for x in parts)
                and name.casefold() not in seen, 'Неподходящее или повторное имя файла.')
        seen.add(name.casefold())


def editable(name):
    return (name in METADATA or name == 'editor/Mango-Code-7.0.0.vsix'
            or bool(re.fullmatch(r'[a-zA-Z0-9_][a-zA-Z0-9_.-]*\.(?:md|py)',name))
            or bool(re.fullmatch(r'(?:tests|public|vendor/readability|mobile26|tools/webupdate321)/'
                                 r'[a-zA-Z0-9_.-]+\.(?:js|html|css|json|md|py|cmd|txt)',name)))


def check_path(p, folder=False, *, optional=False):
    # Inspect every parent before touching its descendants. Never resolve
    # symlinks, NTFS junctions or other reparse points into a target path.
    for node in (*reversed(p.parents), p):
        try:
            info = node.lstat()
        except FileNotFoundError:
            if optional:
                return False
            raise
        check_dir = node != p or folder
        valid = stat.S_ISDIR(info.st_mode) if check_dir else stat.S_ISREG(info.st_mode) and info.st_nlink == 1
        require(valid and not (getattr(info, 'st_file_attributes', 0) & stat.FILE_ATTRIBUTE_REPARSE_POINT),
                f'Неподходящий файл, каталог или ссылка — {node}')
    return True


def verify(path, expected):
    exists = check_path(path, optional=expected is None)
    if expected is None:
        require(not exists, f'Уже существует — {path}')
    else:
        with path.open('rb') as stream:
            h = hashlib.sha256()
            for chunk in iter(lambda: stream.read(1024*1024), b''):
                h.update(chunk)
        require(h.hexdigest() == expected, f'Файл изменён — {path}')


def write(path, data, old_hash):
    check_path(path.parent, True)
    if old_hash is None:
        with path.open('xb') as out:
            out.write(data)
        return
    temp = None
    try:
        with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as out:
            temp = Path(out.name)
            out.write(data)
        verify(path, old_hash)
        temp.chmod(stat.S_IMODE(path.stat().st_mode) & 0o777)
        os.replace(temp, path)
    finally:
        if temp is not None:
            temp.unlink(missing_ok=True)


def apply(folder, package, check=False):
    require(EXPECTED != 'BUILD_TIME_SHA256', 'Нужен установщик из ZIP обновления.')
    root = Path(folder).absolute()
    require('..' not in root.parts and root != root.parent, 'Укажите каталог программы без переходов вверх.')
    check_path(root, True)
    package = Path(package).absolute()
    check_path(package)
    require(package.stat().st_size <= 16*1024*1024, 'Превышен размер пакета.')
    raw = package.read_bytes()
    require(digest(raw) == EXPECTED, 'Содержимое пакета не совпадает с контрольной суммой.')
    with ZipFile(io.BytesIO(raw)) as z:
        names(z.namelist())
        old, new = json.loads(z.read('manifest.json'))
        names(set(old) | set(new))
        diff = sorted(name for name in old.keys() | new.keys() if old.get(name) != new.get(name))
        require(old.keys() - new.keys() <= METADATA and all(map(editable, diff)),
                'Обновление затрагивает неподдерживаемый файл.')
        changed = {n: z.read('files/'+n) for n in diff if n in new}
        require(all(digest(b) == new[n] for n,b in changed.items()), 'Ошибка проверки файлов.')
    require(not package.is_relative_to(root), 'Распакуйте обновление отдельно от программы.')
    for name, sha in old.items():
        verify(root/name, sha)
    for name in new.keys()-old.keys():
        verify(root/name, None)
    if check:
        print(f'Проверены файлы версии 32 — {len(old)}. Изменений не внесено.')
        return
    backup = Path(tempfile.mkdtemp(prefix='Mango-32-backup-', dir=root.parent))
    print('Резервная копия кода —', backup, flush=True)
    for name in diff:
        if name in old:
            source = root/name
            verify(source, old[name])
            target = backup/name
            target.parent.mkdir(exist_ok=True, parents=True)
            write(target, source.read_bytes(), None)
            verify(target, old[name])
    # Preserve unchanged resources and arbitrary extra files in place.
    done = []
    try:
        for name in diff:
            target = root/name
            verify(target, old.get(name))
            if name in new:
                target.parent.mkdir(exist_ok=True, parents=True)
                write(target, changed[name], old.get(name))
            else:  # Only obsolete, byte-verified original release manifests.
                target.unlink()
            done.append(name)
        for name, sha in new.items():
            verify(root/name, sha)
    except BaseException:
        for name in reversed(done):
            target = root/name
            try:
                verify(target, new.get(name))
                if name in old:
                    verify(backup/name, old[name])
                    write(target, (backup/name).read_bytes(), new.get(name))
                else:
                    target.unlink()
            except (OSError, ValueError):
                print('Проверьте восстановление вручную —', name, file=sys.stderr)
        raise
    print(f'Mango Web Agent 32.1 готов. Проверено файлов — {len(new)}.')
    return backup


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('folder')
    cli.add_argument('--check',action='store_true')
    args = cli.parse_args()
    try:
        apply(args.folder, Path(__file__).with_name('payload.zip'), args.check)
    except (ValueError, OSError, BadZipFile) as err:
        sys.exit(f'Обновление остановлено. {err}')
