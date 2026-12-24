"""Private hand-off folder. The separate CloudBox client owns the OIDC session."""
import os
import re
import tempfile
from pathlib import Path
from net import Problem


def configured():
    return bool(os.environ.get('MANGO_ECOSYSTEM_DIR'))


def folder():
    root = Path(os.environ['MANGO_ECOSYSTEM_DIR'])
    path = root / 'Web-Agent'
    if (not root.is_absolute() or not path.is_dir()
            or root.resolve() != root or path.resolve() != path):
        raise Problem('Папка проекта Web-Agent недоступна. Проверьте профиль Mango ID.')
    return path


def transfer(name, data):
    if (not isinstance(name,str) or not name or name in {'.','..'} or
        name.lower().startswith('.cloudbox') or name[-1] in ' .' or
        re.search(r'[\x00-\x1f<>:"/\\|?*]',name) or
        re.match(r'(?i)^(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\.|$)',name)):
        raise Problem('Проверьте имя файла для синхронизации.')
    directory = folder()
    target = directory/name
    if data is None:
        # Only explicit recorded copies are readable through suite9, which also verifies their digest.
        if target.is_symlink() or not target.is_file() or target.resolve()!=target or target.stat().st_size>24000000:
            raise Problem('Копия недоступна.')
        with target.open('rb') as stream:
            return stream.read(24000001)
    temp = None
    try:
        with tempfile.NamedTemporaryFile(dir=directory,prefix='.cloudbox-tmp-',delete=False) as stream:
            temp = Path(stream.name)
            stream.write(data)
            stream.flush()
            os.fsync(stream.fileno())
        # Only publish a complete file. Never overwrite another device's copy.
        if os.name=='nt':
            os.rename(temp,target)
        else:
            os.link(temp,target)
        return {'created':True,'queued':True}
    except FileExistsError as exc:
        raise Problem('Копия уже существует. Измените имя файла.') from exc
    except OSError as exc:
        raise Problem('Не удалось записать файл в папку синхронизации.') from exc
    finally:
        if temp is not None:
            temp.unlink(missing_ok=True)
