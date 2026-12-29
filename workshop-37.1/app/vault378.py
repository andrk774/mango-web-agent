"""Profile-scoped copies, wrapped with current-user DPAPI. Only ciphertext crosses localhost."""
import base64
import ctypes as ct
from ctypes import wintypes
import hmac
import re
import sqlite3
import sys
from contextlib import closing

from project import check, guarded


class _Blob(ct.Structure):
    _fields_ = [('length', wintypes.DWORD), ('data', ct.c_void_p)]


def _blob(data):
    return _Blob(len(data), ct.cast(ct.create_string_buffer(data), ct.c_void_p))


def _protect(scope, payload, reading=False):
    # Explicit parameter widths are necessary for 64-bit LocalFree.
    dll = ct.WinDLL('crypt32', use_last_error=True)
    function = dll.CryptUnprotectData if reading else dll.CryptProtectData
    ptr = ct.POINTER(_Blob)
    function.argtypes = [ptr, ct.c_void_p, ptr, ct.c_void_p, ct.c_void_p, wintypes.DWORD, ptr]
    function.restype = wintypes.BOOL
    release = ct.WinDLL('kernel32').LocalFree
    release.argtypes, release.restype = [ct.c_void_p], ct.c_void_p
    source, entropy, result = _blob(payload), _blob(scope.encode('utf-8')), _Blob()
    # CRYPTPROTECT_UI_FORBIDDEN. Never use CRYPTPROTECT_LOCAL_MACHINE.
    check(function(ct.byref(source), None, ct.byref(entropy), None, None, 1, ct.byref(result)),
          'Windows не смогла открыть или сохранить данные. Проверьте учётную запись.')
    try:
        return ct.string_at(result.data, result.length)
    finally:
        ct.memset(result.data, 0, result.length)
        release(result.data)


def _decode(encoded, minimum, maximum):
    check(type(encoded) is str and len(encoded) <= 4*((maximum+2)//3))
    raw = base64.b64decode(encoded, validate=True)
    check(minimum <= len(raw) <= maximum)
    return raw


def _encode(value):
    return base64.b64encode(value).decode('ascii')


def command(root, request):
    check(sys.platform == 'win32', 'Для защищённой папки нужна Windows или Android.')
    check(type(request) is dict)
    op = request.get('action')
    database = guarded(root, 'vault378.sqlite3')
    for suffix in ('-journal', '-wal', '-shm'):
        guarded(root, database.name + suffix)
    scope = 'Mango.Vault378/' + root.name + '/'

    def wrap(label, data):
        return _protect(scope + label, data)

    def unwrap(label, data):
        return _protect(scope + label, data, True)

    with closing(sqlite3.connect(database, timeout=8)) as db, db:
        db.execute('BEGIN IMMEDIATE')
        db.execute('CREATE TABLE IF NOT EXISTS records(id TEXT PRIMARY KEY, meta BLOB NOT NULL, body BLOB)')
        row = db.execute("SELECT meta FROM records WHERE id='header'").fetchone()
        if op == 'create':
            check(not db.execute('SELECT 1 FROM records LIMIT 1').fetchone(),
                  'Папка уже создана. Закройте её и войдите заново.')
            auth = _decode(request.get('proof'), 32, 32)
            header = _decode(request.get('header'), 76, 76)
            db.execute("INSERT INTO records(id,meta) VALUES('header',?)", (wrap('header', auth+header),))
            return {}
        if op == 'header' and not row:
            check(not db.execute('SELECT 1 FROM records LIMIT 1').fetchone(), 'Нет заголовка папки.')
            return {'header': None}
        check(row is not None, 'Сначала создайте папку.')
        token = unwrap('header', row[0])
        check(len(token) == 108, 'Заголовок папки повреждён.')
        if op == 'header':
            return {'header': _encode(token[32:])}
        check(hmac.compare_digest(token[:32], _decode(request.get('proof'), 32, 32)),
              'Откройте защищённую папку заново.')
        if op == 'list':
            rows = db.execute("SELECT id,meta FROM records WHERE id!='header' ORDER BY rowid DESC")
            return {'items': [{'id': k, 'meta': _encode(unwrap(k+'/meta', m))} for k, m in rows]}
        key = request.get('id')
        check(type(key) is str and re.fullmatch('[0-9a-f]{32}', key))
        if op == 'put':
            meta = _decode(request.get('meta'), 29, 2048)
            body = _decode(request.get('data'), 28, 4*1024**2 + 28)
            count, size = db.execute("SELECT COUNT(*), COALESCE(SUM(length(body)),0) "
                                     "FROM records WHERE id!='header'").fetchone()
            stored = wrap(key+'/body', body)
            check(count < 64 and size+len(stored) <= 64*1024**2,
                  'Папка заполнена. Доступно до 64 копий и 64 МиБ зашифрованных данных.')
            db.execute('INSERT INTO records VALUES(?,?,?)', (key, wrap(key+'/meta', meta), stored))
            return {}
        if op == 'get':
            row = db.execute('SELECT body FROM records WHERE id=?', (key,)).fetchone()
            check(row is not None, 'Копия не найдена.')
            return {'data': _encode(unwrap(key+'/body', row[0]))}
        if op == 'remove':
            check(request.get('approved') is True)
            deleted = db.execute('DELETE FROM records WHERE id=?', (key,)).rowcount
            check(deleted == 1, 'Копия не найдена.')
            return {}
        raise ValueError('Неизвестное действие с защищённой папкой.')
