"""Rebuild either offline 38.3 installer from the exact full 38.2.1 package.
Python 3.11+, zstd CLI. No network requests. Existing files are never replaced.
"""
import argparse
import hashlib
from pathlib import Path
import shutil
import subprocess
import tempfile

HERE = Path(__file__).resolve().parent
DELTA = HERE.parents[1] / ".github/assets-383"
FILES = {
    "windows": (
        "Mango-38.2.1-Update-Full.zip",
        "9d011708e535f82c263e4178ad9f9e2e5762724e3d51cf55b38175984f270173",
        "b3f856ba2e1c1a744c05797474b829f84827f339744a84e2fd6c29c5952faea9",
        "Mango-38.3-Update-Full.zip",
        "1ad7f965bf2e268906b44caa5789b88acfbda2e9e02b2b54d83cfd3bf08b3e52",
    ),
    "android": (
        "Mango-Mail-2.2.1-Full.apk",
        "87f947af0b314fa763a8ca1b6a16b671065ca72b6cd4bcab35e311aad833702f",
        "c2419c7616ff703d0c83504ba58808bcd1f3cba1961d20e8c8bfaca1d1dee147",
        "Mango-Mail-2.3-Full.apk",
        "961309138afbe85274bb707bb4d00a4da7be4fb29401645900aa1f0578d07021",
    ),
}


def verify(path, expected):
    with path.open("rb") as file:
        if hashlib.file_digest(file, "sha256").hexdigest() != expected:
            raise ValueError(f"SHA-256 не совпадает для {path}")


def rebuild(system, base, destination):
    source, original_sha, patch_sha, output, result_sha = FILES[system]
    before = (base / source).resolve(strict=True)
    patch = DELTA / (system + ".zst")
    target = destination / output
    if target.exists() or target.is_symlink():
        raise FileExistsError(f"Файл уже существует {target}")
    verify(before, original_sha)
    verify(patch, patch_sha)
    zstd = shutil.which("zstd")
    if not zstd:
        raise RuntimeError("Для восстановления нужен zstd в PATH.")
    destination.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=destination) as temporary:
        result = Path(temporary) / output
        subprocess.run([zstd, "-d", "--long=29", "--patch-from=" + str(before),
                        str(patch), "-o", str(result)], check=True)
        verify(result, result_sha)
        # Exclusive creation also works on a FAT32 USB drive with no hard links.
        with result.open("rb") as src, target.open("xb") as dst:
            shutil.copyfileobj(src, dst, 1024 * 1024)
        verify(target, result_sha)
    print(f"SHA-256 OK  {target}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("system", choices=FILES)
    parser.add_argument("base", type=Path, help="Каталог исходного пакета 38.2.1 или 2.2.1 Full")
    parser.add_argument("destination", type=Path, help="Куда сохранить проверенный пакет")
    args = parser.parse_args()
    try:
        rebuild(args.system, args.base, args.destination.resolve())
    except (ValueError, OSError, RuntimeError, subprocess.CalledProcessError) as error:
        parser.error(str(error))
