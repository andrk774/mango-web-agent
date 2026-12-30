"""Offline update and rollback for original Mango Web Agent 32.1.1 source folders."""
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


# build.py pins the exact payload in the installer distributed in the update ZIP.
EXPECTED = 'BUILD_TIME_SHA256'
BASE_TREE = '00824e07576daee304e9928f1fb887b07001f8decaeebeea5ec58defe98716ec'
MAX_SIZE = 160 * 1024 * 1024
LOCK = '.mango-update-322-lock'
RECEIPT = 'update-322.json'
SOURCES = {'academy','assets','control28','desk20','device19','editor','examples','java92','lab93',
           'live18','memory17','mobile26','mobile91','native','pcmanager','pets','practice10',
           'public','shortcuts94','tests','tools','unity','vendor','viewer9','youtube','youtube-panel'}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def digest(content):
    return hashlib.sha256(content).hexdigest()


def encode(obj):
    return json.dumps(obj, sort_keys=True, separators=(',', ':')).encode('ascii')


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
    if name == 'assets/DejaVuSans.ttf':
        return True
    parts = name.split('/')
    if len(parts) > 1 and parts[0] not in SOURCES:
        return False
    if any(p.startswith('.') or p.lower() in {'data','models','profiles','secrets','work','__pycache__'}
           for p in parts):
        return False
    if parts[-1].lower() in {'local.properties','settings.json','config.json','credentials.json'}:
        return False
    # Keep the new binary formats confined to built-in, versioned assets.
    # No generic .bin, model, font or archive paths are eligible.
    if name == 'public/biz322/print/DejaVuSans.ttf':
        return True
    if re.fullmatch(r'public/biz322/(?:vendor|print|voice)/(?:[a-zA-Z0-9_-]+/)*'
                    r'(?:LICENSE(?:[._-][a-zA-Z0-9_-]+)?|NOTICE|COPYING)', name):
        return True
    if re.fullmatch(r'public/biz322/vendor/(?:[a-zA-Z0-9_-]+/)*'
                    r'[a-zA-Z0-9_-][a-zA-Z0-9_.-]*\.(?:bcmap|pfb|ttf|wasm|traineddata\.gz|js\.map)', name):
        return True
    if re.fullmatch(r'public/biz322/voice/(?:wasm/)?[a-zA-Z0-9_-][a-zA-Z0-9_.-]*\.(?:wasm|bin|gz|ttf)', name):
        return True
    return bool(re.fullmatch(
        r'.+\.(?:py|md|txt|cmd|bat|ps1|sh|html|js|css|mjs|cjs|json|webmanifest|png|svg|kt|kts|xml|'
        r'java|gradle|properties|cs|csproj|resx|go|swift|service|ts|lua)', name))


def changes(old, new):
    require(digest(encode(old)) == BASE_TREE, 'Неизвестная исходная поставка.')
    require(isinstance(new, dict) and old.keys() <= new.keys(), 'Удаление файлов не поддерживается.')
    names(new)
    require(all(isinstance(v, str) and re.fullmatch('[0-9a-f]{64}', v) for v in new.values()),
            'Повреждён список контрольных сумм.')
    diff = sorted(n for n in new if old.get(n) != new[n])
    require(diff, 'Нет изменений.')
    for name in diff:
        require(editable(name), 'Неподдерживаемый файл — '+name)
    return diff


def check_path(p, folder=False, *, optional=False, checked=None):
    # Never resolve through a symbolic link, NTFS junction or reparse point.
    # Cache directory checks only within a read-only pass. Recheck before writing.
    for node in (*reversed(p.parents), p):
        if checked is not None and node != p and node in checked:
            continue
        try:
            info = node.lstat()
        except FileNotFoundError:
            if optional:
                return False
            raise
        directory = node != p or folder
        valid = stat.S_ISDIR(info.st_mode) if directory else stat.S_ISREG(info.st_mode) and info.st_nlink == 1
        require(valid and not (getattr(info, 'st_file_attributes', 0) & stat.FILE_ATTRIBUTE_REPARSE_POINT),
                f'Неподходящий файл, каталог или ссылка — {node}')
        if directory and checked is not None:
            checked.add(node)
    return True


def verify(path, expected, checked=None):
    exists = check_path(path, optional=expected is None, checked=checked)
    if expected is None:
        require(not exists, f'Уже существует — {path}')
    else:
        with path.open('rb') as stream:
            h = hashlib.sha256()
            for chunk in iter(lambda: stream.read(1024*1024), b''):
                h.update(chunk)
        require(h.hexdigest() == expected, f'Файл изменён — {path}')


def verify_tree(root, expected, absent):
    checked = set()
    for name, sha in expected.items():
        verify(root/name, sha, checked)
    for name in absent:
        verify(root/name, None, checked)


def load(package):
    require(EXPECTED != 'BUILD_TIME_SHA256', 'Нужен установщик из ZIP обновления.')
    check_path(package)
    require(package.stat().st_size <= MAX_SIZE, 'Слишком большой пакет.')
    raw = package.read_bytes()
    require(digest(raw) == EXPECTED, 'Контрольная сумма пакета не совпадает.')
    with ZipFile(io.BytesIO(raw)) as z:
        names(z.namelist())
        require(sum(f.file_size for f in z.infolist()) <= MAX_SIZE, 'Слишком большой объём изменений.')
        old, new = json.loads(z.read('manifest.json'))
        diff = changes(old, new)
        require(set(z.namelist()) == {'manifest.json', *('files/'+n for n in diff)},
                'Неполный или избыточный набор файлов.')
        payload = {n: z.read('files/'+n) for n in diff}
        require(all(digest(b) == new[n] for n,b in payload.items()), 'Повреждён файл обновления.')
    return old, new, diff, payload


def write(path, data, expected, mode=0o600):
    # Only write into a fresh, private backup or staging directory.
    path.parent.mkdir(parents=True, exist_ok=True)
    check_path(path.parent, True)
    with path.open('xb') as stream:
        if stream.write(data) != len(data):
            raise OSError('Не удалось записать файл целиком.')
        stream.flush()
        os.fsync(stream.fileno())
    path.chmod(mode)
    verify(path, expected)


def publish(source, target, replace):
    if replace:
        os.replace(source, target)
    elif os.name == 'nt':
        os.rename(source, target)  # Windows refuses a conflicting destination.
    else:
        # Do not overwrite an extra user file created since the preflight check.
        os.link(source, target)
        source.unlink()


def rollback(root, attempted, before, after, stage, created):
    errors = []
    for name in reversed(attempted):
        path = root/name
        prepared = stage/'next'/name
        try:
            if name not in after:
                if not (stage/'retired'/name).exists():
                    continue
            elif prepared.exists():
                # A failed rename has not touched the target. A link may
                # have succeeded just before its staging name was removed.
                if name in before or not path.exists() or not prepared.samefile(path):
                    continue
                prepared.unlink()
            verify(path, after.get(name))
            if name in before:
                verify(stage/'undo'/name, before[name])
                publish(stage/'undo'/name, path, name in after)
            else:
                os.rename(path, stage/'retired'/name)
            verify(path, before.get(name))
        except (ValueError, OSError):
            errors.append(name)
    for folder in reversed(created):
        try:
            folder.rmdir()  # Only newly created, still-empty folders.
        except OSError:
            pass
    if errors:
        raise OSError('Неполное восстановление. Сохраните резервную копию. Проверьте файлы — '+', '.join(errors))


def transact(root, before, after, diff, payload, restoring):
    prefix = 'Mango-32.2-before-restore-' if restoring else 'Mango-32.1.1-backup-'
    backup = Path(tempfile.mkdtemp(prefix=prefix, dir=root.parent))
    print('Резервная копия кода —', backup, flush=True)
    with tempfile.TemporaryDirectory(dir=backup) as tmp:
        stage = Path(tmp)
        # Finish all data writes before the first rename. Rollback does not
        # need to allocate space for another copy of the original files.
        for name in diff:
            path = root/name
            mode = 0o600
            if name in before:
                verify(path, before[name])
                data = path.read_bytes()
                mode = stat.S_IMODE(path.stat().st_mode) & 0o777
                write(backup/name, data, before[name], mode)
                write(stage/'undo'/name, data, before[name], mode)
            if name in after:
                write(stage/'next'/name, payload[name], after[name], mode)
            (stage/'retired'/name).parent.mkdir(parents=True, exist_ok=True)
        if not restoring:
            receipt = encode([root.name, EXPECTED])
            write(backup/RECEIPT, receipt, digest(receipt))
        attempted, created = [], []
        try:
            for name in diff:
                path = root/name
                verify(path, before.get(name))
                for directory in reversed(path.relative_to(root).parents):
                    parent = root/directory
                    if not parent.exists():
                        parent.mkdir()
                        created.append(parent)
                check_path(path.parent, True)
                attempted.append(name)
                if name in after:
                    publish(stage/'next'/name, path, name in before)
                else:
                    # Explicit restore only. Preserve the exact 32.2 file
                    # in the new backup rather than deleting arbitrary files.
                    os.rename(path, stage/'retired'/name)
            verify_tree(root, after, before.keys()-after.keys())
        except BaseException:
            rollback(root, attempted, before, after, stage, created)
            raise
    return backup


def apply(folder, package, check=False, restore=None):
    root = Path(folder).absolute()
    require('..' not in root.parts and root != root.parent, 'Проверьте путь к программе.')
    check_path(root, True)
    package = Path(package).absolute()
    require(not package.is_relative_to(root), 'Распакуйте обновление отдельно от программы.')
    old, new, diff, payload = load(package)
    if restore:
        src = Path(restore).absolute()
        require(src.parent == root.parent and src != root and src.name.startswith('Mango-32.1.1-backup-'),
                'Укажите соседнюю папку резервной копии версии 32.1.1.')
        verify(src/RECEIPT, digest(encode([root.name, EXPECTED])))
        payload = {}
        for name in diff:
            if name in old:
                verify(src/name, old[name])
                payload[name] = (src/name).read_bytes()
        old, new = new, old
    verify_tree(root, old, new.keys()-old.keys())
    if check:
        print(f'Проверено штатных файлов — {len(old)}. Изменений не внесено.')
        return
    lock = root/LOCK
    try:
        lock.mkdir()
    except FileExistsError:
        raise ValueError('Обновление уже запущено или прервано. Смотрите README-RU.md.') from None
    try:
        backup = transact(root, old, new, diff, payload, bool(restore))
    finally:
        lock.rmdir()
    print('Восстановлен код 32.1.1.' if restore else 'Mango Web Agent 32.2 готов.',
          f'Проверено файлов — {len(new)}.')
    return backup


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('folder')
    cli.add_argument('--check', action='store_true')
    cli.add_argument('--restore', metavar='BACKUP')
    args = cli.parse_args()
    try:
        apply(args.folder, Path(__file__).with_name('payload.zip'), args.check, args.restore)
    except (ValueError, OSError, BadZipFile, KeyError) as err:
        sys.exit(f'Операция остановлена. {err}')
