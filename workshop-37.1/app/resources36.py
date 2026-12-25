"""Bound child process memory before starting work, independent of Python packages."""
import sys,os
job=None
def limit(mib,cpu=120,*,model=False,gpu=False):
    if not 128<=mib<=(131072 if model else 16384) or (gpu and not model):raise ValueError('Проверьте лимит памяти')
    if sys.platform.startswith('linux'):
        import resource
        def hard(kind,cap):
            _,ceiling=resource.getrlimit(kind)
            if ceiling>=0:cap=min(cap,ceiling)
            resource.setrlimit(kind,(cap,cap))
        if not gpu:hard(resource.RLIMIT_AS,(mib+(2048 if model else 0))*1024**2)
        hard(resource.RLIMIT_CPU,cpu)
    elif sys.platform=='win32':
        import ctypes as c
        from ctypes import wintypes as w
        global job
        class Basic(c.Structure):
            _fields_=[('pp',c.c_int64),('pj',c.c_int64),('flags',w.DWORD),('lo',c.c_size_t),('hi',c.c_size_t),('procs',w.DWORD),('aff',c.c_size_t),('prio',w.DWORD),('schedule',w.DWORD)]
        class Extended(c.Structure):
            _fields_=[('base',Basic),('io',c.c_uint64*6),('limit',c.c_size_t),('group',c.c_size_t),('peak',c.c_size_t),('total',c.c_size_t)]
        k=c.WinDLL('kernel32',use_last_error=True)
        k.CreateJobObjectW.restype=w.HANDLE;k.GetCurrentProcess.restype=w.HANDLE
        k.SetInformationJobObject.argtypes=[w.HANDLE,c.c_int,c.c_void_p,w.DWORD]
        k.AssignProcessToJobObject.argtypes=[w.HANDLE,w.HANDLE]
        job=k.CreateJobObjectW(None,None)
        x=Extended();x.base.flags=0x100;x.limit=mib*1024**2
        if not job or not k.SetInformationJobObject(job,9,c.byref(x),c.sizeof(x)) or not k.AssignProcessToJobObject(job,k.GetCurrentProcess()):
            raise OSError('Не удалось установить ограничение памяти')
    else:raise OSError('Лимит поддерживается в Windows и Linux')

