"""Compare every unpacked file with the original offline distribution.
ZIP time stamps and compression levels may differ on another platform.
"""
import hashlib
from pathlib import Path
import sys
from zipfile import ZipFile

def fingerprint(file):
    result = hashlib.sha256()
    with ZipFile(file) as z:
        names = z.namelist()
        if len(names) != len(set(names)):
            raise ValueError("duplicate ZIP entries")
        for name in sorted(names):
            result.update(name.encode("utf8") + b"\0")
            with z.open(name) as f:
                result.update(hashlib.file_digest(f, "sha256").digest())
    return result.hexdigest()

if __name__ == "__main__":
    for line in Path(__file__).with_name("unpacked.sha256").read_text().splitlines():
        expected, filename = line.split()
        actual = fingerprint(Path(sys.argv[1]) / filename)
        if actual != expected:
            raise SystemExit(f"{filename}: unexpected contents ({actual})")
        print(f"{filename}: all files match, digest {actual}")
