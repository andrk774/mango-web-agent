"""Build the 38.2 Windows update from committed blobs and the verified offline r3 kit."""
import argparse
from contextlib import ExitStack
import hashlib
from itertools import chain
import json
from pathlib import Path
import sys
import tempfile
from zipfile import ZipFile

HERE = Path(__file__).resolve().parent
if not __package__:
    sys.path.insert(0, str(HERE.parents[1]))
from tools.update382 import apply
from tools.update3811.portable import check_zip, committed, git, put, sha, stamp

FOLDER = f"Mango-{apply.VERSION}/"
PREFIX = f"Mango-{apply.VERSION}-Update/"
COMBINED = f"Mango-{apply.VERSION}-Update-Full.zip"
PORTABLE = f"Mango-{apply.VERSION}-Windows-x64.zip"
INSTALLER = ("README-RU.md", f"Update-Mango-{apply.VERSION}.cmd", "engine.sha256", "apply.py")
VERIFIER = "app/integrity382.py"
R3_SHA = "63500afa2a6fdbc3da0ea075da6d3291ed21d2a85a4cacc0728b1a890033e1ca"
R3_PREFIX = "Mango-38.1.1-Update/"


def from_r3(path):
    """The original r3 contains the signed main pair omitted from Git."""
    with Path(path).open("rb") as stream:
        if hashlib.file_digest(stream, "sha256").hexdigest() != R3_SHA:
            raise ValueError("Expected Mango-38.1.1-Update-Full-r3.zip")
        stream.seek(0)
        with ZipFile(stream) as prior:
            index = prior.read(R3_PREFIX + "payload/" + apply.BASE_INDEX)
            baseline = apply.reusable_files(index, apply.BASE_HASH)
            pair = {name: prior.read(R3_PREFIX + "optional/" + name) for name in apply.MAIN}
    if {k: sha(v) for k, v in pair.items()} != apply.MAIN:
        raise ValueError("Unexpected main database or signature")
    return baseline, pair


def package(entries, baseline, patch, portable=None):
    files, installer, seen = {}, {}, set()
    verifier = None

    def add(name, data):
        digest = sha(data)
        if name in apply.ENGINE and apply.ENGINE[name] != digest:
            raise ValueError(f"Unexpected engine file {name}")
        same = baseline.get(name) == digest and not apply.fresh(name)
        files[name] = ["old" if same else "new", digest]
        if not same:
            put(patch, PREFIX + "payload/" + name, data)
        if portable is not None:
            put(portable, FOLDER + name, data)

    for name, data in entries:
        apply.check_release(name)
        if name.casefold() in seen or name.casefold() in (apply.INDEX.casefold(), apply.BASE_INDEX.casefold()):
            raise ValueError(f"Duplicate or reserved file {name}")
        seen.add(name.casefold())
        if name == VERIFIER:
            verifier = data
            continue
        if name.startswith("tools/update382/") and name.removeprefix("tools/update382/") in INSTALLER:
            installer[name.split("/")[-1]] = data
        add(name, data)

    if not verifier or installer.keys() != set(INSTALLER):
        raise ValueError("Missing verifier or installer")
    add(VERIFIER, stamp(verifier, b"@MANGO382-INDEX@", sha(apply.release_index(files))))
    add(apply.INDEX, apply.release_index(files))
    if not apply.REQUIRED.issubset(files):
        raise ValueError(f"Missing required files {sorted(apply.REQUIRED - files.keys())}")

    manifest = dict(version=apply.VERSION, previous=apply.BASE, files=files)
    raw = json.dumps(manifest, sort_keys=True, separators=(",", ":")).encode("utf-8")
    installer["apply.py"] = stamp(installer["apply.py"], b"@MANGO382-MANIFEST@", sha(raw))
    installer["manifest.json"] = raw
    for name, data in sorted(installer.items()):
        put(patch, PREFIX + name, data)
    return files, installer


def release(destination, r3, full=False):
    out = Path(destination).resolve()
    out.mkdir(parents=True, exist_ok=True)
    targets = [COMBINED, PORTABLE] if full else [COMBINED]
    if any((out / name).exists() for name in targets):
        raise FileExistsError("Use a new output directory.")
    tree = git("rev-parse", "HEAD:workshop-37.1").decode().strip()
    baseline, pair = from_r3(r3)
    with tempfile.TemporaryDirectory(dir=out) as scratch:
        stage = Path(scratch)
        with ExitStack() as stack:
            patch = stack.enter_context(ZipFile(stage / COMBINED, "x"))
            portable = stack.enter_context(ZipFile(stage / PORTABLE, "x")) if full else None
            files, installer = package(chain(committed(tree), pair.items()), baseline, patch, portable)
        expected = {PREFIX + name: sha(data) for name, data in installer.items()}
        expected.update({PREFIX + "payload/" + k: v for k, (kind, v) in files.items() if kind == "new"})
        check_zip(stage / COMBINED, expected)
        if full:
            check_zip(stage / PORTABLE, {FOLDER + k: v for k, (_, v) in files.items()})
        print("PASS tree", tree, "files", len(files), "payload", len(expected) - len(installer))
        for name in targets:
            result = out / name
            (stage / name).rename(result)
            with result.open("rb") as stream:
                digest = hashlib.file_digest(stream, "sha256").hexdigest()
            print("PASS", result.stat().st_size, digest, result)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("destination")
    parser.add_argument("--r3", type=Path, required=True, help="The released Mango-38.1.1-Update-Full-r3.zip.")
    parser.add_argument("--portable", action="store_true", help="Also build the standalone Windows x64 ZIP.")
    args = parser.parse_args()
    release(args.destination, args.r3, args.portable)
