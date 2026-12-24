"""Local Web Agent launcher. Only paths cross the boundary to the signed-in client."""
import argparse
import os
from pathlib import Path
import re
import sys
import subprocess

import eco32


def profile(home, requested):
    base = home / 'Mango Ecosystem'
    if not base.is_dir() or base.resolve() != base:
        raise ValueError('Сначала включите «Папки проектов» в клиенте Mango на ПК.')
    candidates = sorted(p for p in base.iterdir()
                        if re.fullmatch('Mango-[a-f0-9]{20}', p.name)
                        and (p / 'Web-Agent').is_dir() and p.resolve() == p)
    if requested:
        candidates = [p for p in candidates if p.name == requested]
    if not candidates:
        raise ValueError('Профиль не найден. Сначала войдите в клиенте Mango на ПК.')
    if len(candidates) != 1:
        raise ValueError('Несколько профилей. Укажите --profile и имя одной папки из списка\n'
                         + '\n'.join(p.name for p in candidates))
    return candidates[0]


def main():
    parser = argparse.ArgumentParser(description='Запустить Web Agent для локального профиля Mango')
    parser.add_argument('--profile', help='имя папки в Mango Ecosystem')
    parser.add_argument('--check', action='store_true', help='только проверить папку')
    args = parser.parse_args()
    home = Path.home().resolve()
    try:
        selected = profile(home, args.profile)
    except ValueError as exc:
        parser.error(str(exc))
    os.environ['MANGO_ECOSYSTEM_DIR'] = str(selected)
    print('Обмен через', eco32.folder(), flush=True)
    if args.check:
        return 0
    root = Path(__file__).resolve().parent
    if root.is_relative_to(home / 'Mango Ecosystem'):
        parser.error('Запускайте программу вне синхронизируемой папки.')
    # Keep the database outside the file tree and separate for every profile.
    private = home / '.mango-agent' / selected.name
    if private.resolve() != private:
        parser.error('Проверьте путь к локальной базе профиля.')
    private.mkdir(mode=0o700, parents=True, exist_ok=True)
    env = {k:v for k,v in os.environ.items()
           if not k.startswith('MANGO_CLOUDBOX_') and k not in ('MANGO_CLOUD_BACKUP','CLOUDBOX_PASSWORD')}
    env['MANGO_DB'] = str(private / 'mango.sqlite')
    return subprocess.call([sys.executable, str(root / 'run.py')], env=env, cwd=root)


if __name__ == '__main__':
    sys.exit(main())
