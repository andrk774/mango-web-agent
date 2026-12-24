"""One native probe per disposable process. Reports only observed capabilities."""
import sys,ctypes as c,json,os
I,U,P,S=c.c_int,c.c_uint32,c.c_void_p,c.c_char_p
ptr=c.byref
WIN=sys.platform=='win32'
def lib(linux,windows):
    return c.WinDLL(windows,winmode=0x800) if WIN else c.CDLL(linux)
def fun(dll,name,result,*args):
    f=getattr(dll,name);f.restype=result;f.argtypes=list(args);return f
def require(test):
    if not test:raise ValueError
def cuda():
    d=lib('libcuda.so.1','nvcuda.dll')
    v,n=I(),I()
    require(d.cuInit(0)==0 and d.cuDeviceGetCount(ptr(n))==0 and n.value>0 and d.cuDriverGetVersion(ptr(v))==0)
    return f'CUDA {v.value//1000}.{v.value%1000//10} · устройств {n.value}'
def vulkan():
    d=lib('libvulkan.so.1','vulkan-1.dll')
    class Config(c.Structure):
        _fields_=[('kind',U),('next',P),('flags',U),('app',P),('layers',U),('names',P),('n',U),('ext',P)]
    h=P();n=U()
    require(d.vkCreateInstance(ptr(Config(1)),None,ptr(h))==0 and h.value)
    try:
        enum=fun(d,'vkEnumeratePhysicalDevices',I,P,P,P)
        require(enum(h,ptr(n),None)==0 and 0<n.value<=64)
        devices=(P*n.value)()
        require(enum(h,ptr(n),devices)==0)
        fields=c.create_string_buffer(4096)
        fun(d,'vkGetPhysicalDeviceProperties',None,P,P)(devices[0],fields)
        v=U.from_buffer(fields).value
        name=fields.raw[20:276].split(b'\0')[0].decode('utf-8','replace')
        return f'Vulkan {v>>22&127}.{v>>12&1023} · {name} · всего {n.value}'
    finally:fun(d,'vkDestroyInstance',None,P,P)(h,None)
def glname(gl):
    get=fun(gl,'glGetString',S,U)
    name,ver=get(0x1F01),get(0x1F02)
    require(name and ver)
    return (ver+b' / '+name).decode('utf8','replace')[:155]
def wgl():
    win,gdi,gl=[lib('',name+'.dll') for name in ('user32','gdi32','opengl32')]
    w=fun(win,'CreateWindowExW',P,U,c.c_wchar_p,c.c_wchar_p,U,I,I,I,I,P,P,P,P)(0,'STATIC','',0x80000000,0,0,8,8,None,None,None,None)
    require(w)
    dc=fun(win,'GetDC',P,P)(w)
    pixel=c.create_string_buffer(40)
    import struct
    struct.pack_into('<HHIBB',pixel,0,40,1,0x24,0,24)
    index=fun(gdi,'ChoosePixelFormat',I,P,P)(dc,pixel)
    require(index>0 and fun(gdi,'SetPixelFormat',I,P,I,P)(dc,index,pixel))
    ctx=fun(gl,'wglCreateContext',P,P)(dc)
    current=fun(gl,'wglMakeCurrent',I,P,P)
    require(ctx and current(dc,ctx))
    try:return glname(gl)
    finally:
        current(dc,None);fun(gl,'wglDeleteContext',I,P)(ctx)
        fun(win,'ReleaseDC',I,P,P)(w,dc);fun(win,'DestroyWindow',I,P)(w)
def opengl():
    if WIN:return wgl()
    egl=lib('libEGL.so.1','')
    try:d=fun(egl,'eglGetPlatformDisplay',P,U,P,P)(0x31DD,None,None)
    except AttributeError:d=None
    if not d:d=fun(egl,'eglGetDisplay',P,P)(None)
    require(d and fun(egl,'eglInitialize',I,P,P,P)(d,None,None))
    try:
        require(fun(egl,'eglBindAPI',I,U)(0x30A2))
        attrs=(I*5)(0x3033,1,0x3040,8,0x3038);cfg=P();n=I()
        require(fun(egl,'eglChooseConfig',I,P,P,P,I,P)(d,attrs,ptr(cfg),1,ptr(n)) and n.value)
        attrs=(I*5)(0x3057,8,0x3056,8,0x3038)
        surface=fun(egl,'eglCreatePbufferSurface',P,P,P,P)(d,cfg,attrs)
        ctx=fun(egl,'eglCreateContext',P,P,P,P,P)(d,cfg,None,None)
        require(ctx and surface and fun(egl,'eglMakeCurrent',I,P,P,P,P)(d,surface,surface,ctx))
        return glname(lib('libGL.so.1',''))
    finally:fun(egl,'eglTerminate',I,P)(d)
def inference():
    import llama_cpp as llama
    return 'GPU + CPU' if getattr(llama,'llama_supports_gpu_offload',lambda:False)() else 'CPU'
if __name__=='__main__':
    try:
        result={'cuda':cuda,'vulkan':vulkan,'opengl':opengl,'llama':inference}[sys.argv[1]]()
        print(json.dumps(dict(ok=True,detail=result)))
    except (ImportError,AttributeError,OSError):
        print(json.dumps(dict(ok=False,detail='Нет доступной библиотеки или функции')))
    except Exception:print(json.dumps(dict(ok=False,detail='Контекст или устройство недоступны')))
