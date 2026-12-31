"""On-demand, offline ClamAV for Windows x64. Never resolves a client path."""
import datetime
import hashlib
import os
from pathlib import Path
import re
import stat
import subprocess
import sys
import tempfile
import threading
import time

ROOT = Path(__file__).resolve().parents[1] / 'ClamAV'
TEST_DB = Path(__file__).resolve().with_name('mango377.ndb')
TEST_SHA = 'b51f09f3eeac6732070b051abc923c4742810152a1a39a37eb6cd19c9d4c9546'
MAX_BYTES = 32 * 1024**2
SLOT = threading.BoundedSemaphore(1)
VERSION = '1.5.5'
# SHA-256 of the shipped x64 program, its private DLLs and the CVD trust anchor.
PINNED = {
    'certs/clamav.crt': '60200e4b4b1b1b7257bb4550487aeb142034341f3300a8526e77a3134a940e9d',
    'bin/clamscan.exe': '0662897fc4a4bdc2e27edc0a2740b78b94a5e78588af5cc60f6d04fe02d96be0',
    'bin/concrt140.dll': '4f500992a53c41a0ba44a11c33c481d8763505a7453be12d85107856ab8fb332',
    'bin/json-c.dll': 'f0483e7bdd1d0d53ade1ffa86786e989969ac3ccdc508436f025a5e6cb04158e',
    'bin/libbz2.dll': '52fcbab1be0523b7adb6f016f351da1f81e1f0f228fda54cbcd2da5d2429f2b3',
    'bin/libclamav.dll': '7626eed468c71aaa4ea275bdb44eb8e1ff8d82d55eafe014876d375812e09a64',
    'bin/libclammspack.dll': '4ae8de0eb79aa25c5a9a11b0b8f28245c9f1dafd674c5cf20bb28736ab0bc9fa',
    'bin/libclamunrar.dll': '7512d919ad04893fb26c13ff3d33ed6ecdc7d354793c07ac99677ade313e48eb',
    'bin/libclamunrar_iface.dll': '06b24fde7ad4a12fe0696d8e2df823fa9f334c97da16bf4ec2449acabc7ff430',
    'bin/libcrypto-3-x64.dll': 'e3c206d86d70f99b89048870429e310e5466d5ffbb4865709696f8f0685087ec',
    'bin/libcurl.dll': '0dfd6176867261c37170e4d15b059c283dc6aee5aaa7df034200c4c3f8708ca4',
    'bin/libfreshclam.dll': '9027b594708752414456f624133ea3335754cc52dda6e2bc31818912930b0fb2',
    'bin/libssl-3-x64.dll': 'd6015f8a2c2b01c7c5dfd81cfc9fc90566aa312c278671dd29a23916e208de65',
    'bin/libxml2.dll': '7a38ab4b6000444fb73baa27054f63893c66dff9734e8d18b7da78426fcc9116',
    'bin/msvcp140.dll': 'a4c2229bdc2a2a630acdc095b4d86008e5c3e3bc7773174354f3da4f5beb9cde',
    'bin/msvcp140_1.dll': '91cd05c16c61c39788c47434602a59c17f5b08dbb3eee04ce85f8d5b70e8e604',
    'bin/msvcp140_2.dll': '713f17b253d802d283d306ce75647e37d83a546aeb1a881e5d9e529e856c007e',
    'bin/msvcp140_atomic_wait.dll': 'aede4ec454a82f146eb4a721e616e2086870107d88aabc6b0bd1eea0a505d935',
    'bin/msvcp140_codecvt_ids.dll': 'd52d349fbbe6abc61965c07e04cc82d8ee0cea1de7faf90a838964e3f40acedd',
    'bin/nghttp2.dll': 'eadc95dc640c8bfafceabd2c81423341956f3245803a244ef78f55c63fc9c18e',
    'bin/pcre2-8.dll': '158e432bb60f5b954664ead53251afcecc9a9e366004169660ac9e5f5f1a5a32',
    'bin/pdcurses.dll': '7c92a1cb87fca56545159e98eed15d576197f88edaa06d10a73812ea79a2db49',
    'bin/pthreadVC3.dll': 'b671e3d2f2ea28bd2630e59caf82c6356322c7dbae7b350733f936b92448bafc',
    'bin/vcruntime140.dll': '02c6aa0e6e624411a9f19b0360a7865ab15908e26024510e5c38a9c08362c35a',
    'bin/vcruntime140_1.dll': '7dd9aa02e271c68ca6d5f18d651d23a15d7259715af43326578f7dde27f37637'
}
# Each CVD and detached signature must be installed as a pair. Disallow any
# additional files so ClamAV cannot auto-load unsigned third-party databases.
DATABASES = {
    'main': (63, '0b2182d229f46981ec8f535382222f7c9dfdd656b250ad47988b910a8d302365',
             'c030a2235e0ac8b53f95bc6f79563c2b3ddfdcf4fd1d722634578a79530898e2'),
    'daily': (28227, '26c87812416795d73f26f2c2b1ad4eaf4aba8c393de31ac489c30f254e43d6a6',
              '2f88a7d614d095145e593aa4dbd2eb2d362665c28b272c9e6d145f7a31f954e4'),
    'bytecode': (339, '6d4aa01f219e988060fc419f495d07f27e0cdf1a2cccc065971da922c76f7ffb',
                 '94eb76eff8cf3ab90ec3a67992727e84f9be257f294d72504228e89fa566592f'),
}


def _plain(path, is_dir=False):
    meta = path.lstat()
    if (not (stat.S_ISDIR if is_dir else stat.S_ISREG)(meta.st_mode)
            or getattr(meta, 'st_file_attributes', 0) & stat.FILE_ATTRIBUTE_REPARSE_POINT):
        raise ValueError('Unexpected file type')


def _verify(path, expected):
    _plain(path)
    digest = hashlib.sha256()
    with path.open('rb') as handle:
        for block in iter(lambda: handle.read(1024**2), b''):
            digest.update(block)
    if digest.hexdigest() != expected:
        raise ValueError('Hash mismatch')


def _inventory():
    _plain(ROOT, True)
    for folder in ('bin', 'certs'):
        parent = ROOT / folder
        _plain(parent, True)
        if {folder + '/' + f.name for f in parent.iterdir()} != {
                name for name in PINNED if name.startswith(folder + '/')}:
            raise ValueError('Unexpected contents')
    for name, expected in PINNED.items():
        _verify(ROOT / name, expected)

    db = ROOT / 'database'
    names = set()
    if os.path.lexists(db):
        _plain(db, True)
        names = {path.name for path in db.iterdir()}
    found = {}
    for key, (version, sha, sig) in DATABASES.items():
        cvd = key + '.cvd'
        if cvd in names:
            _plain(db / cvd)
            with (db / cvd).open('rb') as f:
                header = f.read(512).strip().split(b':')
            if (len(header) != 9 or header[0] != b'ClamAV-VDB'
                    or not re.fullmatch(rb'[1-9][0-9]{0,8}', header[2])
                    or not re.fullmatch(rb'[1-9][0-9]{9}', header[8])):
                raise ValueError('Invalid CVD header')
            revision = int(header[2])
            detached = f'{key}-{revision}.cvd.sign'
            _plain(db / detached)
            if revision < version:
                raise ValueError('Outdated CVD')
            if revision == version:
                _verify(db / cvd, sha)
                _verify(db / detached, sig)
            # Newer offline CVD replacements MUST pass ClamAV's detached
            # signature check before any scan. A header is not proof of origin.
            names.difference_update([cvd, detached])
            found[key] = revision, int(header[8])
    if names:
        raise ValueError('Unexpected database')
    if os.path.lexists(TEST_DB):
        _verify(TEST_DB, TEST_SHA)
        found['mango377'] = (0, 0)
    return found


def status():
    summary = dict(ready=False, engine='ClamAV', version=VERSION, full=False, databases=[])
    if sys.platform != 'win32':
        return dict(summary, reason='Этот модуль ClamAV предназначен для Windows x64.')
    try:
        found = _inventory()
    except (ValueError, OSError):
        return dict(summary, reason='Проверьте комплект ClamAV. Файлы отсутствуют, изменены или не прошли проверку.')
    if 'daily' not in found and 'main' not in found:
        return dict(summary, reason='Установите базу daily или main с подписью ClamAV.')
    full = DATABASES.keys() <= found.keys()
    daily_at = found.get('daily', (0, 0))[1]
    age = int(time.time()) - daily_at
    messages = []
    if not full:
        messages.append('Неполный набор баз ClamAV.')
    if any(found[key][0] > DATABASES[key][0] for key in found if key in DATABASES):
        messages.append('ClamAV проверит подписи новых баз при запуске сканирования.')
    if 'daily' in found:
        date = datetime.date(1970, 1, 1) + datetime.timedelta(days=found['daily'][1] // 86400)
        messages.append('База daily от ' + date.strftime('%d.%m.%Y') + '.')
        if age < 0:
            messages.append('Дата базы в будущем. Проверьте часы на устройстве.')
        elif age > 7 * 86400:
            messages.append('База старше 7 дней. Нужен новый автономный комплект.')
    labels = [f'{key} {found[key][0]}' if key in DATABASES else 'mango377.ndb' for key in found]
    return dict(summary, ready=True, full=full, databases=labels, reason=' '.join(messages),
                dailyAt=daily_at, stale=not 0 <= age <= 7 * 86400)


def _run(sample, labels):
    args = [str(ROOT / 'bin' / 'clamscan.exe'), '--stdout', '--no-summary', '--fips-limits',
            '--scan-archive=yes', '--bytecode-unsigned=no', '--alert-exceeds-max=yes',
            '--alert-encrypted=yes', '--max-filesize=32M', '--max-scansize=128M',
            '--max-files=1000', '--max-recursion=12', '--max-scantime=0',
            '--cvdcertsdir=' + str(ROOT / 'certs'), '--tempdir=' + str(sample.parent)]
    args.append('--database=' + str(ROOT / 'database'))
    if 'mango377.ndb' in labels:
        args.append('--database=' + str(TEST_DB))
    system = os.environ.get('SystemRoot', r'C:\Windows')
    env = {'SystemRoot': system, 'WINDIR': system, 'PATH': str(Path(system) / 'System32'),
           'TMP': str(sample.parent), 'TEMP': str(sample.parent)}
    return subprocess.run(args + [str(sample)], shell=False, cwd=ROOT / 'bin', env=env,
                          stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                          timeout=150, creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))


def _result(level, message):
    return dict(level=level, reasons=[message], engine='ClamAV')


def _verdict(proc, state):
    lines = proc.stdout.decode('utf-8', errors='replace').splitlines()
    if proc.returncode == 1:
        for line in lines:
            match = re.search(r'sample\.bin: ([\w.\-]{1,160}) FOUND$', line, re.ASCII)
            if match:
                sig = match.group(1)
                if sig.startswith(('Heuristics.Encrypted', 'Heuristics.Limits.Exceeded')):
                    return _result('warn', 'ClamAV не смог проверить всё содержимое. ' + sig)
                return _result('high', 'ClamAV обнаружил совпадение с сигнатурой ' + sig)
        return _result('high', 'ClamAV обнаружил подозрительное содержимое.')
    # "ERROR" can occur in the Windows temp path. Exempt only a well-formed
    # result for our sample, never an error diagnostic or a different filename.
    ok = re.compile(r'(?:(?:[A-Za-z]:)?[\\/](?:[^:]*[\\/])?)?sample\.bin: OK')
    if (proc.returncode != 0 or not any(ok.fullmatch(line) for line in lines)
            or any('error' in line.lower() for line in lines if not ok.fullmatch(line))):
        return _result('unknown', 'ClamAV не завершил проверку файла.')
    return _result('info', 'ClamAV не обнаружил совпадений. ' + state['reason'])


def scan(data: bytes, name: str = '') -> dict:
    """Scan a bounded byte snapshot without executing or modifying the original."""
    if not isinstance(data, bytes) or not 0 < len(data) <= MAX_BYTES:
        return _result('unknown', 'Для ClamAV нужен непустой файл до 32 МиБ.')
    if not SLOT.acquire(blocking=False):
        return _result('unknown', 'ClamAV занят. Дождитесь окончания текущей проверки.')
    try:
        state = status()
        if not state['ready']:
            return _result('unknown', state['reason'])
        # Never use the caller's name. A binary file avoids Windows text-mode
        # stdin translating CRLF or treating byte 0x1a as end of input.
        with tempfile.TemporaryDirectory(prefix='mango-av-') as tmp:
            sample = Path(tmp) / 'sample.bin'
            sample.write_bytes(data)
            return _verdict(_run(sample, state['databases']), state)
    except subprocess.TimeoutExpired:
        return _result('unknown', 'ClamAV не успел проверить файл за 150 секунд.')
    except (OSError, ValueError, subprocess.SubprocessError):
        return _result('unknown', 'Не удалось выполнить проверку ClamAV. Проверьте установку и место на диске.')
    finally:
        SLOT.release()
