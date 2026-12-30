"""Mango desktop telemetry. No administrator access, remote counters or shell commands.

A sample is taken only on demand. Keep at most two sets of cumulative counters
(the machine and, optionally, its processes). A missing measurement is None.
"""
import ctypes as c
import math
import os
from pathlib import Path
import re
import shutil
import sys
import threading
import time

_WINDOWS = sys.platform == 'win32'
_LOCK = threading.Lock()
_MIN_INTERVAL = 0.75
_MAX_ROWS = 1024
_last_open = float('-inf')


def _label(value):
    # Display names only, never command lines, parameters or file locations.
    return re.sub(r'[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069\ud800-\udfff]', '', value)[:160].strip()


def _percent(delta, total):
    if delta < 0 or total <= 0:
        return None
    return round(min(100., 100. * delta / total), 1)


def _rate(previous, current, seconds):
    if current is None or previous is None or current < previous or seconds <= 0:
        return None
    return round((current - previous) / seconds)


def _busiest(engines):
    """A Windows GPU counter is per process per physical engine. Sum the
    processes sharing an engine, then show the busiest engine across GPUs."""
    totals = {}
    for instance, value in engines:
        name = re.sub(r'^pid_\d+_', '', instance.lower())
        totals[name] = totals.get(name, 0.) + value
    return _percent(max(totals.values()), 100) if totals else None


if _WINDOWS:
    from ctypes import wintypes as w
    import winreg

    def _dll(name):
        return c.WinDLL(name, winmode=0x800)  # LOAD_LIBRARY_SEARCH_SYSTEM32

    _kernel = _dll('kernel32')

    class _Memory(c.Structure):
        _fields_ = [('length', w.DWORD), ('load', w.DWORD), ('total', c.c_uint64),
                    ('available', c.c_uint64), ('reserved', c.c_uint64 * 5)]

    class _Entry(c.Structure):  # PROCESSENTRY32W
        _fields_ = [('size', w.DWORD), ('use', w.DWORD), ('pid', w.DWORD),
                    ('heap', c.c_size_t), ('module', w.DWORD), ('threads', w.DWORD),
                    ('parent', w.DWORD), ('priority', w.LONG), ('flags', w.DWORD),
                    ('name', w.WCHAR * 260)]

    class _ProcessMemory(c.Structure):
        _fields_ = [('size', w.DWORD), ('faults', w.DWORD), ('peak', c.c_size_t),
                    ('resident', c.c_size_t), ('reserved', c.c_size_t * 6)]

    class _Value(c.Structure):  # PDH_FMT_COUNTERVALUE with PDH_FMT_DOUBLE
        _fields_ = [('status', w.DWORD), ('value', c.c_double)]

    class _Counter(c.Structure):
        _fields_ = [('name', w.LPWSTR), ('data', _Value)]

    class _Owner(c.Structure):  # RM_PROCESS_INFO, starts with RM_UNIQUE_PROCESS
        _fields_ = [('pid', w.DWORD), ('start', w.FILETIME), ('app', w.WCHAR * 256),
                    ('service', w.WCHAR * 64), ('kind', w.DWORD), ('state', w.DWORD),
                    ('session', w.DWORD), ('restartable', w.BOOL)]

    _kernel.CreateToolhelp32Snapshot.restype = w.HANDLE
    _kernel.OpenProcess.restype = w.HANDLE
    _kernel.CloseHandle.argtypes = [w.HANDLE]
    _kernel.Process32FirstW.argtypes = [w.HANDLE, c.POINTER(_Entry)]
    _kernel.Process32NextW.argtypes = [w.HANDLE, c.POINTER(_Entry)]
    _kernel.GetProcessTimes.argtypes = [w.HANDLE] + [c.POINTER(c.c_uint64)] * 4
    _kernel.K32GetProcessMemoryInfo.argtypes = [w.HANDLE, c.POINTER(_ProcessMemory), w.DWORD]


def _system_dir():
    path = c.create_unicode_buffer(1024)
    if not 0 < _kernel.GetSystemDirectoryW(path, len(path)) < len(path):
        raise OSError('Windows system directory')
    return Path(path.value)


def _windows_processes():
    """Never request process manipulation or memory read/write access."""
    table = _kernel.CreateToolhelp32Snapshot(2, 0)  # TH32CS_SNAPPROCESS
    if not table or table == c.c_void_p(-1).value:
        return []
    rows = []
    try:
        entry = _Entry()
        entry.size = c.sizeof(entry)
        ok = _kernel.Process32FirstW(table, c.byref(entry))
        while ok:
            pid = entry.pid
            if pid:
                resident = ticks = birth = None
                handle = _kernel.OpenProcess(0x1000, False, pid)  # QUERY_LIMITED_INFORMATION
                if handle:
                    try:
                        times = [c.c_uint64() for _ in range(4)]
                        if _kernel.GetProcessTimes(handle, *(c.byref(t) for t in times)):
                            birth = times[0].value
                            ticks = times[2].value + times[3].value
                        mem = _ProcessMemory()
                        mem.size = c.sizeof(mem)
                        if _kernel.K32GetProcessMemoryInfo(handle, c.byref(mem), mem.size):
                            resident = mem.resident
                    finally:
                        _kernel.CloseHandle(handle)
                rows.append((pid, _label(entry.name), birth, ticks, resident))
            ok = _kernel.Process32NextW(table, c.byref(entry))
    finally:
        _kernel.CloseHandle(table)
    return rows


class _Performance:
    """Local English counter names also work on localized Windows installations."""
    paths = {
        'readBps': r'\PhysicalDisk(_Total)\Disk Read Bytes/sec',
        'writeBps': r'\PhysicalDisk(_Total)\Disk Write Bytes/sec',
        'rxBps': r'\Network Interface(*)\Bytes Received/sec',
        'txBps': r'\Network Interface(*)\Bytes Sent/sec',
        'gpu': r'\GPU Engine(*)\Utilization Percentage',
    }

    def __init__(self):
        self.query = c.c_void_p()
        self.counters = {}
        self.ready = False
        self.pdh = _dll('pdh')
        if self.pdh.PdhOpenQueryW(None, c.c_size_t(0), c.byref(self.query)):
            return
        for key, path in self.paths.items():
            handle = c.c_void_p()
            if not self.pdh.PdhAddEnglishCounterW(self.query, path, c.c_size_t(0), c.byref(handle)):
                self.counters[key] = handle

    def close(self):
        if self.query:
            self.pdh.PdhCloseQuery(self.query)
            self.query = c.c_void_p()

    def _array(self, handle):
        size, count = w.DWORD(), w.DWORD()
        get = self.pdh.PdhGetFormattedCounterArrayW
        # PDH_MORE_DATA is 0x800007D2. Retry once if processes changed.
        for _ in range(2):
            result = get(handle, 0x200, c.byref(size), c.byref(count), None)
            if result & 0xffffffff != 0x800007D2 or not 0 < size.value <= 4 * 1024**2:
                return []
            buf = c.create_string_buffer(size.value)
            result = get(handle, 0x200, c.byref(size), c.byref(count), buf)
            if result:
                continue
            if count.value * c.sizeof(_Counter) > len(buf):
                return []
            rows = (_Counter * count.value).from_buffer(buf)
            return [(item.name, item.data.value) for item in rows
                    if item.name and item.data.status in (0, 1) and
                    math.isfinite(item.data.value) and item.data.value >= 0]
        return []

    def read(self):
        if not self.counters or self.pdh.PdhCollectQueryData(self.query):
            self.ready = False
            return {}
        if not self.ready:
            self.ready = True
            return {}
        data = {}
        for key, handle in self.counters.items():
            if '*' in self.paths[key]:
                readings = self._array(handle)
                if readings:
                    data[key] = _busiest(readings) if key == 'gpu' else round(sum(v for _, v in readings))
            else:
                value = _Value()
                if (not self.pdh.PdhGetFormattedCounterValue(handle, 0x200, None, c.byref(value))
                        and value.status in (0, 1) and math.isfinite(value.value) and value.value >= 0):
                    data[key] = round(value.value)
        return data


def _windows_sample():
    result = {}
    ram = _Memory()
    ram.length = c.sizeof(ram)
    if _kernel.GlobalMemoryStatusEx(c.byref(ram)):
        result.update(ramTotal=ram.total, ramUsed=ram.total-ram.available)
    idle, kernel, user = c.c_uint64(), c.c_uint64(), c.c_uint64()
    if _kernel.GetSystemTimes(c.byref(idle), c.byref(kernel), c.byref(user)):
        result.update(idle=idle.value, total=kernel.value+user.value)
    return result


def _linux_processes():
    rows = []
    page = os.sysconf('SC_PAGE_SIZE')
    for entry in Path('/proc').iterdir():
        if not entry.name.isdigit():
            continue
        try:
            raw = (entry / 'stat').read_text(errors='replace')
            # comm (field 2) can contain spaces and closing parentheses.
            name = raw[raw.index('(')+1:raw.rindex(')')]
            data = raw[raw.rindex(')')+1:].split()
            rows.append((int(entry.name), _label(name), int(data[19]),
                         int(data[11]) + int(data[12]), int(data[21]) * page))
        except (OSError, ValueError, IndexError):
            continue  # exited or protected
    return rows


def _linux_sample():
    result = {}
    try:
        values = list(map(int, Path('/proc/stat').read_text().splitlines()[0].split()[1:9]))
        result.update(total=sum(values), idle=values[3]+values[4])
    except (OSError, IndexError, ValueError):
        pass
    try:
        info = {item[0]: int(item[1])*1024 for line in Path('/proc/meminfo').read_text().splitlines()
                if (item := line.split()) and item[0] in ('MemAvailable:', 'MemTotal:')}
        total = info['MemTotal:']
        result.update(ramTotal=total, ramUsed=total-info['MemAvailable:'])
    except (OSError, IndexError, ValueError, KeyError):
        pass
    try:
        devices = {entry.name for entry in Path('/sys/block').iterdir() if not
                   entry.name.startswith(('ram', 'loop', 'dm-', 'md', 'zram'))}
        io = [line.split() for line in Path('/proc/diskstats').read_text().splitlines()]
        disks = [item for item in io if item[2] in devices]
        if disks:
            result.update(readBps=sum(int(item[5]) for item in disks)*512,
                          writeBps=sum(int(item[9]) for item in disks)*512)
    except (OSError, IndexError, ValueError):
        pass
    try:
        network = [line.rsplit(':', 1) for line in Path('/proc/net/dev').read_text().splitlines()[2:]]
        network = [values.split() for name, values in network if name.strip() != 'lo']
        if network:
            result.update(rxBps=sum(int(row[0]) for row in network),
                          txBps=sum(int(row[8]) for row in network))
    except (OSError, IndexError, ValueError):
        pass
    return result


class _Monitor:
    def __init__(self):
        self.machine = {}
        self.details = {}
        self.machine_at = self.detail_at = -math.inf
        self.total = 0
        self.previous = {}
        self.process_ticks = {}
        self.perf = None

    def close(self):
        if self.perf:
            self.perf.close()
            self.perf = None

    def _system(self, now):
        gap = now - self.machine_at
        if gap < _MIN_INTERVAL:
            return
        data = dict(platform='windows' if _WINDOWS else 'linux', scope='system', cpu=None, gpu=None,
                    ramUsed=None, ramTotal=None, diskUsed=None, diskTotal=None,
                    readBps=None, writeBps=None, rxBps=None, txBps=None)
        try:
            usage = shutil.disk_usage(_system_dir() if _WINDOWS else Path(__file__).parent)
            data.update(diskUsed=usage.used, diskTotal=usage.total)
        except OSError:
            pass
        counters = _windows_sample() if _WINDOWS else _linux_sample()
        for key in ('ramTotal', 'ramUsed'):
            data[key] = counters.get(key)
        # Do not present a multi-hour average as a current reading after sleep.
        if gap > 90:
            self.close()
            self.previous = {}
        if 'total' in counters and 'total' in self.previous:
            total = counters['total'] - self.previous['total']
            idle = counters['idle'] - self.previous['idle']
            if idle >= 0:
                data['cpu'] = _percent(total-idle, total)
        if _WINDOWS:
            try:
                if self.perf is None:
                    self.perf = _Performance()
                data.update(self.perf.read())
            except (OSError, AttributeError, ValueError):
                self.close()
        else:
            for key in ('readBps', 'writeBps', 'rxBps', 'txBps'):
                data[key] = _rate(self.previous.get(key), counters.get(key), gap)
        self.machine = data
        self.machine_at = now
        self.previous = counters

    def _processes(self, now):
        if now-self.detail_at < _MIN_INTERVAL:
            return
        raw = _windows_processes() if _WINDOWS else _linux_processes()
        ticks, rows = {}, []
        # The total CPU denominator belongs to this process sample, even
        # when several machine-only refreshes occurred in between.
        total = self.previous.get('total')
        if total is not None and self.total and now-self.detail_at <= 90:
            delta = total-self.total
        else:
            delta = 0
        for pid, name, born, usage, ram in raw:
            cpu = None
            if usage is not None and born is not None:
                key = (pid, born)
                before = self.process_ticks.get(key)
                if before is not None:
                    cpu = _percent(usage-before, delta)
                ticks[key] = usage
            rows.append(dict(pid=pid, name=name or str(pid), cpu=cpu, ram=ram))
        self.total = total
        self.process_ticks = ticks
        rows.sort(key=lambda row: (row['cpu'] or 0, row['ram'] or 0), reverse=True)
        self.details = dict(processCount=len(rows), processes=rows[:_MAX_ROWS])
        self.detail_at = now

    def sample(self, detail):
        now = time.monotonic()
        self._system(now)
        if detail:
            self._processes(now)
            return {**self.machine, **self.details}
        return dict(self.machine, processes=[], processCount=None)


_monitor = _Monitor()
if _WINDOWS:
    import atexit
    atexit.register(_monitor.close)


def snapshot(detail=True):
    """Return counters in bytes, bytes/sec and 0..100% of machine capacity."""
    if type(detail) is not bool:
        raise ValueError('Неверный режим диспетчера.')
    with _LOCK:
        return _monitor.sample(detail)


def _approval(value):
    # StartupApproved is not a public API. Only recognize common values
    # with the expected layout. Settings remain the authoritative source.
    if isinstance(value, bytes) and len(value) == 12:
        return {2: True, 3: False}.get(int.from_bytes(value[:4], 'little'))
    return None


def _startup_state(hive, group, name):
    key = r'Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved' + '\\' + group
    try:
        with winreg.OpenKey(hive, key) as state:
            return _approval(winreg.QueryValueEx(state, name)[0])
    except OSError:
        return None


def startup():
    """List common Run registry entries. No command string leaves this function."""
    items = []
    if _WINDOWS:
        run = r'Software\Microsoft\Windows\CurrentVersion\Run'
        for hive, label, view, group in (
            (winreg.HKEY_CURRENT_USER, 'Пользователь', 0, 'Run'),
            (winreg.HKEY_LOCAL_MACHINE, 'Компьютер', winreg.KEY_WOW64_64KEY, 'Run'),
            (winreg.HKEY_LOCAL_MACHINE, 'Компьютер · 32 бит', winreg.KEY_WOW64_32KEY, 'Run32'),
        ):
            try:
                with winreg.OpenKey(hive, run, 0, winreg.KEY_QUERY_VALUE | view) as key:
                    for index in range(256):
                        try:
                            name, _, kind = winreg.EnumValue(key, index)
                        except OSError:
                            break
                        if kind in (winreg.REG_SZ, winreg.REG_EXPAND_SZ) and _label(name):
                            items.append(dict(name=_label(name), source=label,
                                              enabled=_startup_state(hive, group, name)))
            except OSError:
                continue
    return dict(items=sorted(items, key=lambda item: item['name'].casefold()), supported=_WINDOWS)


def open_settings(target):
    """Local, explicitly requested OS interfaces. No external URL, arguments or path."""
    global _last_open
    if target not in ('startup', 'tasks'):
        raise ValueError('Неизвестный раздел Windows.')
    if not _WINDOWS:
        return {'opened': False}
    with _LOCK:
        now = time.monotonic()
        if now-_last_open < 2:
            return {'opened': False}
        _last_open = now
    try:
        directory = _system_dir()
        path = 'ms-settings:startupapps' if target == 'startup' else str(directory / 'Taskmgr.exe')
        os.startfile(path, cwd=str(directory))
        return {'opened': True}
    except OSError:
        return {'opened': False}


def _owners(path):
    """Ask Windows Restart Manager only for the list of apps using one file."""
    manager = _dll('rstrtmgr')
    session = w.DWORD()
    key = c.create_unicode_buffer(33)
    if manager.RmStartSession(c.byref(session), 0, key):
        return None
    try:
        paths = (w.LPCWSTR * 1)(str(path))
        if manager.RmRegisterResources(session, 1, paths, 0, None, 0, None):
            return None
        need, count, reasons = w.UINT(), w.UINT(), w.DWORD()
        records = None
        for _ in range(3):
            status = manager.RmGetList(session, c.byref(need), c.byref(count),
                                       records, c.byref(reasons))
            if status == 234 and 0 < need.value <= 1024:  # ERROR_MORE_DATA
                count.value = need.value
                records = (_Owner * count.value)()
                continue
            if status:
                return None
            return [dict(pid=owner.pid, name=_label(owner.app) or str(owner.pid))
                    for owner in (records or [])[:count.value]]
        return None
    finally:
        manager.RmEndSession(session)


def locks(workspace, key):
    """Accept a grant-bound desk ID only. Do not return any paths, read a
    file's contents, request process shutdown, or change sharing permissions.
    """
    from desk378 import directory, plain
    if not isinstance(key, str) or key not in workspace.index:
        raise ValueError('Файл недоступен. Обновите список.')
    path, root, before, grant = workspace.index[key]
    if workspace.get('folders')['data'].get(grant) != str(root) or not path.is_relative_to(root):
        raise ValueError('Доступ к папке отозван.')
    directory(path.parent)
    actual = plain(path)
    if (not os.path.samestat(actual, before) or actual.st_size != before.st_size or
            actual.st_mtime_ns != before.st_mtime_ns):
        raise ValueError('Файл изменился. Обновите список.')
    items = None
    if _WINDOWS:
        try:
            items = _owners(path)
        except (AttributeError, OSError):
            pass
    return dict(items=items or [], supported=items is not None)
