"""Profile-bound, revision-checked video autosave. Media are immutable 2 MiB chunks."""
import base64
import hashlib
import json
import re
from project import atomic, guarded, dump, check

CHUNK = 2 * 1024**2
MAX = 120 * 1024**2
SHA = re.compile('[0-9a-f]{64}')


def request(root, d):
    # Invoked with the Hub profile/session lock held. Never use a client file name.
    directory = root / 'video382'
    check(directory.resolve() == directory and not directory.is_symlink())
    directory.mkdir(exist_ok=True, mode=0o700)
    manifest = guarded(directory, 'project.json')
    current = {'rev': 0, 'chunks': []}
    if manifest.exists():
        check(manifest.stat().st_size <= 2*1024**2)
        current = json.loads(manifest.read_bytes())
    action = d['action']
    previous = current.pop('previous', {})
    if action == 'load':
        return current
    check(type(d['rev']) is int and d['rev'] == current['rev'],
          'Проект уже изменён в другой вкладке. Сохраните свою версию в файл.')
    if action == 'previous':
        return previous
    if action in ('put', 'get'):
        key = d['key']
        check(type(key) is str and SHA.fullmatch(key))
        path = guarded(directory, key)
        if action == 'get':
            source = previous if d.get('previous') is True else current
            check(key in source.get('chunks', []) and path.stat().st_size <= CHUNK)
            raw = path.read_bytes()
            check(hashlib.sha256(raw).hexdigest() == key, 'Повреждены медиа черновика.')
            return raw
        check(type(d['data']) is str and 0 < len(d['data']) <= (CHUNK+2)//3*4)
        data = base64.b64decode(d['data'], validate=True)
        check(0 < len(data) <= CHUNK and hashlib.sha256(data).hexdigest() == key)
        if not path.exists():
            check(sum(p.stat().st_size for p in directory.iterdir() if SHA.fullmatch(p.name)) + len(data) <= MAX*3,
                  'Нет места для временных медиа. Сохраните проект в файл.')
            atomic(path, data)
        elif path.stat().st_size != len(data) or path.read_bytes() != data:
            atomic(path, data)
        return {}
    keys = d['chunks']
    check(action == 'commit' and type(keys) is list and len(keys) <= 128)
    check(type(d['doc']) is str and len(d['doc'].encode()) <= 512*1024)
    size = 0
    verified = set()
    for key in keys:
        check(type(key) is str and SHA.fullmatch(key))
        length = guarded(directory, key).stat().st_size
        check(0 < length <= CHUNK)
        if key not in verified:
            check(hashlib.sha256(guarded(directory, key).read_bytes()).hexdigest() == key,
                  'Медиафайл повреждён. Изменения не записаны.')
            verified.add(key)
        size += length
    check(size <= MAX)
    data = dict(rev=current['rev'] + 1, doc=d['doc'], chunks=keys)
    # One atomic manifest owns both snapshots. A failed write leaves the old pair intact.
    if d.get('backup') is True and current['rev']:
        previous = current
    if previous:
        data['previous'] = previous
    encoded = dump(data)
    check(len(encoded) <= 2*1024**2)
    atomic(manifest, encoded)
    # A stale writer cannot commit after this point. Only remove our own blobs.
    keep = verified.union(previous.get('chunks', []))
    try:
        for path in directory.iterdir():
            if SHA.fullmatch(path.name) and path.name not in keep:
                guarded(directory, path.name).unlink(missing_ok=True)
    except OSError:
        pass
    return {'rev': data['rev']}
