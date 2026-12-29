"""Build an optional Windows x64 ZIP from a clean portable release and external ClamAV main 63."""
import argparse
import hashlib
from pathlib import Path
import sys
import tempfile
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED, ZIP_STORED

if not __package__:
    sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from tools.update377.apply import ENGINE, REQUIRED, VERSION, check_release, plain, source

ROOT = f"Mango-{VERSION}/"
INDEX = f"MANGO{VERSION.replace('.', '')}-SHA256.txt"
MAIN = {
    "ClamAV/database/main.cvd": "0b2182d229f46981ec8f535382222f7c9dfdd656b250ad47988b910a8d302365",
    "ClamAV/database/main-63.cvd.sign": "c030a2235e0ac8b53f95bc6f79563c2b3ddfdcf4fd1d722634578a79530898e2",
}


def checksum(stream, writer=None):
    digest = hashlib.sha256()
    for block in iter(lambda: stream.read(1024 * 1024), b""):
        digest.update(block)
        if writer is not None:
            writer.write(block)
    return digest.hexdigest()


def inventory(portable, database):
    paths = {}
    expected = {}
    for row in source(portable, INDEX).read_text(encoding="utf-8").splitlines():
        digest, name = row.split("  ", 1)
        check_release(name)
        if (name.casefold() == INDEX.casefold() or name in expected or len(digest) != 64
                or any(c not in "0123456789abcdef" for c in digest)
                or (name in ENGINE and digest != ENGINE[name])):
            raise ValueError(f"Неверная запись контрольных сумм — {name}")
        expected[name] = digest
        paths[name] = source(portable, name)
    if not REQUIRED.issubset(paths) or len({name.casefold() for name in paths}) != len(paths):
        raise ValueError("Для сборки нужна чистая стандартная поставка Mango.")
    for path in portable.rglob("*"):
        plain(path)
        if not path.is_dir() and path != portable / INDEX and path.relative_to(portable).as_posix() not in paths:
            raise ValueError(f"Файл отсутствует в списке контрольных сумм — {path}")
    for name, digest in MAIN.items():
        paths[name] = source(database, Path(name).name)
        expected[name] = digest
    return paths, expected


def member(name):
    info = ZipInfo(ROOT + name, date_time=(2026, 12, 29, 0, 0, 0))
    info.create_system = 0
    info.compress_type = ZIP_STORED if name.endswith((".cvd", ".zip")) else ZIP_DEFLATED
    return info


def build_full(portable, database, output=None):
    portable, database = Path(portable), Path(database)
    plain(portable)
    plain(database)
    portable, database = portable.resolve(strict=True), database.resolve(strict=True)
    output = Path(output) if output else portable.parent / f"Mango-{VERSION}-Windows-x64-Full.zip"
    output = output.absolute()
    if any(output.resolve().is_relative_to(root) for root in (portable, database)):
        raise ValueError("Сохраните отдельный ZIP вне исходных папок.")
    if output.exists() or output.is_symlink():
        raise FileExistsError(output)
    paths, expected = inventory(portable, database)
    manifest = "".join(f"{expected[k]}  {k}\n" for k in sorted(expected)).encode()
    output.parent.mkdir(parents=True, exist_ok=True)
    # Verify the complete archive before creating the destination. Neither input is modified.
    with tempfile.TemporaryFile(dir=output.parent) as tmp:
        with ZipFile(tmp, "w") as archive:
            for name in sorted(paths):
                with paths[name].open("rb") as stream, archive.open(member(name), "w") as writer:
                    if checksum(stream, writer) != expected[name]:
                        raise ValueError(f"Контрольная сумма не совпала — {name}")
            archive.writestr(member(INDEX), manifest)
        with ZipFile(tmp) as archive:
            if (archive.namelist() != [ROOT + k for k in sorted(expected)] + [ROOT + INDEX]
                    or archive.read(ROOT + INDEX) != manifest):
                raise ValueError("Неверный состав ZIP.")
            for name, digest in expected.items():
                with archive.open(ROOT + name) as stream:
                    if checksum(stream) != digest:
                        raise ValueError(f"Проверка ZIP не пройдена — {name}")
        tmp.seek(0)
        with output.open("xb") as target:
            digest = checksum(tmp, target)
    print("PASS", len(paths) + 1, digest, output)
    return output


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("portable", type=Path)
    cli.add_argument("database", type=Path, help="Folder with main.cvd and main-63.cvd.sign")
    cli.add_argument("--output", type=Path)
    args = cli.parse_args()
    build_full(args.portable, args.database, args.output)
