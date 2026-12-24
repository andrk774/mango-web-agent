"""Small aggregate counters only. No process names or user paths are exposed."""
import ctypes
import shutil
import sys
import threading
import time
from pathlib import Path

from .engine import free_memory, ROOT, MB

last = None
stamp = 0
percent = None
lock = threading.Lock()


def cpu_sample():
    if sys.platform == 'win32':
        idle, kernel, user = (ctypes.c_ulonglong() for _ in range(3))
        if ctypes.windll.kernel32.GetSystemTimes(ctypes.byref(idle),ctypes.byref(kernel),ctypes.byref(user)):
            return kernel.value+user.value, idle.value
    elif sys.platform.startswith('linux'):
        with open('/proc/stat') as stat:
            fields = list(map(int, stat.readline().split()[1:9]))
        return sum(fields), fields[3]+fields[4]
    return None


def load_percent(previous, current):
    if previous is None or current is None:
        return None
    elapsed, idle = (v-u for u,v in zip(previous,current))
    return round(100*(elapsed-idle)/elapsed) if 0 <= idle <= elapsed and elapsed > 0 else None


def counters():
    global last, stamp, percent
    with lock:
        now = time.monotonic()
        if now-stamp >= 0.8:
            current = cpu_sample()
            percent = load_percent(last,current)
            last, stamp = current, now
    disk = shutil.disk_usage(ROOT)
    return dict(cpu=percent, ram=free_memory(), free=disk.free//MB, total=disk.total//MB)
