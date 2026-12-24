"""Offline policy for packaged launchers. Uses no service discovery or external provider."""
import sys,os,ipaddress,json,pathlib,runpy,re
from pathlib import Path
def home():
    return Path(os.environ.get('MANGO36_HOME') or Path.home()/'.mango-workshop').absolute()
def locked():
    f=home()/'device-only'
    return f.is_file() or os.getenv('MANGO_DEVICE_ONLY')=='1'
def toggle(on):
    from project import atomic
    f=home()/'device-only'
    if on:atomic(f,b'local-only\n')
    else:f.unlink(missing_ok=True)

def limit(event,args):
    if event=='socket.getaddrinfo':host=args[0]
    elif event in ('socket.connect','socket.bind','socket.sendto'):
        addr=args[1] if event!='socket.sendto' else args[-1]
        if not isinstance(addr,tuple):return
        host=addr[0]
    elif event in ('socket.gethostbyname','socket.gethostbyaddr'):host=args[0]
    elif event in ('os.system','os.exec','os.posix_spawn','os.startfile','subprocess.Popen'):
        raise PermissionError('Выход из локального процесса отключён')
    else:return
    if isinstance(host,bytes):host=host.decode('ascii')
    if host in ('localhost','localhost.'):return
    try:
        a=ipaddress.ip_address(host)
        if a.is_loopback or getattr(a,'ipv4_mapped',None) and a.ipv4_mapped.is_loopback:return
    except (ValueError,TypeError):pass
    raise PermissionError('Только на устройстве · внешнее соединение отключено')

def agent_setup(root,space,db):
    root=Path(root).resolve()
    if not all((root/f).is_file() for f in ['run.py','app.py','eco32.py']):raise SystemExit('Укажите каталог Web Agent с поддержкой eco32')
    # No inherited cloud credentials or cloud backups.
    for k in list(os.environ):
        if (k.startswith('MANGO_') or re.search('(?i)(api_key|telemetry|proxy|credential|access_token|secret_key|cloudbox_password)',k)):os.environ.pop(k,None)
    os.environ.update(MANGO_DB=str(db),MANGO_ECOSYSTEM_DIR=str(space),MANGO_DEVICE_ONLY='1',HF_HUB_OFFLINE='1',HF_HUB_DISABLE_TELEMETRY='1',TRANSFORMERS_OFFLINE='1',DO_NOT_TRACK='1',OTEL_SDK_DISABLED='true',MANGO_PORT='3092')
    sys.addaudithook(limit)
    sys.path.insert(0,str(root));os.chdir(root)
    sys.argv=[str(root/'run.py')]
def launch():
    if len(sys.argv)!=3:raise SystemExit('Запуск через Web-Agent.cmd ПАПКА_AGЕНТА')
    root=Path(sys.argv[2]).resolve();cfg=home()/'selected.json'
    if not cfg.is_file():raise SystemExit('В Mango ID выберите «Использовать для приложений»')
    account=json.loads(cfg.read_bytes())
    if not re.fullmatch('[a-f0-9]{32,64}',account['id']):raise SystemExit('Проверьте профиль')
    base=home()/('copies' if account.get('copy') else 'libraries')/('Mango-'+account['id'][:20])
    space=base/'data'
    if not (space/'Web-Agent').is_dir() or space.resolve()!=space or root.is_relative_to(space):raise SystemExit('Нет папки Web-Agent или указан неверный путь')
    agent_setup(root,space,base/'agent.sqlite')
    print('Mango Web Agent · 127.0.0.1:3092 ·',space,flush=True)
    runpy.run_path(str(root/'run.py'),run_name='__main__')
if __name__=='__main__':launch()
