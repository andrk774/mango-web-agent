"""Business workspace. Data belongs to the current Hub project and local identity."""
from contextlib import closing
import csv
import datetime as dt
import json
import re
import sqlite3
from collections import Counter

from project import check, dump, guarded, now, text, uid
from formats372 import csv_reader

STATES = ('new', 'contact', 'wait', 'book', 'done', 'cancel')
TITLES = dict(zip(STATES, ('Заявка', 'Нужен контакт', 'Лист ожидания',
                          'Запись', 'Выполнено', 'Отмена')))
DEFAULT = [
    dict(event='new', condition='missing', action='clarify', value=''),
    dict(event='book', condition='all', action='remind', value='60'),
    dict(event='done', condition='all', action='draft', value='Спасибо за визит! Будем рады обратной связи.')
]
FILE = 'business372.sqlite3'


def field(s, n=100):
    check(isinstance(s, str))
    return text(s, n) if s.strip() else ''


def date_time(raw):
    check(isinstance(raw, str) and re.fullmatch(r'20\d\d-\d\d-\d\dT\d\d:\d\d', raw),
          'Укажите дату и время в 2000–2099 годах')
    try:
        return dt.datetime.strptime(raw, '%Y-%m-%dT%H:%M')
    except ValueError:
        raise ValueError('Проверьте дату и время') from None


def money(s):
    check(isinstance(s, str), 'Введите сумму в рублях')
    s = s.strip().replace(',', '.')
    check(re.fullmatch(r'\d{1,9}(?:\.\d{1,2})?', s), 'Введите сумму от 0 до 999 999 999,99 ₽')
    major, _, frac = s.partition('.')
    return int(major) * 100 + int(frac.ljust(2, '0'))


def validate_rules(rows):
    check(type(rows) is list and len(rows) <= 24, 'Допустимо до 24 правил')
    result = []
    for row in rows:
        check(type(row) is dict)
        event, cond, act = (row[k] for k in ('event', 'condition', 'action'))
        check(event in STATES and cond in ('all', 'known', 'missing', 'paid'))
        check(act in ('clarify', 'remind', 'owner', 'draft', 'task'), 'Неизвестное действие')
        val = field(row.get('value', ''), 400)
        if act == 'remind':
            check(event == 'book' and re.fullmatch(r'\d{1,5}', val) and 0 <= int(val) <= 10080,
                  'Для напоминания выберите «Запись» и от 0 до 10 080 минут')
        elif act == 'clarify':
            check(event == 'new', 'Уточнение контакта относится к новой заявке')
            val = ''
        else:
            check(val and (act != 'owner' or len(val) <= 70), 'Проверьте текст действия или имя ответственного')
        result.append(dict(event=event, condition=cond, action=act, value=val))
    return result


def run_rules(r, rules):
    event = r['status']
    trace = []
    for i, rule in enumerate(rules, 1):
        if rule['event'] != event:
            continue
        condition = rule['condition']
        if not {'missing': not r['contact'], 'all': True, 'known': bool(r['contact']),
                'paid': r['cents'] > 0}[condition]:
            continue
        act, v = rule['action'], rule['value']
        if act == 'clarify':
            if r['contact']:
                continue
            r['status'] = 'contact'
        elif act == 'remind':
            r['reminder'] = (date_time(r['start']) - dt.timedelta(minutes=int(v))).isoformat(timespec='minutes')
        elif act == 'task':
            r['tasks'].append(v)
        else:
            r[act] = v
        trace.append(i)
    return trace


def build(item, old, rules):
    status = item['status']
    check(status in STATES)
    r = dict(id=old['id'] if old else uid(), status=status, name=text(item['name'], 100),
             service=text(item['service'], 120), contact=field(item.get('contact', ''), 120),
             source=field(item.get('source', ''), 70), owner=field(item.get('owner', ''), 70),
             note=field(item.get('note', ''), 1000), cents=money(item['amount']),
             start='', end='', duration=item.get('duration', 30), reminder='', ack=False,
             tasks=[], draft='', changed=now(), completed='')
    check(type(r['duration']) is int and 5 <= r['duration'] <= 480, 'Продолжительность от 5 до 480 минут')
    if item.get('start'):
        start = date_time(item['start'])
        r.update(start=item['start'], end=(start+dt.timedelta(minutes=r['duration'])).isoformat(timespec='minutes'))
    if status == 'book':
        check(r['contact'] and r['start'], 'Для записи укажите контакт, дату и время')
    if status == 'done':
        r['completed'] = (old or {}).get('completed') or dt.date.today().isoformat()
    changed = not old or old['status'] != status or old['start'] != r['start']
    if changed:
        trace = run_rules(r, rules)
    else:
        for k in ('reminder', 'ack', 'tasks', 'draft'):
            r[k] = old[k]
        trace = []
    return r, trace


def report(rows, month):
    check(isinstance(month, str) and re.fullmatch(r'20\d\d-(0[1-9]|1[0-2])', month), 'Укажите месяц')
    prev = (dt.date.fromisoformat(month+'-01')-dt.timedelta(days=1)).isoformat()[:7]
    totals = {p:dict(count=0, cents=0) for p in (prev, month)}
    services = Counter()
    for day, service, cents in rows:
        m = day[:7]
        if m in totals:
            totals[m]['count'] += 1
            totals[m]['cents'] += cents
            if m == month:
                services[service] += cents
    return dict(prev=prev, month=month, totals=totals, top=services.most_common(8))


def sales_csv(raw):
    check(type(raw) is str and 0 < len(raw) <= 2_000_000, 'CSV до 2 млн знаков')
    reader = csv_reader(raw)
    try:
        head = [s.strip().lower() for s in next(row for row in reader if row)]
        check(head in (['дата','услуга','сумма'], ['дата','товар','сумма'], ['date','service','amount']),
              'Заголовки CSV — дата, услуга, сумма')
        for row in reader:
            if not row:
                continue
            check(reader.line_num <= 20001 and len(row) == 3, 'До 20 000 строк, по три столбца')
            check(re.fullmatch(r'20\d\d-\d\d-\d\d', row[0]))
            yield dt.date.fromisoformat(row[0]).isoformat(), text(row[1],120), money(row[2])
    except (csv.Error, StopIteration, ValueError) as e:
        raise ValueError('Проверьте CSV, строка '+str(reader.line_num)+' · '+str(e)[:80]) from None


def state(db):
    rev, rules = db.execute('SELECT rev,rules FROM config WHERE id=1').fetchone()
    records = [json.loads(v) for v, in db.execute('SELECT body FROM cards ORDER BY rowid DESC')]
    return dict(rev=rev, rules=json.loads(rules), rows=records)


def commit(db, d):
    data = state(db)
    op = d['action']
    if op == 'state':
        return data
    rows = data['rows']
    if op == 'report':
        source = sales_csv(d['csv']) if 'csv' in d else (
            (x['completed'], x['service'], x['cents']) for x in rows if x['status']=='done')
        return report(source, d['month'])
    key = d.get('id')
    old = next((x for x in rows if x['id']==key), None)
    if op == 'history':
        check(old, 'Карточка не найдена')
        return [json.loads(v) for v, in db.execute(
            'SELECT body FROM history WHERE card=? ORDER BY rowid DESC LIMIT 100', (key,))]
    if op == 'previewCard':
        foreign = d.get('foreign')
        check(isinstance(foreign,str) and re.fullmatch('[0-9a-f]{32}',foreign))
        r, trace = build(d['item'], None, data['rules'])
        return dict(item=r, existing=any(foreign in (x.get('foreign'), x['id']) for x in rows))
    if op == 'simulate':
        r, trace = build(d['item'], None, validate_rules(d['rules']))
        return dict(result=r, trace=trace)
    check(type(d.get('rev')) is int and data['rev']==d['rev'],
          'Есть изменения в другой вкладке. Обновите данные и повторите действие.')
    if op == 'rules':
        rules = validate_rules(d['rules'])
        db.execute('UPDATE config SET rules=? WHERE id=1', (dump(rules),))
    elif op == 'delete':
        check(old and d.get('approved') is True)
        db.execute('DELETE FROM cards WHERE id=?', (key,))
        db.execute('DELETE FROM history WHERE card=?', (key,))
    elif op in ('save','ack','task'):
        if key is not None or op!='save':
            check(old, 'Карточка уже удалена')
        trace = []
        if op == 'save':
            check(old or len(rows)<2000,'Лимит профиля — 2 000 карточек')
            r,trace = build(d['item'],old,data['rules'])
            foreign = old.get('foreign') if old else d.get('foreign')
            if foreign is not None:
                check(isinstance(foreign,str) and re.fullmatch('[0-9a-f]{32}',foreign))
                check(not any(x['id'] != key and foreign in (x.get('foreign'),x['id']) for x in rows),
                      'Эта заявка уже есть. Откройте её в списке.')
                r['foreign'] = foreign
            if r['status']=='book':
                for x in rows:
                    if x['id']!=key and x['status']=='book' and r['start'] < x['end'] and x['start'] < r['end']:
                        raise ValueError('Время занято. Выберите другой интервал или лист ожидания.')
            label = ('Изменение' if old else 'Создание')+' · '+TITLES[r['status']]
        else:
            r = old
            r['changed'] = now()
            if op == 'ack':
                check(r['reminder'] and not r['ack'])
                r['ack'] = True
                label = 'Напоминание просмотрено'
            else:
                i = d['index']
                check(type(i) is int and 0 <= i < len(r['tasks']))
                label = 'Выполнено · '+r['tasks'].pop(i)
        key = r['id']
        db.execute('INSERT INTO cards(id,body) VALUES (?,?) ON CONFLICT(id) DO UPDATE SET body=excluded.body',
                   (key,dump(r)))
        event = dict(label=label, at=r['changed'], start=r['start'], owner=r['owner'], note=r['note'],
                     service=r['service'], cents=r['cents'], trace=trace)
        db.execute('INSERT INTO history VALUES (?,?)',(key,dump(event)))
    else:
        raise ValueError('Неизвестная команда бизнеса')
    db.execute('UPDATE config SET rev=rev+1 WHERE id=1')
    return dict(**state(db), saved=key)


def command(root,d):
    # BEGIN IMMEDIATE serializes slot checks and writes even across two server processes.
    path = guarded(root,FILE)
    for suffix in ('-journal','-wal','-shm'):
        guarded(root,FILE+suffix)
    if d['action']=='due':
        if not path.exists():
            return dict(count=0,rev=0)
        with closing(sqlite3.connect(path,timeout=2)) as db, db:
            db.execute('BEGIN')
            t=dt.datetime.now().isoformat(timespec='minutes')
            info=state(db)
            return dict(count=sum(1 for r in info['rows'] if r['reminder'] and r['reminder']<=t and not r['ack']),rev=info['rev'])
    with closing(sqlite3.connect(path, timeout=4)) as db, db:
        db.execute('PRAGMA secure_delete=ON')
        db.execute('BEGIN IMMEDIATE')
        db.execute('CREATE TABLE IF NOT EXISTS config (id INTEGER PRIMARY KEY, rev INTEGER, rules BLOB)')
        db.execute('CREATE TABLE IF NOT EXISTS cards (id TEXT PRIMARY KEY, body BLOB)')
        db.execute('CREATE TABLE IF NOT EXISTS history (card TEXT, body BLOB)')
        db.execute('CREATE INDEX IF NOT EXISTS by_card ON history(card)')
        db.execute('INSERT OR IGNORE INTO config VALUES (1,0,?)',(dump(DEFAULT),))
        return commit(db,d)

