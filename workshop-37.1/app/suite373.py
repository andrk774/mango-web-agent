"""Profile-bound business tools and aggregate delivery diagnostics. Caller holds sync.guard."""
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path

from project import atomic, check, dump, guarded
from library371 import storage

KEYS = {'mango.player373.style', 'mango373:geo:desktop', 'mango373:prices:desktop'}
LIMIT = 6 * 1024 * 1024


def store(root, d):
    path = guarded(root, 'suite373.json')
    snapshot = json.loads(path.read_bytes()) if path.exists() else dict(rev=0, items={})
    if d['action'] == 'load':
        return snapshot
    check(d['action'] == 'save' and d['key'] in KEYS)
    check(type(d['rev']) is int and d['rev'] == snapshot['rev'],
          'Данные изменены в другой вкладке. Скачайте копию правок и обновите страницу.')
    value = d['value']
    if value is None:
        snapshot['items'].pop(d['key'], None)
    else:
        check(isinstance(value, str) and len(value) <= LIMIT, 'Слишком большая запись')
        snapshot['items'][d['key']] = value
    snapshot['rev'] += 1
    data = dump(snapshot)
    check(len(data) <= LIMIT, 'Превышен размер журнала и каталога (6 МиБ). Выгрузите копию.')
    atomic(path, data)
    return dict(rev=snapshot['rev'])


def delivery(h):
    """Cache by the atomic mail file identity. Never include contents, addresses or keys."""
    path = guarded(h.root, 'library371.json')
    stamp = None
    if path.exists():
        s = path.stat()
        stamp = s.st_ino, s.st_size, s.st_mtime_ns
    if getattr(h, '_mail_stamp', False) != stamp:
        rows = storage(h.root)['mail'] if stamp else []
        messages = [m for m in rows if m.get('device') and m['state'] in ('out', 'sent')]
        h._mail_summary = dict(
            queued=sum(m['state'] == 'out' for m in messages),
            delivered=sum(m['state'] == 'sent' for m in messages),
            last=max((m.get('delivered', '') for m in messages), default=''),
            recent=[dict(at=m.get('at', ''), ack=m.get('delivered', ''), state=m['state'])
                    for m in messages[:30]])
        h._mail_stamp = stamp
    return h._mail_summary


class Island:
    """A read-only desktop status strip. No project path or localhost token in the child."""
    def __init__(self):
        self.directory = tempfile.TemporaryDirectory(prefix='mango-island-')
        self.target = Path(self.directory.name) / 'status.json'
        self.process = None

    def open(self):
        check(sys.platform == 'win32', 'Плавающая панель доступна в Windows')
        if not self.process or self.process.poll() is not None:
            exe = Path(os.environ['SystemRoot'])/'System32/WindowsPowerShell/v1.0/powershell.exe'
            self.process = subprocess.Popen(
                [str(exe), '-NoProfile', '-NonInteractive', '-STA', '-File',
                 str(Path(__file__).with_name('island373.ps1')), str(self.target)],
                creationflags=subprocess.CREATE_NO_WINDOW)
        return dict(opened=True)

    def update(self, stats, online):
        if self.process and self.process.poll() is None:
            try:
                atomic(self.target, dump(dict(queued=stats['queued'], online=online, last=stats['last'])))
            except OSError:
                pass  # A transient lock in the widget must not break the hub.

    def close(self):
        if self.process and self.process.poll() is None:
            self.process.terminate()
            self.process.wait(timeout=4)
        self.directory.cleanup()
