"""Launch a separate owner-only Chromium GUI. Never read or export browser state."""
import os,re,shutil,sys,subprocess
from pathlib import Path
SITES={'telegram':'https://web.telegram.org/','google':'https://accounts.google.com/','gemini':'https://gemini.google.com/app',
       'claude':'https://claude.ai/','chatgpt':'https://chatgpt.com/','github':'https://github.com/',
       'mozg':'https://app.mozg.world/chat','notion':'https://www.notion.so/'}

def launch(name,site):
    if not re.fullmatch('[a-z][a-z0-9-]{0,31}',name) or site not in SITES:raise SystemExit('Укажите имя профиля и сайт из списка.')
    if sys.platform.startswith('linux') and not (os.getenv('DISPLAY') or os.getenv('WAYLAND_DISPLAY')):
        raise SystemExit('Откройте терминал графического рабочего стола.')
    exe=shutil.which('chromium') or shutil.which('google-chrome') or shutil.which('chromium-browser')
    if not exe:raise SystemExit('Установите Chromium.')
    os.umask(0o077)
    path=Path.home()/'.local'/'share'/'mango-owner'/name
    path.mkdir(mode=0o700,parents=True,exist_ok=True)
    if path.is_symlink() or path.parent.is_symlink():raise SystemExit('Ожидается отдельная папка.')
    path.chmod(0o700)
    return subprocess.call([exe,'--user-data-dir='+str(path),'--no-first-run','--disable-sync',SITES[site]],
                            env={k:v for k,v in os.environ.items() if not k.startswith('MANGO_')})

if __name__=='__main__':
    if len(sys.argv)!=3:raise SystemExit('python owner_profile.py personal gemini')
    raise SystemExit(launch(*sys.argv[1:]))

