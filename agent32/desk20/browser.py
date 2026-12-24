"""Local desktop actions. No caller-supplied arguments, executable paths or shell commands."""
import ctypes
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import threading
import zipfile

from device19.monitor import counters
from device19.engine import powershell
from device19.service import local

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT/'desk20'
MANIFEST = json.loads((SRC/'components.json').read_text(encoding='utf8'))
HASHES = MANIFEST['files']
TOOLS = {
    'explorer': ('rust-explorer.exe','--new-window'),
    'bin': ('rust-explorer.exe','--bin'),
    'tasks': ('Task manager.exe',),
    'settings': ('rust-settings.exe',),
    'chart': ('wiztree.exe',),
    'photos': ('photoview.exe',),
    'appearance': ('oxid-settings.exe',),
    **{'page-'+k:('rust-settings.exe',k) for k in (
        'display','sound','power','network','bluetooth','apps','personal','contextmenu','about')},

    'alert': ('wintools.exe','notify','Mango Desktop','Локальные уведомления включены для этого теста.'),
    **{k:('wintools.exe',k) for k in ('notepad','calc','player','regedit','events','devices','disks')},
    **{'fly-'+k:('topbar.exe','--preview',k) for k in ('start','quick','month','settings')},
}
SYSTEM = {'apps':'ms-settings:appsfeatures','startup':'ms-settings:startupapps',
          'privacy':'ms-settings:privacy','storage':'ms-settings:storagesense',
          'backup':'ms-settings:backup','power':'ms-settings:powersleep'}
CAUTION = {
    'regedit':'Открыть редактор реестра? Изменения в редакторе могут нарушить работу Windows.',
    'disks':'Открыть управление дисками? Форматирование и удаление разделов могут привести к потере файлов.',
    'tasks':'Открыть диспетчер задач? Завершение процессов может привести к потере несохранённых данных.',
    'chart':'Открыть карту диска? Windows может запросить права администратора для чтения таблицы NTFS.',
    'devices':'Открыть диспетчер устройств? Изменение параметров может временно отключить оборудование.',
}
lock = threading.Lock()
model_lock = threading.Lock()


def allowed(headers, peer):
    return (headers.get('x-mango')=='1' and headers.get('sec-fetch-site','same-origin')=='same-origin'
            and headers.get('content-type','').split(';')[0]=='application/json'
            and not any(k=='forwarded' or k.startswith('x-forwarded-') for k in headers)
            and local(headers.get('host',''),headers.get('origin'),peer))


def assets_folder():
    """Use the portable files directly or materialize just the nine verified files for Web Agent."""
    native = SRC/'native'
    if native.is_dir():
        return native
    dest = ROOT/'work'/('desktop-'+MANIFEST['version'])
    dest.mkdir(parents=True,exist_ok=True)
    with zipfile.ZipFile(ROOT/'public/Mango-Desktop.zip') as z:
        for name,digest in HASHES.items():
            path = dest/name
            if path.exists():
                continue
            blob = z.read('Mango-Desktop/desk20/native/'+name)
            if hashlib.sha256(blob).hexdigest()!=digest:
                raise ValueError('Проверка файлов Windows не пройдена.')
            with tempfile.NamedTemporaryFile(dir=dest,delete=False) as dst:
                dst.write(blob)
            os.replace(dst.name,path)
    return dest


def verified(home, name):
    path = home/name
    if path.is_symlink() or not path.is_file() or hashlib.sha256(path.read_bytes()).hexdigest()!=HASHES[name]:
        raise ValueError('Файл приложения не прошёл проверку. Распакуйте комплект заново.')
    return path


def launch(key):
    if key not in TOOLS and key not in SYSTEM:
        raise ValueError('Неизвестное приложение.')
    if sys.platform!='win32':
        raise ValueError('Локальные окна доступны в Windows x64.')
    if not lock.acquire(blocking=False):
        raise ValueError('Завершите предыдущий запрос запуска.')
    try:
        if key in CAUTION:
            answer=ctypes.windll.user32.MessageBoxW(None,CAUTION[key]+'\nMango откроет только окно программы.',
                                                   'Mango Desktop',0x00040134)
            if answer!=6:
                return {'cancelled':True}
        if key in SYSTEM:
            os.startfile(SYSTEM[key])
            return {'started':True}
        program,*args = TOOLS[key]
        home=assets_folder()
        exe=verified(home,program)
        if program=='rust-settings.exe':
            verified(home,'rs-wallpaper.exe')
        proc=subprocess.Popen([str(exe),*args],cwd=home,shell=False,stdin=subprocess.DEVNULL,
                              stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,close_fds=True)
        try:
            if proc.wait(timeout=.3):
                raise ValueError('Программа Windows завершилась с ошибкой.')
        except subprocess.TimeoutExpired:
            pass
        return {'started':True}
    finally:
        lock.release()


def processes():
    if sys.platform!='win32':
        return []
    # Requested explicitly, no command lines, window titles, paths or remote hosts.
    rows=powershell("""ConvertTo-Json -Compress -InputObject @(Get-Process |
        Sort-Object -Descending WorkingSet64 | Select-Object -First 50 ProcessName,Id,WorkingSet64)""")
    return [dict(name=str(r['ProcessName'])[:100],pid=int(r['Id']),mb=int(r['WorkingSet64'])//1048576)
            for r in rows or []]


def call(request):
    if not isinstance(request,dict):
        raise ValueError('Неверный запрос.')
    op=request.get('op')
    if op=='context22':
        if set(request)!={'op','confirm','question','excerpts'} or request['confirm'] is not True:
            raise ValueError('Требуется подтверждение.')
        q,e=request['question'],request['excerpts']
        if not isinstance(q,str) or not isinstance(e,str) or not 0<len(q)<=300 or not 0<len(e)<=3000:
            raise ValueError('Проверьте размер контекста.')
        if not model_lock.acquire(blocking=False):
            raise ValueError('Модель уже отвечает.')
        try:
            from device19.engine import advise
            return advise(q,dict(excerpts=e))
        finally:
            model_lock.release()
    if op=='state':
        return dict(local=True,windows=sys.platform=='win32',version=MANIFEST['version'],
                    tools=list(TOOLS)+list(SYSTEM) if sys.platform=='win32' else [],**counters())
    if op=='processes' and request.get('confirm') is True:
        return dict(items=processes())
    if (op=='launch' and request.get('confirm') is True and type(request.get('key')) is str
        and set(request)=={'op','key','confirm'}):
        return launch(request['key'])
    raise ValueError('Команда не разрешена или не подтверждена.')


def handle(raw):
    try:
        if len(raw)>16384:
            return 413,dict(detail='Запрос слишком длинный.')
        try:
            request=json.loads(raw)
        except (ValueError,RecursionError):
            return (413 if len(raw)>1024 else 400),dict(detail='Некорректный запрос.')
        if len(raw)>1024 and (not isinstance(request,dict) or request.get('op')!='context22'):
            return 413,dict(detail='Запрос слишком длинный.')
        return 200,call(request)
    except (ValueError,UnicodeError) as e:
        return 400,dict(detail=str(e)[:130])
    except Exception:
        return 503,dict(detail='Не удалось выполнить действие. Проверьте распаковку и разрешения Windows.')
