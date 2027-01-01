#!/usr/bin/env python3
"""Exercise the signed 2.1.2 -> 2.2 Full APKs on an empty Android test device.

Run offline. Explicitly choose dedicated physical hardware with --serial.
Only synthetic mail, vault metadata and a new title are created. Nothing is
uninstalled or erased. Keep device3811_android.py next to this script.
"""
import argparse
from pathlib import Path
import secrets

from device3811_android import Device, PACKAGE, check, verify

PREVIOUS = "f13534757078a3f8d538ed01d43d6d97c6b6f50cce28a49933a621bb8fb5e2ac"


def restart(phone):
    phone.shell('am', 'force-stop', PACKAGE)
    phone.start()


def video(phone):
    restart(phone)
    phone.tap('Видеомонтаж', scroll=True)
    phone.wait('Добавить файлы', timeout=60)
    phone.tap('Титры', scroll=True)
    # Wait for the committed IndexedDB transaction before killing the process.
    phone.wait('Сохранено')
    phone.wait('Новый заголовок', scroll=True)
    restart(phone)
    phone.tap('Видеомонтаж', scroll=True)
    phone.wait('Добавить файлы', timeout=60)
    phone.wait('Новый заголовок', scroll=True)
    print('Video Studio title restored after process restart', flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('original', type=Path)
    parser.add_argument('updated', type=Path)
    parser.add_argument('--sha256', required=True, help='Trusted SHA-256 of the signed 2.2 Full APK')
    parser.add_argument('--serial')
    args = parser.parse_args()
    verify(args.original, PREVIOUS)
    verify(args.updated, args.sha256.lower())
    phone = Device(args.serial)
    initial = phone.install(args.original, 15)
    phone.start()
    phone.create_records()
    password = secrets.token_hex(12)
    phone.check_vault(password, create=True)
    phone.shell('am', 'force-stop', PACKAGE)
    check(phone.install(args.updated, 16, upgrade=True) == initial, 'Install date changed')
    phone.start()
    phone.records()
    phone.edit_draft()
    phone.check_vault(password, create=False)
    video(phone)
    restart(phone)
    phone.antivirus()
    restart(phone)
    phone.records(edited=True)
    phone.tap('Файлы и ссылки')
    phone.tap('Журнал', timeout=90)
    phone.wait('ClamAV · самопроверка пройдена', scroll=True)
    print('PASS 2.1.2 -> 2.2 Full, mail, Keystore, video draft, ClamAV and journal', flush=True)


if __name__ == '__main__':
    main()
