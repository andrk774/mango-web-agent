"""Upgrade the verified clean Web Agent 25, 28, 29 or 30 overlay, preserving local data."""
import hashlib
import json
import sys
import shutil
import tempfile
from pathlib import Path

def digest(f):
    with f.open('rb') as data:
        return hashlib.file_digest(data,'sha256').hexdigest()

def link(base,target):
    from install22 import check
    base=base.resolve(strict=True)
    target=target.resolve(strict=True)
    manifest=check(base)
    update=base/'Web-Agent-Update'
    if (target/'control28/Mango-Mobile-Bridge-0.9.apk').exists():
        raise ValueError('Mango 31 уже подключён.')
    current='30' if (target/'control28/Mango-Mobile-Bridge-0.8.apk').exists() else '29' if (target/'control28/Mango-Mobile-Bridge-0.7.apk').exists() else '28' if (target/'control28').exists() else '25'
    expected=json.loads((update/('from'+current+'.json')).read_text(encoding='utf-8'))
    for name,sha in expected['check'].items():
        f=target/name
        if f.resolve()!=f or not f.is_file() or digest(f)!=sha:
            raise ValueError('Обновление остановлено. Отличается файл '+name)
    backup=target/'backup-before-deck-31'
    folders=['mobile26','control28']
    if current=='25' and any((target/n).exists() or (target/n).is_symlink() for n in folders):
        raise ValueError('Уже есть отдельный модуль. Выберите чистую установку Web Agent 25.')
    if backup.exists() or backup.is_symlink():
        raise ValueError('Уже есть резервная копия Mango 31.')
    # Preserve any separately installed model directory.
    if not (target/'voice23').exists() and not (target/'voice23').is_symlink():folders.append('voice23')
    model='models/qwen.gguf'
    models=target/'models'
    if models.resolve()!=models or models.is_symlink() or (models.exists() and not models.is_dir()):
        raise ValueError('Проверьте папку models.')
    add_model=model in manifest and not (target/model).exists() and not (target/model).is_symlink()
    # Do not move the parent of existing Web Agent data or follow a redirect.
    for folder in folders:
        if (target/folder).resolve()!=target/folder:raise ValueError('Проверьте путь '+folder)
    moves=folders+expected['replace']
    if add_model:
        models.mkdir(exist_ok=True)
        moves=moves+[model]
    with tempfile.TemporaryDirectory(dir=target) as temp:
        stage=Path(temp)
        for n in manifest:
            if n.split('/')[0] in folders or (add_model and n==model):
                out=stage/n
                out.parent.mkdir(parents=True,exist_ok=True)
                shutil.copyfile(base/n,out)
        for name in expected['replace']:
            src=update/name if (update/name).is_file() else base/name
            out=stage/name
            out.parent.mkdir(parents=True,exist_ok=True)
            shutil.copyfile(src,out)
        backup.mkdir()
        saved=[]
        applied=[]
        try:
            for name in moves:
                if (target/name).exists():
                    (backup/name).parent.mkdir(parents=True,exist_ok=True)
                    (target/name).rename(backup/name)
                    saved.append(name)
                (stage/name).rename(target/name)
                applied.append(name)
        except OSError:
            for name in reversed(applied):(target/name).rename(stage/name)
            for name in reversed(saved):(backup/name).rename(target/name)
            raise
    print('Mango 31 подключён. Перезапустите Web Agent.')
    print('Прежние файлы сохранены в',backup)

if __name__=='__main__':
    try:
        raw=sys.argv[1] if len(sys.argv)>1 and sys.argv[1] else input('Папка Web Agent 25, 28, 29 или 30 с файлом app.py > ')
        if not raw.strip().strip('"'):raise ValueError('Путь не задан.')
        link(Path(__file__).resolve().parent,Path(raw.strip().strip('"')))
    except (OSError,ValueError,ImportError) as exc:
        sys.exit(str(exc))
