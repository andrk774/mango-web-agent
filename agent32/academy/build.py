"""Rebuild the vendored, local-only Academy assets. See ACADEMY_RU.md."""

import gzip
import hashlib
import io
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tarfile

HERE = Path(__file__).resolve().parent
DEST = HERE.parent / "public"
DEPS = HERE / "node_modules"


def leb(n):
    return bytes([n]) if n < 128 else bytes([128 + n % 128]) + leb(n >> 7)


def read(stream):
    b = stream.read(1)[0]
    return b if b < 128 else (b & 127) + (read(stream) << 7)


def bounded(raw):
    """Keep the runtime's minimum, cap linear memory at 64 MiB, strip debug info."""
    src = io.BytesIO(raw)
    out = bytearray(src.read(8))
    count = 0
    while section := src.read(1):
        data = src.read(read(src))
        if section == b"\x00":
            continue
        if section == b"\x05":
            mem = io.BytesIO(data)
            assert read(mem) == 1
            flags = read(mem)
            assert flags in (0, 1)
            initial = read(mem)
            limit = min(1024, read(mem) if flags else 1024)
            assert initial <= limit and not mem.read()
            data = b"\x01\x01" + leb(initial) + leb(limit)
            count += 1
        out += section + leb(len(data)) + data
    assert count == 1
    return gzip.compress(bytes(out), compresslevel=9, mtime=0)


def bundle():
    for prefix, fmt in [("editor", "esm"), ("worker", "iife")]:
        subprocess.run(
            [
                str(DEPS / "esbuild/bin/esbuild"),
                prefix + ".mjs",
                "--bundle",
                "--format=" + fmt,
                "--minify",
                "--target=es2020",
                "--outfile=" + str(DEST / ("academy-" + prefix + ".js")),
            ],
            cwd=HERE,
            check=True,
        )
    shutil.copyfile(DEPS / "gsap/dist/gsap.min.js", DEST / "gsap.min.js")


def prepare(archive):
    assert (
        hashlib.sha256(archive.read_bytes()).hexdigest()
        == "dea5d72759983224d0ea976b442be8f3698c2257cee5d596def5239755aeac70"
    )
    with tarfile.open(archive) as npm:

        def asset(name):
            return npm.extractfile("package/dist/langs/" + name).read()

        for lang, name in [
            ("py", "python-3.11.3"),
            ("js", "wasmedge_quickjs"),
            ("sql", "sqlite"),
        ]:
            (DEST / f"academy-{lang}.bin").write_bytes(bounded(asset(name + ".wasm")))
        with tarfile.open(fileobj=io.BytesIO(asset("python-3.11.3.tar.gz"))) as lib:
            (DEST / "academy-lib.bin").write_bytes(
                lib.extractfile("usr/local/lib/python311.zip").read()
            )
        licenses = [npm.extractfile("package/LICENSE").read().decode()]
    for name in json.loads((HERE / "package-lock.json").read_text())["packages"]:
        if not name or "esbuild" in name:
            continue
        for path in (HERE / name).glob("LICENSE*"):
            if path.name != "LICENSE-APACHE":
                licenses.extend([name, path.read_text()])
    (HERE / "NOTICES.txt").write_text("\n\n".join(licenses))


if __name__ == "__main__":
    if len(sys.argv) > 1:
        prepare(Path(sys.argv[1]))
    bundle()
