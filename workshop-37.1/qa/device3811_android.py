#!/usr/bin/env python3
"""Exercise the released 2.1 -> 2.1.1 or 2.1.1 -> 2.1.2 APKs on a disposable test Android.

Run with two APK paths. For hardware, choose one unlocked, empty test device
explicitly with --serial. Never run against a personal phone. Only synthetic
data is entered. Leaves the resulting application and test records in place.
"""
import argparse
import hashlib
from pathlib import Path
import re
import secrets
import subprocess
import time
import xml.etree.ElementTree as ET

PACKAGE = 'app.mango.post'
ACTIVITY = PACKAGE + '/app.mango.bridge.Post'
OLD = '5bdac22b5d83a427b4098a7a54314bef57ba5245a4a43719e481bb09d8de41f9'
FULL = '66908544651bc14ec7e8f7287d23dec9f6049dd270c206f90db0859623aeed75'
TITLE, BODY = 'mango381draft', 'offline381preserved'


def check(value, message):
    if not value:
        raise RuntimeError(message)


def verify(path, expected):
    digest = hashlib.sha256()
    with path.open('rb') as source:
        for block in iter(lambda: source.read(1024 * 1024), b''):
            digest.update(block)
    check(digest.hexdigest() == expected, 'Unexpected APK SHA-256: ' + path.name)


def command(*args, timeout=45):
    run = subprocess.run(['adb', *map(str, args)], capture_output=True,
                         encoding='utf-8', errors='replace', timeout=timeout)
    if run.returncode:
        raise RuntimeError('adb failed: ' + (run.stderr or run.stdout)[-300:])
    return run.stdout.strip()


class Device:
    def __init__(self, serial):
        explicit = bool(serial)
        connected = [s.split()[0] for s in command('devices').splitlines()
                     if s.endswith('\tdevice')]
        if not serial:
            check(len(connected) == 1, 'Connect exactly one disposable Android')
            serial = connected[0]
        check(serial in connected, 'Chosen device is not connected')
        self.serial = serial
        self.temp = '/data/local/tmp/mango-' + secrets.token_hex(8) + '.xml'
        virtual = self.shell('getprop', 'ro.kernel.qemu') == '1' or self.shell('getprop', 'ro.boot.qemu') == '1'
        self.virtual = virtual
        check(virtual or explicit, 'For a dedicated physical device specify --serial')
        check(self.shell('am', 'get-current-user') == '0', 'Use the primary test account')
        before = self.shell('pm', 'list', 'packages', '-u', PACKAGE)
        check(not before, 'Package or saved data already present, refusing to modify')
        print('Android', self.shell('getprop', 'ro.build.version.release'),
              self.shell('getprop', 'ro.product.cpu.abi'),
              'emulator' if virtual else 'non-emulator reported', flush=True)

    def adb(self, *args, **kwargs):
        return command('-s', self.serial, *args, **kwargs)

    def shell(self, *args):
        return self.adb('shell', *args)

    def install(self, path, code, *, upgrade=False):
        result = self.adb('install', *(['-r'] if upgrade else []), path.resolve(), timeout=180)
        check('Success' in result, result)
        package = self.shell('dumpsys', 'package', PACKAGE)
        check(f'versionCode={code} ' in package, 'Package version mismatch')
        match = re.search(r'firstInstallTime=([^\n\r]+)', package)
        check(match, 'Missing firstInstallTime')
        print('Installed versionCode', code, flush=True)
        return match.group(1).strip()

    def start(self):
        result = self.shell('am', 'start', '-W', '-n', ACTIVITY)
        check('Status: ok' in result, 'Activity failed to start')
        self.dump_state = 'pending'
        self.wait('Написать', timeout=65)

    def nodes(self):
        # No screenshots or app internals. Filter accessibility nodes before
        # reporting anything, and discard the transient UI dump on the device.
        out = self.shell(f'uiautomator dump {self.temp} 2>&1 && cat {self.temp}; '
                         f'rm -f {self.temp}')
        self.dump_state = 'uiautomator returned no usable XML'
        if '<hierarchy' not in out:
            return []
        try:
            root = ET.fromstring(out[out.index('<hierarchy'):out.rindex('</hierarchy>') + 12])
        except (ET.ParseError, ValueError):
            return []
        self.dump_state = f'{len(list(root.iter("node")))} Android UI nodes in dump'
        found = []
        for node in root.iter('node'):
            if node.get('package') != PACKAGE:
                continue
            bounds = list(map(int, re.findall(r'-?\d+', node.get('bounds', ''))))
            if len(bounds) != 4:
                continue
            x, y, right, bottom = bounds
            if right <= x or bottom <= y or x < 0 or y < 0:
                continue
            label = ' '.join((node.get('text', ''), node.get('content-desc', ''))).strip()
            found.append((label, node.get('class', ''), (x + right) // 2, (y + bottom) // 2))
        return found

    def wait(self, label, *, timeout=28, field=None, scroll=False):
        deadline = time.monotonic() + timeout
        attempts = 0
        while time.monotonic() < deadline:
            nodes = self.nodes()
            matching = [n for n in nodes if label in n[0]]
            if field is not None:
                edits = [n for n in nodes if n[1].endswith('EditText')]
                if len(edits) > field:
                    return edits[field]
            if matching:
                return min(matching, key=lambda n: len(n[0]))
            if scroll and attempts < 2 and len(nodes) > 5:
                self.scroll()
                attempts += 1
            if any('Не удалось распознать контрольную метку' in n[0] for n in nodes):
                raise RuntimeError('ClamAV self-test returned failure')
            time.sleep(0.45 if timeout < 100 else 1.5)
        print('Last UI status:', self.dump_state, flush=True)
        labels = ([n[0][:70] for n in nodes if n[0]] if self.virtual else [])
        raise RuntimeError(f'Missing {label!r}, {len(nodes)} Mango nodes, visible: {labels[:40]}')

    def scroll(self):
        width, height = map(int, re.findall(r'(\d+)x(\d+)', self.shell('wm', 'size'))[-1])
        self.shell('input', 'swipe', width // 2, int(height * .74), width // 2, int(height * .41), 500)

    def tap(self, label, **options):
        _, _, x, y = self.wait(label, **options)
        self.shell('input', 'tap', x, y)
        time.sleep(.35)

    def hide_keyboard(self):
        if 'mInputShown=true' in self.shell('dumpsys', 'input_method'):
            self.shell('input', 'keyevent', 4)

    def check_vault(self, password, *, create):
        # Creating and reopening the same password-protected header exercises
        # the Android Keystore key, the local SQLite database and WebCrypto.
        # Use only a disposable empty vault. No documents are imported.
        self.tap('Рабочий стол')
        self.tap('Сейф', scroll=True)
        self.wait('Новая папка' if create else 'Введите пароль, чтобы открыть', scroll=True)
        for index in range(2 if create else 1):
            self.tap('Повторите пароль' if index else 'Пароль', field=index, scroll=True)
            self.shell('input', 'text', password)
            self.hide_keyboard()
        self.tap('Создать папку' if create else 'Открыть папку', scroll=True)
        self.wait('Закрыть папку')
        self.wait('Папка создана.' if create else 'Папка открыта.')
        self.tap('Закрыть папку')
        self.wait('Папка закрыта.')
        print('Android Keystore vault header', 'created' if create else 'reopened', flush=True)

    def create_records(self):
        self.tap('Написать')
        self.wait('Только на телефоне')
        self.tap('О чём письмо', field=1)
        self.shell('input', 'text', TITLE)
        self.tap('Начните писать', field=2)
        self.shell('input', 'text', BODY)
        self.hide_keyboard()
        self.tap('В черновики', scroll=True)
        self.wait(TITLE, scroll=True)
        self.wait(BODY)
        self.tap('В книги', scroll=True)
        self.wait('В подборке', scroll=True)
        self.wait(BODY)
        print('Local profile draft and reading shelf written via UI', flush=True)

    def edit_draft(self):
        self.tap('Черновики')
        self.tap('В редактор', scroll=True)
        self.tap(TITLE, field=1)
        self.shell('input', 'keyevent', 'KEYCODE_MOVE_END')
        self.shell('input', 'text', 'r3edit')
        self.hide_keyboard()
        self.tap('В черновики', scroll=True)
        self.wait('Черновики · 1', scroll=True)
        self.wait(TITLE + 'r3edit', scroll=True)
        print('Edited original draft without a duplicate', flush=True)

    def records(self, edited=False):
        self.tap('Черновики')
        if edited:
            self.wait('Черновики · 1', scroll=True)
        self.wait(TITLE + ('r3edit' if edited else ''), scroll=True)
        self.wait(BODY)
        self.tap('Книги')
        self.wait('В подборке', scroll=True)
        self.wait(BODY)
        print('Draft and book retained', flush=True)

    def antivirus(self):
        self.tap('Файлы и ссылки')
        self.wait('Daily 28227', timeout=90)
        self.wait('Подключены main, daily и bytecode')
        self.tap('Базы и самопроверка', scroll=True)
        self.tap('Самопроверка', scroll=True)
        self.wait('ClamAV распознал безопасную контрольную метку', timeout=220)
        print('ClamAV full set, daily 28227, native marker recognized', flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('original', type=Path)
    parser.add_argument('updated', type=Path)
    parser.add_argument('--serial')
    parser.add_argument('--r3-sha256', help='Test full 2.1.1 -> 2.1.2 using the trusted SHA-256 of 2.1.2')
    args = parser.parse_args()
    r3 = bool(args.r3_sha256)
    verify(args.original, FULL if r3 else OLD)
    verify(args.updated, args.r3_sha256.lower() if r3 else FULL)
    phone = Device(args.serial)
    initial = phone.install(args.original, 14 if r3 else 13)
    phone.start()
    phone.create_records()
    test_password = secrets.token_hex(12)
    phone.check_vault(test_password, create=True)
    phone.shell('am', 'force-stop', PACKAGE)
    check(phone.install(args.updated, 15 if r3 else 14, upgrade=True) == initial, 'Install date changed')
    phone.start()
    phone.records()
    if r3:
        phone.edit_draft()
    phone.check_vault(test_password, create=False)
    phone.shell('am', 'force-stop', PACKAGE)
    phone.start()
    phone.antivirus()
    phone.shell('am', 'force-stop', PACKAGE)
    phone.start()
    phone.records(edited=r3)
    phone.tap('Файлы и ссылки')
    phone.tap('Журнал', timeout=90)
    phone.wait('ClamAV · самопроверка пройдена', scroll=True)
    print('PASS', '2.1.1 -> 2.1.2' if r3 else '2.1 -> 2.1.1',
          'profile data, Keystore, ClamAV and persistent journal', flush=True)


if __name__ == '__main__':
    main()
