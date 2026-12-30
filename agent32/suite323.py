"""Independent 32.3 tools snapshot in the active local profile. No remote connections."""
from datetime import date
import json
import re
import sqlite3

from fastapi import HTTPException, Request
from business322 import private, bounded
import ops324

CAP = 8 * 1024**2
MODULES = ('sales', 'studio', 'docs', 'browser', 'projects', 'tables')
FORMAT = 'mango-suite-323'


def empty():
    return dict(format=FORMAT, **{k: {} for k in MODULES})


# Match UTF-16 String.length and trim() in the three browser modules on both
# the write and read paths. Reject malformed inputs before touching the old row.
_SPACES = ('\t\n\v\f\r \xa0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006'
           '\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff')
_SAFE = (1 << 53) - 1
_MONEY = 100_000_000_000


def _check(ok):
    if not ok:
        raise ValueError


def _text(s, limit, required=False):
    _check(type(s) is str and len(s.encode('utf-16-le')) <= 2*limit)
    if required:
        _check(s.strip(_SPACES))


def _int(n, lo, hi):
    _check(type(n) in (int, float) and lo <= n <= hi and int(n) == n)


def _date(s):
    _check(type(s) is str and re.fullmatch(r'[1-9][0-9]{3}-[0-9]{2}-[0-9]{2}', s))
    date.fromisoformat(s)


def _record(r, ids):
    _check(type(r) is dict)
    key = r.get('id')
    _check(type(key) is str and re.fullmatch('[0-9a-f]{24}', key) and key not in ids)
    ids.add(key)


def _list(obj, field, limit):
    items = obj.get(field)
    _check(type(items) is list and len(items) <= limit)
    return items


def _sales(data):
    _check(data.keys() == {'ads', 'deals'})
    ids, ads = set(), set()
    for ad in _list(data, 'ads', 3000):
        _record(ad, ids)
        ads.add(ad['id'])
        _text(ad.get('title'), 140, True)
        for key, limit in [('city', 90), ('category', 90), ('condition', 120),
                           ('delivery', 240), ('details', 1800), ('description', 5000)]:
            _text(ad.get(key), limit)
        _check(ad.get('status') in ('draft', 'listed', 'archive'))
        _int(ad.get('price'), 1, _MONEY)
        _int(ad.get('cost'), 0, _MONEY)
        _int(ad.get('spend'), 0, _MONEY)
        _int(ad.get('views'), 0, 99_999_999)
        for q in _list(ad, 'quotes', 500):
            _record(q, ids)
            _text(q.get('source'), 180, True)
            _date(q.get('day'))
            _int(q.get('price'), 1, _MONEY)
    for d in _list(data, 'deals', 3000):
        _record(d, ids)
        _check(type(d.get('ad')) is str and d['ad'] in ads)
        _text(d.get('buyer'), 100, True)
        _text(d.get('contact'), 160)
        _text(d.get('note'), 1800)
        _check(d.get('stage') in ('lead', 'talk', 'booked', 'won', 'lost'))
        _date(d.get('day'))
        if d.get('next') != '':
            _date(d.get('next'))
        _int(d.get('price'), 1, _MONEY)
        _int(d.get('cost'), 0, _MONEY)
        _int(d.get('fee'), 0, _MONEY)


def _studio(data):
    p = data.get('preset')
    _check(len(data) == 1 and type(p) is dict and len(p) == 10)
    _check(p.get('shape') in ('square', 'portrait', 'story', 'landscape'))
    _check(p.get('layout') in ('upper', 'lower'))
    _check(p.get('style') in ('ink', 'paper', 'green'))
    _check(p.get('movement') in ('reveal', 'slide', 'light'))
    _check(p.get('seconds') in ('3', '5', '8'))
    _check(type(p.get('color')) is str and re.fullmatch('#[a-fA-F0-9]{6}', p['color']))
    _int(p.get('light'), -80, 80)
    _int(p.get('contrast'), -60, 80)
    _int(p.get('saturation'), 0, 200)
    _int(p.get('size'), 65, 140)


def _table(row):
    columns = _list(row, 'columns', 50)
    _check(columns)
    for name in columns:
        _text(name, 120, True)
    _check(len({s.strip(_SPACES).lower() for s in columns}) == len(columns))
    for cells in _list(row, 'rows', 10_000):
        _check(type(cells) is list and len(cells) == len(columns))
        for value in cells:
            _text(value, 20_000)


def validate(s):
    _check(type(s) is dict and s.keys() - {'ops'} == empty().keys() and s['format'] == FORMAT)
    _check(all(type(s[k]) is dict for k in MODULES))
    _check(len(json.dumps(s, ensure_ascii=False, separators=(',', ':'), allow_nan=False).encode()) <= CAP)
    if 'ops' in s:
        ops324.validate(s['ops'])
    if s['sales']:
        _sales(s['sales'])
    if s['studio']:
        _studio(s['studio'])
    for k in ('docs', 'projects', 'tables', 'browser'):
        if not s[k]:
            continue
        ids = set()
        for row in _list(s[k], 'items', 1000):
            _record(row, ids)
            _text(row.get('title'), 160, True)
            _int(row.get('time'), 1, 8_640_000_000_000_000)
            if k == 'tables':
                _table(row)
                continue
            _text(row.get('body'), 500_000, True)
            if k == 'docs':
                _text(row.get('version'), 80)
            if k == 'projects':
                for previous in _list(row, 'versions', 8):
                    _check(type(previous) is dict)
                    _text(previous.get('title'), 160, True)
                    _text(previous.get('body'), 500_000, True)
                    _int(previous.get('time'), -_SAFE, _SAFE)
    return s


def install(app, database):
    @app.api_route('/agent/api/business322/suite', methods=['GET','POST'])
    async def suite(request: Request):
        private(request)
        if request.headers.get('x-mango') != '1':
            raise HTTPException(403, 'Откройте раздел в Mango.')
        try:
            db = database()
            db.execute('CREATE TABLE IF NOT EXISTS suite323(id INTEGER PRIMARY KEY CHECK(id=1),rev INTEGER NOT NULL,body TEXT NOT NULL)')
            if request.method == 'GET':
                row = db.execute('SELECT rev,body FROM suite323 WHERE id=1').fetchone()
                return {'state': validate(json.loads(row[1])) if row else empty(), 'revision': row[0] if row else 0}
            version = request.headers.get('if-match', '')
            if not re.fullmatch('[0-9]{1,15}', version):
                raise HTTPException(428, 'Нет версии записи.')
            raw = (await bounded(request, CAP)).decode('utf-8')
            validate(json.loads(raw))
            rev = int(version)
            if rev:
                cur = db.execute('UPDATE suite323 SET rev=rev+1,body=? WHERE id=1 AND rev=?', (raw,rev))
            else:
                cur = db.execute('INSERT OR IGNORE INTO suite323 VALUES(1,1,?)', (raw,))
            if cur.rowcount != 1:
                raise HTTPException(409, 'Другая вкладка сохранила изменения. Скопируйте черновик и обновите страницу.')
            return {'revision':rev+1}
        except (ValueError, RecursionError, TypeError) as exc:
            raise HTTPException(422,'Проверьте данные инструментов. Запись отменена.') from exc
        except sqlite3.Error as exc:
            raise HTTPException(503,'Проверьте доступ к базе и место на диске.') from exc
