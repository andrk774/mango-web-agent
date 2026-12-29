#!/usr/bin/env python3
"""Rebuild the two vendored Android CLI bundles from local Termux .deb files."""
from pathlib import Path
from hashlib import sha256
from tempfile import TemporaryDirectory
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo
import subprocess
import sys

here = Path(__file__).resolve().parent
libs = ('clamav', 'clammspack', 'android-support', 'crypto', 'ssl', 'z', 'bz2',
        'pcre2-8', 'xml2', 'json-c', 'iconv')


def package(abi, source):
    with TemporaryDirectory() as unpacked:
        for line in (here / 'packages.tsv').read_text().splitlines():
            platform, expected, url = line.split('\t')
            if platform != abi:
                continue
            deb = source / url.rsplit('/', 1)[1]
            if sha256(deb.read_bytes()).hexdigest() != expected:
                raise ValueError(f'Package checksum mismatch: {deb}')
            subprocess.run(['dpkg-deb', '-x', deb, unpacked], check=True)
        prefix = Path(unpacked) / 'data/data/com.termux/files/usr'
        cert = prefix / 'etc/clamav/certs/clamav.crt'
        if cert.read_bytes() != (here.parent / 'assets/clamav/clamav.crt').read_bytes():
            raise ValueError('Bundled ClamAV CA differs from the package')
        files = {'libclamscan.so': prefix / 'bin/clamscan'}
        for lib in libs:
            name = 'lib' + lib + '.so'
            files[name] = prefix / 'lib' / name
        with ZipFile(here / (abi + '.zip'), 'w') as archive:
            for name, path in sorted(files.items()):
                if not path.resolve().is_relative_to(prefix):
                    raise ValueError(f'Unexpected symlink: {path}')
                entry = ZipInfo(f'lib/{abi}/{name}')
                entry.create_system = 3
                entry.external_attr = 0o100755 << 16
                archive.writestr(entry, path.read_bytes(), ZIP_DEFLATED, 9)


if __name__ == '__main__':
    if len(sys.argv) != 2:
        sys.exit('usage: python3 package.py directory-containing-debs')
    for architecture in ('arm64-v8a', 'x86_64'):
        package(architecture, Path(sys.argv[1]))
