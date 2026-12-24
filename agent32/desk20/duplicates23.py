"""Read-only duplicate report with the checksum-pinned official Czkawka CLI."""
from pathlib import Path
from datetime import datetime
import hashlib
import os
import subprocess
import sys

WIN = os.name == 'nt'
NAME = 'czkawka_cli.exe' if WIN else 'czkawka_cli'
SHA = ('eb7c2009d2dd49cf5202acbd65370caece0a3f819b9515e727cedb1ec088ed1a' if WIN
       else '61e7e8ac3f42338957ddc0739df653b9df6ff2958cab3b4cce14663b39c40843')


def scan(folder, output, tool):
    tool=Path(tool)
    base=Path(folder).expanduser().resolve(strict=True)
    if not base.is_dir() or base==base.parent or str(base).startswith('\\\\'):
        raise ValueError('Выберите существующую локальную папку, кроме корня диска.')
    if (tool.is_symlink() or not tool.is_file() or hashlib.sha256(tool.read_bytes()).hexdigest()!=SHA):
        raise ValueError('Не найден проверенный Czkawka CLI 12.0.2. Проверьте комплект Mango.')
    output.mkdir(parents=True,exist_ok=True,mode=0o700)
    report=output/('Mango-'+datetime.now().strftime('%Y%m%d-%H%M%S-%f')+'.txt')
    env=dict(os.environ,XDG_CACHE_HOME=str(output/".cache"),XDG_CONFIG_HOME=str(output/".config"))
    subprocess.run([str(tool.resolve()),'dup','-d',str(base),'-m','1','-s','hash','-W','-N','-H','-T','2','-f',str(report)],
                   check=True,env=env,stdin=subprocess.DEVNULL)
    if not report.is_file():
        raise ValueError('Не удалось создать отчёт.')
    return report


if __name__=='__main__':
    try:
        print('Поиск дубликатов по содержимому. Mango создаёт отчёт без удаления файлов.')
        path=input('Перетащите папку в окно и нажмите Enter\n').strip().strip('"')
        if not path:
            sys.exit(0)
        reports=(Path(os.environ['LOCALAPPDATA']) if WIN else Path.home()/'.local/share')/'Mango'/'Reports'
        saved=scan(path,reports,Path(__file__).resolve().parent/'tools23'/NAME)
        print('Отчёт сохранён',saved)
        if WIN:
            os.startfile(saved)
    except (OSError,ValueError,subprocess.CalledProcessError) as err:
        sys.exit(str(err))
