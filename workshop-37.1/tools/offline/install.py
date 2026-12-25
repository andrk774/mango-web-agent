"""Install the 37.2 update beside Mango 37.1. Never modify the source tree."""
import hashlib
import json
import shutil
import sys
import tempfile
from pathlib import Path


def digest(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def safe(root, name):
    if Path(name).is_absolute() or ':' in name or '\\' in name:
        raise ValueError('Неподходящий путь · '+name)
    path = root/name
    if (not path.is_relative_to(root) or path.resolve() != path or
            '..' in Path(name).parts or path.is_symlink()):
        raise ValueError('Неподходящий путь · ' + name)
    return path


def install(source, original):
    original = original.resolve(strict=True)
    source = source.resolve(strict=True)
    dest = original.parent/'Mango-37.2'
    if dest.exists() or dest.is_symlink():
        raise ValueError('Папка уже существует · ' + str(dest))
    manifest = json.loads((source/'manifest.json').read_bytes())
    for name in ('runtime-win64/python.exe', 'runtime-win64/python313.dll', 'Start-GPU.cmd',
                 'Start-Mango-37.1.cmd', 'Forma.html', 'app/library371.py'):
        if not safe(original, name).is_file():
            raise ValueError('Нужна распакованная Mango 37.1 R2 · ' + name)
    version = 'compute' if safe(original, 'app/compute.py').is_file() else 'physics' if safe(original, 'app/physics.html').is_file() else 'r2'
    for name, entry in manifest['changed'].items():
        old = safe(original, name)
        if entry[version] is None:
            if old.exists():
                raise ValueError('Файл уже существует · ' + name)
        elif not old.is_file() and name.startswith(('qa/','Source/')):
            pass
        elif not old.is_file() or digest(old) != entry[version]:
            raise ValueError('Другая версия или есть местные изменения · ' + name)
        if digest(safe(source, name)) != entry['new']:
            raise ValueError('Повреждено обновление · ' + name)
    with tempfile.TemporaryDirectory(prefix='Mango-setup-', dir=original.parent) as tmp:
        work = Path(tmp).resolve()/'Mango'
        work.mkdir()
        for name in manifest['unchanged']:
            old = safe(original, name)
            if not old.is_file():
                if name.startswith(('qa/', 'Source/', 'examples/', 'dist-r2/')) or name == 'README.md':
                    continue
                raise ValueError('В установке отсутствует файл · ' + name)
            target = safe(work, name)
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(old, target)
        for name, entry in manifest['changed'].items():
            target = safe(work, name)
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(safe(source, name), target)
            if digest(target) != entry['new']:
                raise ValueError('Ошибка записи · ' + name)
            if target.suffix == '.py':
                compile(target.read_bytes(), str(target), 'exec')
        if dest.exists() or dest.is_symlink():
            raise ValueError('Папка назначения уже занята')
        work.rename(dest)
    return dest


if __name__=='__main__':
    try:
        print('Готово ·', install(Path(__file__).parent, Path(sys.argv[1])))
        print('Откройте Start-Mango-37.2.cmd в новой папке.')
    except Exception as exc:
        print('Установка остановлена. Исходная папка сохранена.', exc)
        sys.exit(1)
