"""Same-origin API shared by the desktop launcher and opt-in local Mango."""
import atexit
import json
import re
import secrets
import threading
import time
from . import engine
from .hardware import Hardware


def local(host, origin, peer):
    return bool(peer in ('127.0.0.1','::1') and re.fullmatch(r'(127\.0\.0\.1|localhost)(:\d{1,5})?',host)
                and origin in ('http://'+host,'https://'+host))


def color(value):
    if not isinstance(value, str) or not re.fullmatch('#[a-fA-F0-9]{6}',value):
        raise ValueError('Некорректный цвет.')
    return tuple(bytes.fromhex(value[1:]))


class Service:
    def __init__(self, hardware=None):
        self.hw = hardware or Hardware()
        self.devices = {}
        self.lock = threading.Lock()
        self.adviser = threading.Lock()
        self.session = None
        self.previous = {}

    def close(self):
        with self.lock:
            self.restore()
            self.hw.close()

    def restore(self):
        lease, self.session = self.session, None
        if lease:
            return self.draw(lease['targets'],lease['base'])

    def watchdog(self, key):
        while True:
            time.sleep(1)
            with self.lock:
                if not self.session or self.session['key'] != key:
                    return
                if time.monotonic() >= self.session['until']:
                    self.restore()
                    return

    @staticmethod
    def draw(targets, rgb):
        failed = []
        for dev in targets:
            try:
                dev.paint(rgb)
            except Exception:
                failed.append(dev.data['name'])
        return failed

    def call(self, data):
        if type(data) is not dict:
            raise ValueError('Неверный запрос.')
        op = data.get('op')
        if op == 'monitor':
            from .monitor import counters
            return counters()
        if op == 'engine':
            return engine.public_report()
        if op == 'advice':
            question = data.get('question')
            if not isinstance(question,str) or not 1 <= len(question.strip()) <= 500:
                raise ValueError('Введите короткий вопрос.')
            with self.lock:
                dev = self.devices.get(str(data.get('id')))
                context = {k:dev.data[k] for k in ('kind','values','limits','battery')} if dev else {}
            if not self.adviser.acquire(blocking=False):
                raise ValueError('Модель уже отвечает.')
            try:
                return engine.advise(question, context)
            finally:
                self.adviser.release()
        with self.lock:
            if op == 'scan':
                if self.session:
                    raise ValueError('Сначала остановите синхронизацию подсветки.')
                items, notes = self.hw.scan(data.get('openrgb') is True)
                self.devices = {d.data['id']:d for d in items}
                return dict(devices=[d.data for d in self.devices.values()], notes=notes)
            if op == 'battery':
                now = time.monotonic()
                if now >= getattr(self,'next_battery',0):
                    self.next_battery = now + 30
                    for dev in self.devices.values():
                        if hasattr(dev,'refresh_battery'):
                            try:
                                dev.data['battery'] = dev.refresh_battery()
                            except Exception:
                                dev.data['battery'] = None
                return {uid:d.data['battery'] for uid,d in self.devices.items()}
            if op in ('frame','stop'):
                s = self.session
                if not s or s['key'] != data.get('key'):
                    raise ValueError('Синхронизация завершена.')
                if op == 'stop':
                    return dict(failed=self.restore())
                rgb, now = color(data.get('color')), time.monotonic()
                s['until'] = now+8
                if now - s['last'] < 0.18 or s['rgb'] == rgb:
                    return dict(failed=[])
                s.update(last=now,rgb=rgb)
                errors = self.draw(s['targets'],rgb)
                if errors:
                    self.restore()
                return dict(failed=errors)
            if data.get('confirm') is not True:
                raise ValueError('Нужно подтверждение.')
            if op in ('apply','undo'):
                uid = str(data.get('id'))
                dev = self.devices.get(uid)
                if not dev:
                    raise ValueError('Обновите список устройств.')
                values = self.previous.get(uid) if op == 'undo' else data.get('values')
                before = dev.apply(values)
                self.previous[uid] = before
                return dict(values=dev.data['values'], before=before)
            if op in ('sync','paint'):
                if self.session:
                    raise ValueError('Подсветкой уже управляет другая вкладка.')
                rgb = color(data.get('color'))
                ids = data.get('ids')
                if not isinstance(ids,list) or not 1 <= len(ids) <= 32 or not all(type(i) is str for i in ids):
                    raise ValueError('Выберите устройства.')
                targets = [self.devices.get(i) for i in dict.fromkeys(ids)]
                if not all(dev and dev.data['motion' if op=='sync' else 'rgb'] for dev in targets):
                    raise ValueError('Проверьте поддержку режима на всех устройствах.')
                failed = self.draw(targets,rgb)
                if op == 'paint' or failed:
                    return dict(failed=failed)
                key = secrets.token_hex(16)
                self.session = dict(key=key,targets=targets,base=rgb,rgb=rgb,last=0,until=time.monotonic()+8)
                threading.Thread(target=self.watchdog,args=(key,),daemon=True).start()
                return dict(key=key,failed=[])
            raise ValueError('Неизвестная команда.')


service = Service()
atexit.register(service.close)


def handle(body):
    try:
        if len(body) > 8192:
            return 413, {'detail':'Запрос слишком большой.'}
        return 200, service.call(json.loads(body))
    except (ValueError,UnicodeError) as err:
        return 400, {'detail':str(err)[:180]}
    except Exception:
        return 503, {'detail':'Связь с устройством потеряна. Обновите список.'}
