"""Per-logical-processor idle and total tick deltas, without a vendor utility."""
import ctypes
import sys
import threading
import time
from pathlib import Path


def linux_ticks(path=Path('/proc/stat')):
    cpus = {}
    with path.open(encoding='ascii') as stream:
        for line in stream:
            fields = line.split()
            if not fields or not fields[0].startswith('cpu'):
                break
            key = fields[0][3:]
            if key.isdigit() and len(fields) >= 5:
                # Guest time is already included in user/nice.
                times = list(map(int, fields[1:9]))
                cpus[int(key)] = (sum(times[3:5]), sum(times))
    return cpus


class _CPU(ctypes.Structure):
    _fields_ = [(x, ctypes.c_int64) for x in ('idle','kernel','user','dpc','irq')] + [
        ('interrupts', ctypes.c_uint32)]


def windows_ticks():
    nt = ctypes.windll.ntdll
    system = ctypes.windll.kernel32
    result = {}
    groups = system.GetActiveProcessorGroupCount()
    for group in range(groups):
        data = (_CPU * 64)()
        size = ctypes.c_ulong()
        args = (data, ctypes.sizeof(data), ctypes.byref(size))
        # SystemProcessorPerformanceInformation (8). Kernel time includes idle.
        if groups == 1:
            status = nt.NtQuerySystemInformation(8, *args)
        else:
            index = ctypes.c_ushort(group)
            status = nt.NtQuerySystemInformationEx(8, ctypes.byref(index), 2, *args)
        if status != 0 or size.value > ctypes.sizeof(data) or size.value % ctypes.sizeof(_CPU):
            raise OSError('Processor counters unavailable')
        for i in range(size.value // ctypes.sizeof(_CPU)):
            cpu = data[i]
            result[group * 64 + i] = (cpu.idle, cpu.kernel + cpu.user)
    return result


def percentages(before, after):
    values = []
    for index, (idle, total) in sorted(after.items()):
        old_idle, old_total = before.get(index, (idle, total))
        elapsed = total - old_total
        rest = idle - old_idle
        load = round(100 * (elapsed-rest) / elapsed, 1) if elapsed > 0 and 0 <= rest <= elapsed else None
        values.append(dict(index=index, load=load))
    return values


class CoreMonitor:
    def __init__(self):
        self.lock = threading.Lock()
        self.previous = {}
        self.stamp = float('-inf')
        self.values = []
        self.sample()

    def sample(self):
        with self.lock:
            now = time.monotonic()
            if now - self.stamp >= 0.8:
                try:
                    ticks = windows_ticks() if sys.platform == 'win32' else linux_ticks()
                except (OSError, ValueError, AttributeError, ctypes.ArgumentError):
                    ticks = {}
                self.values = percentages(self.previous, ticks)
                self.previous = ticks
                self.stamp = now
            return self.values
