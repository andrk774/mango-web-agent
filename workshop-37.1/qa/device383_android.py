#!/usr/bin/env python3
"""Exercise the signed 2.2.1 -> 2.3 Full APKs on an empty Android test device.

Run offline. Explicitly choose dedicated physical hardware with --serial.
Only synthetic mail, vault metadata and a new title are created. Nothing is
uninstalled or erased. Keep device3811_android.py next to this script.
"""
import argparse
from pathlib import Path
import secrets
import time

from device3811_android import Device as BaseDevice, BODY, PACKAGE, check, verify

PREVIOUS = "87f947af0b314fa763a8ca1b6a16b671065ca72b6cd4bcab35e311aad833702f"


class Device(BaseDevice):
    def wait(self, label, **options):
        # Books adds a search bar. On a short screen the status of the first
        # book can be visible while its body is below the accessibility viewport.
        if label == BODY:
            options['scroll'] = True
        return super().wait(label, **options)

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
    print('2.2.1 video title committed before upgrade', flush=True)


def verify_and_edit(phone):
    enter_studio(phone)
    # The first edit field in the studio is the pre-existing project name.
    # Editing the same draft must not clear the old title or create a new profile.
    # Avoid scrolling the project-name field offscreen on short phones.
    # An empty project does not have the saved status. The pre-existing title
    # must still be present after this edit, which never creates titles.
    phone.wait('Сохранено', timeout=60)
    phone.tap('Мой монтаж', field=0)
    suffix = 'upgrade383'
    phone.shell('input', 'keyevent', 'KEYCODE_MOVE_END')
    phone.shell('input', 'text', suffix)
    phone.hide_keyboard()
    phone.wait(suffix)
    phone.wait('Сохранено')
    enter_studio(phone)
    phone.wait(suffix, timeout=60)
    phone.wait('Новый заголовок', scroll=True)
    print('PASS original video title, 2.3 edit and process restart', flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('original', type=Path)
    parser.add_argument('updated', type=Path)
    parser.add_argument('--sha256', required=True, help='Trusted SHA-256 of the signed 2.3 Full APK')
    parser.add_argument('--serial')
    args = parser.parse_args()
    verify(args.original, PREVIOUS)
    verify(args.updated, args.sha256.lower())
    phone = Device(args.serial)
    initial = phone.install(args.original, 17)
    phone.start()
    phone.create_records()
    password = secrets.token_hex(12)
    phone.check_vault(password, create=True)
    save_original(phone)
    phone.shell('am', 'force-stop', PACKAGE)
    check(phone.install(args.updated, 18, upgrade=True) == initial, 'Install date changed')
    phone.start()
    phone.records()
    phone.edit_draft()
    restart(phone)
    phone.check_vault(password, create=False)
    verify_and_edit(phone)
    restart(phone)
    phone.tap('Связь и команды', scroll=True)
    phone.wait('Сервисы', scroll=True)
    phone.tap('Mesh', scroll=True)
    phone.wait('Комната без интернета', scroll=True)
    phone.tap('Обновления', scroll=True)
    phone.wait('Открыть каталог', scroll=True)
    restart(phone)
    phone.tap('Связь и команды', scroll=True)
    phone.wait('Сервисы', scroll=True)
    # The narrow layout puts the APK tile near the bottom of a long list.
    for _ in range(8):
        if any('Проверить APK' in node[0] for node in phone.nodes()):
            break
        phone.scroll()
    phone.tap('Проверить APK', scroll=True)
    # Exercise the native Android document picker without reading personal data.
    for _ in range(12):
        time.sleep(.5)
        if 'documentsui' in phone.shell('dumpsys', 'window').lower():
            break
    else:
        raise RuntimeError('No Android document picker')
    phone.shell('input', 'keyevent', 'KEYCODE_BACK')
    phone.wait('Проверить APK', scroll=True)
    print('PASS local center, Mesh, catalog and APK picker cancellation', flush=True)
    restart(phone)
    phone.antivirus()
    restart(phone)
    phone.records(edited=True)
    restart(phone)
    phone.tap('Файлы и ссылки')
    phone.tap('Журнал', timeout=90)
    phone.wait('ClamAV · самопроверка пройдена', scroll=True)
    print('PASS 2.2.1 -> 2.3 Full, mail, Keystore, video draft, ClamAV and journal', flush=True)


if __name__ == '__main__':
    main()
