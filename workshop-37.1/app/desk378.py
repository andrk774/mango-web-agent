"""Profile-local workspace. Only an OS picker may grant read access to a directory."""
import ctypes
import json
import os
import re
from pathlib import Path
import stat
import sys
import threading
import time

from project import atomic, check, dump, guarded, sha, uid

MAX_FILES = 500
MAX_READ = 32 * 1024 ** 2
LIMITS = {'metrics379':128*1024, 'board': 512*1024, 'widgets': 256*1024, 'wall': 1400*1024}


def choose():
    """Run on a dedicated STA thread. No network or filesystem path from the UI."""
    if sys.platform != 'win32':
        raise ValueError('Системный диалог папки доступен в Windows.')
    from ctypes import wintypes as w
    class Browse(ctypes.Structure):
        _fields_ = [('owner', w.HWND), ('root', ctypes.c_void_p), ('display', w.LPWSTR),
                    ('title', w.LPCWSTR), ('flags', w.UINT), ('callback', ctypes.c_void_p),
                    ('param', w.LPARAM), ('image', ctypes.c_int)]
    ole, shell = ctypes.windll.ole32, ctypes.windll.shell32
    check(ole.CoInitializeEx(None, 2) in (0, 1))
    ptr = None
    try:
        buf = ctypes.create_unicode_buffer(260)
        request = Browse(None, None, buf, 'Mango · выберите локальную папку для чтения', 0x01|0x40|0x200)
        shell.SHBrowseForFolderW.argtypes = [ctypes.POINTER(Browse)]
        shell.SHBrowseForFolderW.restype = ctypes.c_void_p
        ptr = shell.SHBrowseForFolderW(ctypes.byref(request))
        if not ptr:
            return None
        check(shell.SHGetPathFromIDListW(ctypes.c_void_p(ptr), buf))
        path = Path(buf.value)
        check(path.drive and not path.drive.startswith('\\\\') and
              ctypes.windll.kernel32.GetDriveTypeW(str(path.anchor)) in (2,3,6),
              'Выберите папку на локальном диске.')
        return str(path)
    finally:
        if ptr:
            ole.CoTaskMemFree(ctypes.c_void_p(ptr))
        ole.CoUninitialize()


def plain(path, folder=False):
    status = path.lstat()
    check(not getattr(status,'st_file_attributes',0) & stat.FILE_ATTRIBUTE_REPARSE_POINT)
    check(stat.S_ISDIR(status.st_mode) if folder else stat.S_ISREG(status.st_mode) and status.st_nlink == 1)
    return status


def directory(path):
    check(path.is_absolute() and path != path.parent and path.resolve(strict=True)==path)
    for part in (path, *path.parents):
        plain(part, True)


class Workspace:
    def __init__(self, root):
        self.root = root
        self.index = {}
        self.picker = None

    def get(self, key):
        file = guarded(self.root, 'desk378-'+key+'.json')
        if not file.exists():
            return {'rev':0,'data':{}}
        limit=LIMITS.get(key,65536)
        with file.open('rb') as f:
            raw=f.read(limit+129)
        check(len(raw)<=limit+128)
        record=json.loads(raw)
        check(type(record)==dict and record.keys()=={'rev','data'} and
              type(record['rev'])==int and record['rev']>=0 and
              type(record['data'])==dict and len(dump(record['data']))<=limit)
        if key=='folders':
            check(len(record['data'])<=8)
            for id,path in record['data'].items():
                check(re.fullmatch('[0-9a-f]{32}',id) and type(path)==str and
                      not path.startswith(('//',chr(92)*2)) and Path(path).is_absolute()
                      and '..' not in Path(path).parts and Path(path)!=Path(path).parent)
        return record

    def put(self, key, data, rev):
        check(type(data)==dict and len(dump(data))<=LIMITS.get(key, 65536),'Слишком много данных рабочего стола.')
        check(type(rev)==int and self.get(key)['rev']==rev,'В другой вкладке данные изменились. Откройте рабочий стол заново.')
        atomic(guarded(self.root,'desk378-'+key+'.json'),dump({'rev':rev+1,'data':data}))
        return {'rev':rev+1}

    def pick(self):
        check(self.picker is None or (self.picker['done'] and time.monotonic()-self.picker['start']>60),
              'Диалог уже открыт. Завершите выбор папки.')
        result = self.picker = dict(id=uid(),done=False,start=time.monotonic())
        def task():
            try:
                result['path'] = choose()
            except Exception:
                result['error'] = True
            finally:
                result['done'] = True
        threading.Thread(target=task,daemon=True).start()
        return {'ticket':result['id']}

    def folders(self, req):
        collection = self.get('folders')
        folders = collection['data']
        op = req['action']
        if op=='selected':
            state=self.picker
            check(state and req.get('ticket')==state['id'])
            if not state['done']:
                return {'waiting':True}
            self.picker=None
            check(not state.get('error'),'Не удалось открыть папку. Выберите локальный каталог.')
            if not state.get('path'):
                return {'cancelled':True}
            directory(Path(state['path']))
            if state['path'] not in folders.values():
                check(len(folders)<8,'Подключено восемь папок. Сначала отключите одну из них.')
                folders[uid()]=state['path']
                self.put('folders',folders,collection['rev'])
        elif op=='detach':
            check(req.get('id') in folders)
            del folders[req['id']]
            self.put('folders',folders,collection['rev'])
        else:
            check(op=='list')
        self.index={}
        groups=[]
        files=[]
        for key, source in folders.items():
            root=Path(source)
            record={'id':key,'name':root.name,'available':False,'limited':False}
            groups.append(record)
            try:
                directory(root)
            except (ValueError,OSError,RuntimeError):
                continue
            record['available']=True
            pending=[(root,0)]
            seen=0
            while pending and seen<1500 and len(files)<MAX_FILES:
                path,depth=pending.pop()
                try:
                    directory(path)
                    with os.scandir(path) as entries:
                        for entry in entries:
                            seen+=1
                            if seen>1500 or len(files)>=MAX_FILES:
                                record['limited']=True
                                break
                            if entry.name.startswith('.') or entry.is_symlink():
                                continue
                            item=Path(entry.path)
                            try:
                                if entry.is_dir(follow_symlinks=False):
                                    plain(item,True)
                                    if depth<8:
                                        pending.append((item,depth+1))
                                    else:
                                        record['limited']=True
                                    continue
                                s=plain(item)
                                rel=item.relative_to(root).as_posix()
                                rel.encode('utf-8')
                            except (ValueError,OSError,RuntimeError):
                                record['limited']=True
                                continue
                            token=sha((key+'/'+rel).encode())[:32]
                            self.index[token]=(item,root,s,key)
                            files.append(dict(id=token,name=item.name,folder=key,path=rel,size=s.st_size))
                except (ValueError,OSError,RuntimeError):
                    record['limited']=True
            if pending:
                record['limited']=True
        return dict(folders=groups,files=files)

    def read(self, key):
        check(key in self.index,'Файл недоступен. Обновите список.')
        path,root,before,grant=self.index[key]
        check(self.get('folders')['data'].get(grant)==str(root),'Доступ к папке отозван.')
        directory(path.parent)
        check(path.is_relative_to(root))
        s=plain(path)
        check(s.st_size<=MAX_READ,'Лимит проверки — 32 МиБ.')
        with path.open('rb') as f:
            st=os.fstat(f.fileno())
            check(os.path.samestat(s,st) and os.path.samestat(st,before) and
                  before.st_mtime_ns==st.st_mtime_ns and before.st_size==st.st_size,
                  'Файл изменился. Обновите список.')
            data=f.read(MAX_READ+1)
            check(len(data)==st.st_size and os.fstat(f.fileno()).st_mtime_ns==st.st_mtime_ns)
            return data

    def command(self, req):
        op=req.get('action')
        if op in ('cachePreview','cacheClean'):
            import space379
            return space379.cache(self,req)
        if op in ('get','put'):
            key=req.get('key')
            check(key in LIMITS)
            if op=='get':
                return self.get(key)
            return self.put(key,req.get('data'),req.get('rev'))
        if op=='pick':
            return self.pick()
        if op=='read':
            return self.read(req.get('id'))
        return self.folders(req)
