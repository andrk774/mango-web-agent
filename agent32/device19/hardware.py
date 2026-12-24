"""Device adapters. The browser only receives opaque device identifiers and public controls."""
import ctypes
import hashlib
from pathlib import Path
import sys
from .engine import powershell

ACTIONS = ['back', 'forward', 'middle', 'key:ctrl+c', 'key:ctrl+v', 'key:ctrl+z']
SPI = {'speed':(0x70,0x71,1,20), 'repeat':(0x0A,0x0B,0,31), 'delay':(0x16,0x17,0,3)}


def optional(fn, default=None):
    try:
        return fn()
    except Exception:
        return default


def identifier(source, key):
    return hashlib.sha256((source + ':' + str(key)).encode()).hexdigest()[:24]


class Device:
    def __init__(self, source, key, name, kind, battery=None):
        self.readers, self.writers, self.paint = {}, {}, None
        self.data = dict(id=identifier(source,key), source=source, name=str(name)[:110],
                         kind=kind, battery=battery, values={}, limits={}, rgb=False, motion=False)

    def add(self, key, read, write, limit):
        value = optional(read)
        if value is None or not valid(value, limit):
            return
        self.readers[key], self.writers[key] = read, write
        self.data['limits'][key] = limit
        self.data['values'][key] = value

    def light(self, paint, motion=False):
        self.paint = paint
        self.data.update(rgb=True, motion=bool(motion))

    def apply(self, changes):
        if not isinstance(changes, dict) or not changes or not changes.keys() <= self.writers.keys():
            raise ValueError('Эта настройка недоступна.')
        for key, value in changes.items():
            if not valid(value, self.data['limits'][key]):
                raise ValueError('Значение вне диапазона устройства.')
        old = {k:self.readers[k]() for k in changes}
        if any(old[k] != self.data['values'][k] for k in old):
            raise ValueError('Параметры изменились вне Mango. Обновите список.')
        done = []
        try:
            for key, value in changes.items():
                if value == old[key]:
                    continue
                done.append(key)
                self.writers[key](value)
                if self.readers[key]() != value:
                    raise RuntimeError('readback mismatch')
        except Exception as err:
            failed = False
            for key in reversed(done):
                try:
                    self.writers[key](old[key])
                    if self.readers[key]() != old[key]:
                        failed = True
                except Exception:
                    failed = True
            raise ValueError('Устройство не подтвердило изменение. ' +
                             ('Проверьте настройки вручную, откат не подтверждён.' if failed else 'Изменения отменены.')) from err
        self.data['values'].update(changes)
        return old


def valid(value, limit):
    if isinstance(limit, list):
        return any(type(v) is type(value) and v == value for v in limit)
    return type(value) is int and limit['min'] <= value <= limit['max']


def spi(key, value=None):
    get, put, _, _ = SPI[key]
    func = ctypes.windll.user32.SystemParametersInfoW
    result = ctypes.c_uint()
    if value is None:
        ok = func(get, 0, ctypes.byref(result), 0)
    elif key == 'speed':
        ok = func(put, 0, ctypes.c_void_p(value), 2)
    else:
        ok = func(put, value, None, 2)
    if not ok:
        raise OSError('Windows SPI')
    return result.value


def system_devices():
    for kind, name, keys in [('mouse','Указатель Windows',['speed']),
                             ('keyboard','Клавиатура Windows',['repeat','delay'])]:
        dev = Device('Windows', kind, name, kind)
        for key in keys:
            dev.add(key,lambda k=key:spi(k),lambda v,k=key:spi(k,v),
                    dict(min=SPI[key][2],max=SPI[key][3]))
        if dev.data['limits']:
            yield dev


def detected():
    if sys.platform == 'win32':
        rows = powershell(r"""
        $items = Get-PnpDevice -PresentOnly -Class Mouse,Keyboard,AudioEndpoint,Camera,Bluetooth -ErrorAction SilentlyContinue
        $result = foreach ($d in $items) {
            if ($d.Status -ne 'OK') {continue}
            $battery = (Get-PnpDeviceProperty -InstanceId $d.InstanceId -KeyName '{104EA319-6EE2-4701-BD47-8DDBF425BBE5} 2' -ErrorAction SilentlyContinue).Data
            if ($d.Class -eq 'Bluetooth' -and $null -eq $battery) {continue}
            [PSCustomObject]@{name=$d.FriendlyName;category=$d.Class;id=$d.InstanceId;battery=$battery}
        }
        ConvertTo-Json -Compress -InputObject @($result)
        """)
        for row in rows or []:
            battery = row['battery']
            if type(battery) is not int or not 0 <= battery <= 100:
                battery = None
            kind = row['category'].lower()
            yield Device('PnP',row['id'],row['name'] or kind,kind,battery)
    else:
        for path in Path('/sys/class/input').glob('event*/device/name'):
            name = path.read_text().strip()
            lower = name.lower()
            kind = next((s for s in ['mouse','keyboard','touchpad','headset','gamepad'] if s in lower),None)
            if kind:
                yield Device('Linux',str(path),name,kind)


def razer(d):
    cap = d.capabilities()
    dev = Device('Razer',str(cap['pid'])+':'+d.serial,d.name,str(cap['type']).lower(),
                 optional(d.get_battery_level) if cap.get('battery') else None)
    if cap.get('battery'):
        dev.refresh_battery = d.get_battery_level
    if cap.get('dpi'):
        def read_dpi():
            x,y = d.get_dpi()
            return x if x == y else None
        dev.add('dpi',read_dpi,d.set_dpi,dict(min=100,max=cap.get('max_dpi') or 3200))
    if cap.get('poll_rate') and cap.get('supported_poll_rates'):
        dev.add('poll',d.get_poll_rate,d.set_poll_rate,cap['supported_poll_rates'])
    if cap.get('game_mode'):
        dev.add('game',d.get_game_mode,d.set_game_mode,[False,True])
    if cap.get('onboard_buttons'):
        active = optional(lambda:d.get_onboard_profiles()['active'])
        if active is not None:
            def read(b):
                if active != d.get_active_onboard_profile():
                    raise ValueError('Переключён профиль мыши. Обновите устройства.')
                return d.get_button_binding(active,b)['action']
            for item in optional(d.get_buttons,[]):
                button = item['id']
                if button in (4,5,6,7):
                    dev.add('button'+str(button),lambda b=button:read(b),
                            lambda v,b=button:d.set_button_binding(active,b,v),ACTIONS)
    zones = [name for name, desc in cap['zones'].items() if 'static' in desc['effects']]
    dims = cap.get('matrix_dimensions')
    frames = cap.get('custom_frame') and dims and 'custom' in cap['zones'].get('backlight',{}).get('effects',[])
    if frames and 0 < dims[0] <= 32 and 0 < dims[1] <= 24:
        dev.light(lambda rgb:d.set_custom_frame([(row,0,bytes(rgb)*dims[1]) for row in range(dims[0])]),True)
    elif zones:
        def static(rgb):
            for zone in zones:
                d.set_static(*rgb,zone=zone)
        dev.light(static)
    return dev


def openrgb_device(d):
    from openrgb.utils import ModeColors, RGBColor
    dev = Device('OpenRGB',str(d.id)+d.name+str(d.metadata),d.name,d.type.name.lower())
    mode = next((m for m in d.modes if m.color_mode == ModeColors.PER_LED and m.name.lower() == 'direct'),None)
    if mode and d.leds:
        def paint(rgb):
            if d.modes[d.active_mode].name != mode.name:
                d.set_mode(mode.name)
            d.set_color(RGBColor(*rgb), fast=True)
        dev.light(paint, True)
    return dev


class Hardware:
    def __init__(self):
        self.manager = self.rgb = None

    def scan(self, rgb=False):
        devices, notes = [], []
        if sys.platform == 'win32':
            devices.extend(system_devices())
            try:
                if not self.manager:
                    from openrazer_win.core.manager import DeviceManager
                    from openrazer_win.core.persistence import Persistence
                    class Volatile(Persistence):
                        def load(self):
                            pass
                        def save(self):
                            pass
                    self.manager = DeviceManager(bluetooth=False,persistence=Volatile())
                for d in self.manager.scan():
                    dev = optional(lambda:razer(d))
                    if dev:
                        devices.append(dev)
                    else:
                        notes.append('Не удалось прочитать одно из устройств Razer.')
            except Exception:
                notes.append('Razer HID недоступен. Проверьте библиотеку и закройте конфликтующие программы.')
        if rgb:
            if self.rgb:
                optional(self.rgb.disconnect)
                self.rgb = None
            try:
                from openrgb import OpenRGBClient
                self.rgb = OpenRGBClient('127.0.0.1',6742,'Mango Chroma')
                for item in self.rgb.devices:
                    devices.append(openrgb_device(item))
            except Exception:
                notes.append('OpenRGB не подключён. Проверьте локальный SDK-сервер на порту 6742.')
        elif self.rgb:
            optional(self.rgb.disconnect)
            self.rgb = None
        try:
            devices.extend(detected())
        except Exception:
            notes.append('Список системных устройств недоступен.')
        return devices, notes

    def close(self):
        if self.rgb:
            optional(self.rgb.disconnect)
        if self.manager:
            optional(self.manager.close)
