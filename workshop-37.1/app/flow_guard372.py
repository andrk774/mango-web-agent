"""Bounded execution of the Mango recipe worker and its process tree."""
import os, signal, sys, time, tempfile, subprocess, secrets
from pathlib import Path
from project import guarded,check,dump
from flow_worker372 import LIMIT, STEPS

WORKER=Path(__file__).resolve().with_name('flow_worker372.py')
class Alarm(ValueError): pass

def job_object(process):
    # JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE. Worker awaits a byte until assignment succeeds.
    import ctypes as c
    from ctypes import wintypes as w
    class Basic(c.Structure):
        _fields_=[('process',c.c_int64),('job',c.c_int64),('flags',w.DWORD),
                  ('min',c.c_size_t),('max',c.c_size_t),('active',w.DWORD),
                  ('affinity',c.c_size_t),('priority',w.DWORD),('scheduling',w.DWORD)]
    class Extended(c.Structure):
        _fields_=[('basic',Basic),('io',c.c_uint64*6),('limits',c.c_size_t*4)]
    kernel=c.WinDLL('kernel32',use_last_error=True)
    create=kernel.CreateJobObjectW
    create.argtypes=[c.c_void_p,w.LPCWSTR]
    create.restype=w.HANDLE
    setup=kernel.SetInformationJobObject
    setup.argtypes=[w.HANDLE,c.c_int,c.c_void_p,w.DWORD]
    attach=kernel.AssignProcessToJobObject
    attach.argtypes=[w.HANDLE,w.HANDLE]
    close=kernel.CloseHandle
    close.argtypes=[w.HANDLE]
    handle=create(None,None)
    if not handle:
        raise Alarm('Windows не создала группу процессов')
    params=Extended()
    params.basic.flags=0x2000
    if not (setup(handle,9,c.byref(params),c.sizeof(params)) and attach(handle,int(process._handle))):
        close(handle)
        raise Alarm('Windows не разрешила управление группой процессов')
    return lambda:close(handle)

def environment(folder):
    base=str(folder)
    env={k:os.environ[k] for k in ('SystemRoot','WINDIR','ProgramFiles',
         'CommonProgramFiles','PROGRAMDATA','COMSPEC','SystemDrive') if k in os.environ}
    system=os.getenv('SystemRoot',r'C:\Windows')
    env['PATH']=os.pathsep.join([system+r'\System32',system]) if os.name=='nt' else '/usr/bin:/bin'
    for k in ('HOME','USERPROFILE','APPDATA','LOCALAPPDATA','TMP','TEMP','TMPDIR','XDG_CONFIG_HOME',
              'XDG_CACHE_HOME','XDG_DATA_HOME','XDG_RUNTIME_DIR'):
        env[k]=base
    env.update(LC_ALL='C.UTF-8',LANG='C.UTF-8',OMP_NUM_THREADS='2',OPENBLAS_NUM_THREADS='1',
               PYTHONDONTWRITEBYTECODE='1',SAL_USE_VCLPLUGIN='svp')
    return env

def read(folder,name,maximum):
    p=guarded(folder,name)
    if not p.is_file() or p.stat().st_size>maximum:
        raise Alarm('Shield отклонил файл рабочего процесса')
    return p.read_bytes()

def verify(folder,marker):
    try:
        if read(folder,'control',32)!=marker:
            raise Alarm('Контрольный файл изменён')
    except (OSError,ValueError):
        raise Alarm('Shield обнаружил изменение контрольного файла') from None

def validate_output(fmt,data):
    headers={'odt':b'PK\x03\x04','svg':b'<svg ','png':b'\x89PNG\r\n\x1a\n','pdf':b'%PDF-','glb':b'glTF'}
    check(0<len(data)<=LIMIT and data.startswith(headers.get(fmt,b'')),'Некорректный результат')
    if fmt=='mp4':check(data[4:8]==b'ftyp','Некорректное видео')
    if fmt in ('txt','json'):check(len(data.decode('utf8'))<=60000)

def execute(recipe,body,tools,stop,progress):
    steps=recipe['steps']
    deadline=time.monotonic()+recipe['timeout']
    with tempfile.TemporaryDirectory(prefix='mango-flow-') as d:
        folder=Path(d).resolve()
        marker=secrets.token_bytes(32)
        (folder/'control').write_bytes(marker)
        (folder/'request').write_bytes(dump(dict(steps=steps,body=body,tools=tools)))
        windows=os.name=='nt'
        p=subprocess.Popen([sys.executable,'-I','-S','-B',str(WORKER)],cwd=folder,
              env=environment(folder),stdin=subprocess.PIPE,stdout=subprocess.DEVNULL,
              stderr=subprocess.DEVNULL,start_new_session=not windows,
              creationflags=subprocess.CREATE_NO_WINDOW if windows else 0)
        close=None
        try:
            if windows:close=job_object(p)
            p.stdin.write(b'1')
            p.stdin.close()
            while True:
                if stop.is_set():raise Alarm('Задание остановлено')
                if time.monotonic()>=deadline:raise Alarm('Watchdog остановил задание по лимиту времени')
                verify(folder,marker)
                if (folder/'progress').is_file():
                    value=read(folder,'progress',2)
                    if value.isdigit():progress(int(value))
                if p.poll() is not None:break
                stop.wait(.08)
        finally:
            if close:close()
            if not windows:
                try:os.killpg(p.pid,signal.SIGKILL)
                except ProcessLookupError:pass
            if p.poll() is None:p.kill()
            p.wait(timeout=5)
            p.stdin.close()
        verify(folder,marker)
        if p.returncode:
            msg=read(folder,'error',800).decode() if (folder/'error').exists() else 'Сбой рабочего процесса'
            raise ValueError(msg)
        data=read(folder,'output',LIMIT)
        validate_output(STEPS[steps[-1]][1],data)
        mode='job' if windows else read(folder,'mode',40).decode('ascii')
        return data,mode
