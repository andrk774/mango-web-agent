"""Preview and remove stale Mango scan / conversion scratch files only.

There is no operation taking a client-supplied path. This code does not
enumerate connected folders or the profile. The caller holds the hub lock.
"""
import hashlib
import os
from pathlib import Path
import re
import tempfile
import time

from desk378 import directory, plain
from project import check, uid


# Only the names written by clamwin377.scan and solid375.convert.
SCRATCH = {'av': ('sample.bin',), 'solid': ('part.stl', 'part.obj', 'part.glb', 'part.step')}
AGE = 24 * 3600
PREVIEW_SECONDS = 300
MAX_ITEMS = 100
MAX_BYTES = 256 * 1024**2


def _root():
    root = Path(tempfile.gettempdir())
    directory(root)
    if os.name == 'nt':
        check(not root.drive.startswith('\\'))
        import ctypes
        check(ctypes.windll.kernel32.GetDriveTypeW(str(root.anchor)) in (2, 3, 6))
    else:
        # Only a private per-user temp directory is eligible on POSIX.
        check(root.stat().st_uid == os.getuid() and not root.stat().st_mode & 0o022)
    return root


def _stamp(st):
    return st.st_dev, st.st_ino, st.st_size, st.st_mtime_ns


def _candidate(path, cutoff):
    directory(path.parent)
    info = plain(path)
    check(info.st_mtime <= cutoff and info.st_ino)
    return _stamp(info)


def _digest(stream, stamp):
    check(_stamp(os.fstat(stream.fileno())) == stamp)
    sha = hashlib.sha256()
    remaining = stamp[2]
    while remaining:
        block = stream.read(min(65536, remaining))
        check(block)
        sha.update(block)
        remaining -= len(block)
    check(_stamp(os.fstat(stream.fileno())) == stamp and not stream.read(1))
    return sha.digest()


def _preview():
    index = {}
    remaining = MAX_BYTES
    limited = False
    try:
        root = _root()
        cutoff = time.time() - AGE
        with os.scandir(root) as entries:
            for i, entry in enumerate(entries):
                if i >= 25000 or len(index) >= MAX_ITEMS:
                    limited = True
                    break
                match = re.fullmatch(r'mango-(av|solid)-[a-z0-9_]{8}', entry.name)
                if not match:
                    continue
                folder = Path(entry.path)
                try:
                    directory(folder)
                    if folder.stat().st_mtime > cutoff:
                        continue
                    allowed = SCRATCH[match[1]]
                    # Skip a directory containing anything Mango did not put there.
                    with os.scandir(folder) as children:
                        if any(c.name not in allowed for c in children):
                            continue
                except (OSError, ValueError, RuntimeError):
                    continue
                for name in allowed:
                    if len(index) >= MAX_ITEMS:
                        limited = True
                        break
                    path = folder / name
                    try:
                        stamp = _candidate(path, cutoff)
                        if stamp[2] > remaining:
                            limited = True
                            continue
                        remaining -= stamp[2]
                        with path.open('rb') as stream:
                            index[uid()] = path, stamp, _digest(stream, stamp)
                    except FileNotFoundError:
                        continue
                    except (OSError, ValueError, RuntimeError):
                        limited = True
    except (OSError, ValueError, RuntimeError):
        return {}, False, False
    return index, True, limited


def _delete_win(path, stamp, digest):
    """Bind validation and deletion to one Windows file object."""
    import ctypes as c
    from ctypes import wintypes as w
    import msvcrt
    kernel = c.WinDLL('kernel32', use_last_error=True)
    open_file = kernel.CreateFileW
    open_file.argtypes = [w.LPCWSTR, w.DWORD, w.DWORD, w.LPVOID, w.DWORD, w.DWORD, w.HANDLE]
    open_file.restype = w.HANDLE
    mark = kernel.SetFileInformationByHandle
    mark.argtypes = [w.HANDLE, c.c_int, w.LPVOID, w.DWORD]
    mark.restype = w.BOOL
    # GENERIC_READ | DELETE, exclusive, OPEN_EXISTING, OPEN_REPARSE_POINT.
    handle = open_file(str(path), 0x80010000, 0, None, 3, 0x00200000, None)
    if handle == w.HANDLE(-1).value:
        raise c.WinError(c.get_last_error())
    try:
        fd = msvcrt.open_osfhandle(handle, os.O_RDONLY | os.O_BINARY)
    except OSError:
        kernel.CloseHandle(w.HANDLE(handle))
        raise
    try:
        info = os.fstat(fd)
        check(info.st_nlink == 1 and _stamp(info) == stamp)
        with os.fdopen(fd, 'rb', closefd=False) as stream:
            check(_digest(stream, stamp) == digest)
        delete = w.BOOLEAN(1)
        if not mark(handle, 4, c.byref(delete), c.sizeof(delete)):  # FileDispositionInfo
            raise c.WinError(c.get_last_error())
    finally:
        os.close(fd)


def _remove(path, stamp, digest):
    check(_root() == path.parent.parent)
    check(_candidate(path, time.time() - AGE) == stamp)
    if os.name == 'nt':
        _delete_win(path, stamp, digest)
    else:
        fd = os.open(path.parent, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
        try:
            with os.fdopen(os.open(path.name, os.O_RDONLY | os.O_NOFOLLOW, dir_fd=fd), 'rb') as stream:
                check(_digest(stream, stamp) == digest)
            info = os.stat(path.name, dir_fd=fd, follow_symlinks=False)
            check(info.st_nlink == 1 and _stamp(info) == stamp)
            os.unlink(path.name, dir_fd=fd)
        finally:
            os.close(fd)
    # Never recurse. rmdir only succeeds after the last item is removed.
    try:
        path.parent.rmdir()
    except OSError:
        pass


def cache(workspace, req):
    if req['action'] == 'cachePreview':
        index, supported, limited = _preview()
        workspace.scratch379 = time.monotonic(), index
        items = [{'id': token, 'name': path.parent.name + '/' + path.name, 'size': stamp[2]}
                 for token, (path, stamp, _) in index.items()]
        return {'items': items, 'supported': supported, 'limited': limited}
    check(req['action'] == 'cacheClean')
    at, index = getattr(workspace, 'scratch379', (0, {}))
    workspace.scratch379 = (0, {})  # one use even if a stale selection is sent
    ids = req.get('ids')
    check(type(ids) is list and 0 < len(ids) <= MAX_ITEMS
          and all(type(key) is str and key in index for key in ids)
          and len(set(ids)) == len(ids) and time.monotonic() - at < PREVIEW_SECONDS,
          'Обновите список временных файлов и подтвердите выбор заново.')
    count = removed = 0
    for key in ids:
        path, stamp, digest = index[key]
        try:
            _remove(path, stamp, digest)
            count += 1
            removed += stamp[2]
        except (OSError, ValueError, RuntimeError):
            continue  # item changed, locked or no longer accessible
    return {'count': count, 'bytes': removed}
