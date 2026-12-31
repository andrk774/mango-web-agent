"""Mango 38.1.1. Local request policy and profile-bound feature permissions."""
import json
import math
import re
import time

from project import check, dump, sha

FEATURES = {'model': 'Локальные модели', 'web': 'Web Agent и Artex'}


def accepts(headers, host, path):
    """HTTP/1.0 handler reads exactly one fixed-length body and closes the socket."""
    if not re.fullmatch('/api/[a-z]+', path):
        return False
    if headers.get_all('Host') != [host] or headers.get_all('Origin') != ['http://' + host]:
        return False
    if 'Transfer-Encoding' in headers or 'Content-Encoding' in headers:
        return False
    for name in ('Content-Length', 'Content-Type', 'X-Workshop', 'X-Draft', 'X-Reading', 'Sec-Fetch-Site'):
        if len(headers.get_all(name, [])) > 1:
            return False
    if not re.fullmatch('[0-9]{1,10}', headers.get('Content-Length', '')):
        return False
    if headers.get('Sec-Fetch-Site', 'same-origin') != 'same-origin':
        return False
    return path != '/api/hub' or bool(re.fullmatch(
        r'application/json(?:\s*;\s*charset\s*=\s*(?:utf-8|"utf-8"))?', headers.get('Content-Type', ''), re.I))


def request(raw):
    """Unambiguous JSON for the profile-bound Hub API."""
    def pairs(rows):
        obj = dict(rows)
        check(len(obj) == len(rows), 'Повторяется поле запроса.')
        return obj

    def number(value):
        n = float(value)
        check(math.isfinite(n), 'Недопустимое число.')
        return n

    try:
        value = json.loads(raw.decode('utf-8'), object_pairs_hook=pairs,
                           parse_float=number, parse_constant=number)
    except (UnicodeError, json.JSONDecodeError, RecursionError):
        raise ValueError('Нужен корректный JSON в UTF-8.') from None
    check(type(value) is dict and type(value.get('op')) is str)
    return value


def event(db, title, level='info'):
    data = dict(level=level, title=title, at=int(time.time()*1000))
    db.execute('INSERT INTO events(info) VALUES (?)', (dump(data),))
    db.execute('DELETE FROM events WHERE n <= (SELECT max(n)-100 FROM events)')


def policy(db):
    row = db.execute('SELECT value FROM settings WHERE id=3').fetchone()
    if row is None:
        return dict.fromkeys(FEATURES, True)
    values = json.loads(row[0])
    check(type(values) is dict and values.keys() == FEATURES.keys()
          and all(type(v) is bool for v in values.values()), 'Ошибка чтения разрешений профиля.')
    return values


def access(db, req):
    values = policy(db)
    key = req['key']
    check(key in FEATURES)
    if req['action'] == 'authorize380':
        if not values[key]:
            event(db, FEATURES[key] + ' · запрос отклонён', 'warn')
        return values[key]
    check(req.get('approved') is True and type(req.get('enabled')) is bool)
    check(req.get('expected') is values[key], 'Права уже изменились. Обновите проверку.')
    values[key] = req['enabled']
    db.execute('INSERT OR REPLACE INTO settings VALUES (3,?)', (json.dumps(values),))
    event(db, FEATURES[key] + (' · доступ разрешён' if values[key] else ' · доступ закрыт'))
    return values


def require(root, key):
    import guard376
    # Record a denied operation in its own committed transaction before raising.
    allowed = guard376.command(root, None, dict(action='authorize380', key=key))
    check(allowed, FEATURES[key] + ' · доступ закрыт в разделе «Защита → Безопасность».')


def require_current(app, key):
    import tasks367
    from identity import filespace
    with app.sync.guard:
        user = tasks367.profile(app)
        root = filespace(app.p) / ('hub37-' + sha(user.encode())[:32])
        check(root.resolve() == root and not root.is_symlink())
        if root.exists():
            require(root, key)


def status(root, app):
    import guard376
    from integrity3811 import verify
    local = guard376.command(root, None, dict(action='health380'))
    files = verify()
    return dict(platform='windows', version='38.1.1', policy=local['policy'], checks=[
        dict(id='storage', label='Хранилище защиты', ok=local['ok'],
             detail='Проверка SQLite и чтение параметров профиля.'),
        dict(id='offline', label='Режим без сети', ok=app.offline,
             detail='Для принудительной блокировки сети используйте Start-Mango-38.1.1-Offline.cmd.'
                    if not app.offline else 'Для этого запуска обмен с другими устройствами отключён.'),
        dict(id='integrity', label='Файлы программы', ok=files['ok'], detail=files['detail'])
    ])

