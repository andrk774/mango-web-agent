#!/usr/bin/env python3
"""Exercise the signed 2.2 -> 2.2.1 Full APKs on an empty Android test device.

Run offline. Explicitly choose dedicated physical hardware with --serial.
Only synthetic mail, vault metadata and a new title are created. Nothing is
uninstalled or erased. Keep device3811_android.py next to this script.
"""
import argparse
from pathlib import Path
import secrets
import time

from device3811_android import Device as BaseDevice, PACKAGE, check, verify

PREVIOUS = "1c8f020b66c3457985e6579e5ca7f0e6c70328d31f63c0820d159dfd8653c1d8"


class Device(BaseDevice):
    def tap(self, label, **options):
        if label not in ('В книги', 'В редактор'):
            return super().tap(label, **options)
        # The fixed attachment/compose bar can cover accessible article buttons.
        # Move the row above it before tapping instead of opening DocumentsUI.
        self.wait(label, **options)
        for attempt in range(3):
            nodes = self.nodes()
            row = min((n for n in nodes if label in n[0]), key=lambda n: len(n[0]), default=None)
            footer = next((n for n in nodes if 'Написать' in n[0]), None)
            if row and footer:
                if row[3] < footer[3] * .92:
                    self.shell('input', 'tap', row[2], row[3])
                    time.sleep(.35)
                    return
                self.scroll()
            time.sleep(.6)
        raise RuntimeError(f'Could not bring {label} above fixed mail actions')


def restart(phone):
    phone.shell('am', 'force-stop', PACKAGE)
    phone.start()


def enter_studio(phone):
    restart(phone)
    phone.tap('Видеомонтаж', scroll=True)
    phone.wait('Добавить файлы', timeout=60)


def save_original(phone):
    enter_studio(phone)
    phone.tap('Титры', scroll=True)
    # Do not interrupt IndexedDB while it writes the pre-upgrade title.
    phone.wait('Сохранено')
    phone.wait('Новый заголовок', scroll=True)
    print('2.2 video title committed before upgrade', flush=True)


def verify_and_edit(phone):
    enter_studio(phone)
    # The first edit field in the studio is the pre-existing project name.
    # Editing the same draft must not clear the old title or create a new profile.
    # Avoid scrolling the project-name field offscreen on short phones.
    # An empty project does not have the saved status. The pre-existing title
    # must still be present after this edit, which never creates titles.
    phone.wait('Сохранено', timeout=60)
    phone.tap('Мой монтаж', field=0)
    suffix = 'upgrade3821'
    phone.shell('input', 'keyevent', 'KEYCODE_MOVE_END')
    phone.shell('input', 'text', suffix)
    phone.hide_keyboard()
    phone.wait(suffix)
    phone.wait('Сохранено')
    enter_studio(phone)
    phone.wait(suffix, timeout=60)
    phone.wait('Новый заголовок', scroll=True)
    print('PASS original video title, 2.2.1 edit and process restart', flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('original', type=Path)
    parser.add_argument('updated', type=Path)
    parser.add_argument('--sha256', required=True, help='Trusted SHA-256 of the signed 2.2.1 Full APK')
    parser.add_argument('--serial')
    args = parser.parse_args()
    verify(args.original, PREVIOUS)
    verify(args.updated, args.sha256.lower())
    phone = Device(args.serial)
    initial = phone.install(args.original, 16)
    phone.start()
    phone.create_records()
    password = secrets.token_hex(12)
    phone.check_vault(password, create=True)
    save_original(phone)
    phone.shell('am', 'force-stop', PACKAGE)
    check(phone.install(args.updated, 17, upgrade=True) == initial, 'Install date changed')
    phone.start()
    phone.records()
    phone.edit_draft()
    phone.check_vault(password, create=False)
    verify_and_edit(phone)
    restart(phone)
    phone.antivirus()
    restart(phone)
    phone.records(edited=True)
    phone.tap('Файлы и ссылки')
    phone.tap('Журнал', timeout=90)
    phone.wait('ClamAV · самопроверка пройдена', scroll=True)
    print('PASS 2.2 -> 2.2.1 Full, mail, Keystore, video draft, ClamAV and journal', flush=True)


if __name__ == '__main__':
    main()
