"""Optional local CUDA probe and bounded cuBLAS GEMM benchmark. Child process only."""
import ctypes as c
import json
import os
import statistics
import struct
import sys
import time
from pathlib import Path

I, P, S = c.c_int, c.c_void_p, c.c_size_t
ref = c.byref
# Input CUDA type, cublasComputeType_t, minimum compute capability.
MODES = {'FP16': (2, 68, 70), 'BF16': (14, 68, 80), 'TF32': (0, 77, 80)}


def library(blas=False):
    if sys.platform == 'win32':
        if not blas:
            return c.WinDLL('nvcuda.dll', winmode=0x800)
        root = Path(os.environ.get('ProgramFiles', r'C:\Program Files'))/'NVIDIA GPU Computing Toolkit'/'CUDA'
        folders = sorted(root.glob('v*/bin'), reverse=True)
        folders += [f/'x64' for f in folders]
        folders.append(Path(sys.prefix)/'Lib/site-packages/nvidia/cublas/bin')
        for version in (13, 12, 11):
            for folder in folders:
                path = folder/f'cublas64_{version}.dll'
                if path.is_file():
                    try:
                        return c.WinDLL(str(path.resolve()), winmode=0x900)
                    except OSError:
                        continue
        raise OSError('cuBLAS')
    if not blas:
        return c.CDLL('libcuda.so.1')
    for v in (13, 12, 11):
        for directory in ('', '/usr/local/cuda/lib64/', '/usr/lib/x86_64-linux-gnu/'):
            try:
                return c.CDLL(directory+'libcublas.so.'+str(v))
            except OSError:
                continue
    raise OSError('cuBLAS')


def call(lib, name, *args):
    code = getattr(lib, name)(*args)
    if code:
        raise RuntimeError(f'{name} · код {code}')


def devices(cuda):
    call(cuda, 'cuInit', 0)
    n = I()
    call(cuda, 'cuDeviceGetCount', ref(n))
    rows = []
    for i in range(min(n.value, 32)):
        dev, major, minor = I(), I(), I()
        name, bus = c.create_string_buffer(128), c.create_string_buffer(32)
        call(cuda, 'cuDeviceGet', ref(dev), i)
        call(cuda, 'cuDeviceGetName', name, len(name), dev)
        call(cuda, 'cuDeviceGetPCIBusId', bus, len(bus), dev)
        call(cuda, 'cuDeviceGetAttribute', ref(major), 75, dev)
        call(cuda, 'cuDeviceGetAttribute', ref(minor), 76, dev)
        cc = major.value*10 + minor.value
        rows.append(dict(device=dev.value, name=name.value.decode('utf8','replace'),
                         pci=bus.value.decode('ascii').lower(), cc=cc,
                         modes=[mode for mode, (_, _, minimum) in MODES.items() if cc >= minimum]))
    return rows


def inputs(mode, n):
    # Dense rank-one test patterns, exactly representable in all three formats.
    # A(i,k)=1+(i mod 3), B(k,j)=1+(j mod 5), in column-major order.
    def encode(number):
        if mode == 'FP16':
            return struct.pack('<e', number)
        fp = struct.pack('<f', number)
        return fp[2:] if mode == 'BF16' else fp
    a = b''.join(encode(1+i%3) for i in range(n))*n
    b = b''.join(encode(1+j%5)*n for j in range(n))
    return a, b


def validate(data, n):
    for i,j in ((0,0),(1,2),(5,4),(n-1,n-1),(n//2,n//3)):
        value = struct.unpack_from('<f', data, 4*(i+j*n))[0]
        if value != n*(1+i%3)*(1+j%5):
            raise ValueError('Не пройдена проверка результата матрицы')


def bench(cuda, blas, device, mode, n=1024):
    kind, compute, _ = MODES[mode]
    ctx, handle = P(), P()
    call(cuda,'cuDevicePrimaryCtxRetain',ref(ctx),I(device))
    try:
        call(cuda,'cuCtxSetCurrent',ctx)
        call(blas,'cublasCreate_v2',ref(handle))
        alpha, beta = c.c_float(1), c.c_float(0)
        def alloc(size, data=None):
            out = P()
            call(cuda,'cuMemAlloc_v2',ref(out),S(size))
            if data is not None:
                call(cuda,'cuMemcpyHtoD_v2',out,c.c_char_p(data),S(size))
            return out
        a,b = (alloc(len(raw),raw) for raw in inputs(mode,n))
        dst = alloc(4*n*n)
        def execute(repeats):
            start = time.perf_counter_ns()
            for _ in range(repeats):
                call(blas,'cublasGemmEx',handle,0,0,n,n,n,ref(alpha),a,kind,n,b,kind,n,
                     ref(beta),dst,0,n,compute,-1)
            call(cuda,'cuCtxSynchronize')
            return (time.perf_counter_ns()-start)/repeats
        execute(3)
        timing = statistics.median(execute(12) for _ in range(5))
        result = c.create_string_buffer(n*n*4)
        call(cuda,'cuMemcpyDtoH_v2',result,dst,S(len(result)))
        validate(result.raw,n)
        if timing <= 0:
            raise ValueError('Таймер недоступен')
        return dict(ms=round(timing/1e6,5), tflops=round(2*n**3/timing/1000,3), n=n)
    finally:
        # Dedicated context and allocations are also released on child exit.
        if handle.value:
            blas.cublasDestroy_v2(handle)
        cuda.cuCtxSetCurrent(P())
        cuda.cuDevicePrimaryCtxRelease_v2(I(device))


def run(pci='', mode=''):
    try:
        cuda = library()
        rows = devices(cuda)
    except (OSError, AttributeError, RuntimeError) as exc:
        return dict(devices=[],blas=False,note='CUDA недоступна'+(' · '+str(exc) if isinstance(exc,RuntimeError) else ''))
    try:
        blas = library(True)
        getattr(blas,'cublasGemmEx')
    except (OSError,AttributeError):
        return dict(devices=rows,blas=False,note='Не найдена совместимая библиотека cuBLAS 11–13')
    if not mode:
        return dict(devices=rows,blas=True,note='' if rows else 'Нет устройств CUDA')
    dev = next((item for item in rows if item['pci']==pci),None)
    if not dev or mode not in dev['modes']:
        raise ValueError('Адаптер или режим недоступен')
    return bench(cuda,blas,dev['device'],mode)


if __name__=='__main__':
    try:
        print(json.dumps(run(*sys.argv[1:]),allow_nan=False))
    except (ValueError, RuntimeError, AttributeError, OSError) as exc:
        print(json.dumps(dict(error=str(exc)[:160])))
