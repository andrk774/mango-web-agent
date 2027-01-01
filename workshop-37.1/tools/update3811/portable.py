"""Build the offline Windows update directly from committed Git blobs, optionally also a portable ZIP."""
import argparse
from contextlib import ExitStack
import hashlib
import io
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED, ZIP_STORED

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
if __package__:
    from . import apply
else:
    sys.path.insert(0, str(HERE))
    import apply

FOLDER = f"Mango-{apply.VERSION}/"
PREFIX = f"Mango-{apply.VERSION}-Update/"
PATCH = f"Mango-{apply.VERSION}-Update.zip"
MAIN = f"Mango-{apply.VERSION}-Main.zip"
COMBINED = f"Mango-{apply.VERSION}-Update-Full.zip"
PORTABLE = f"Mango-{apply.VERSION}-Windows-x64.zip"
INSTALLER = ("README-RU.md", f"Update-Mango-{apply.VERSION}.cmd", "engine.sha256", "apply.py")
VERIFIER = "app/integrity3811.py"


def sha(data):
    return hashlib.sha256(data).hexdigest()


def git(*args):
    return subprocess.check_output(["git", *args], cwd=ROOT)


def committed(tree):
    """Process one blob at a time, without copying the working folder or expanding prior releases."""
    entries = git("ls-tree", "-rz", tree).split(b"\0")
    with subprocess.Popen(["git", "cat-file", "--batch"], cwd=ROOT,
                          stdin=subprocess.PIPE, stdout=subprocess.PIPE) as proc:
        try:
            for entry in entries:
                if not entry:
                    continue
                header, raw_name = entry.split(b"\t", 1)
                name = raw_name.decode()
                if name == "README.md" or name.startswith(("docs/", "dist-", "tools/compute/",
                                                          "tools/offline/", "tools/physics/")):
                    continue
                mode, kind, oid = header.split()
                if kind != b"blob" or mode not in (b"100644", b"100755"):
                    raise ValueError(f"Unexpected Git object {name}")
                apply.check_release(name)
                proc.stdin.write(oid + b"\n")
                proc.stdin.flush()
                obj, obj_type, size = proc.stdout.readline().split()
                if obj != oid or obj_type != b"blob":
                    raise ValueError(f"Missing Git blob {name}")
                data = proc.stdout.read(int(size))
                if len(data) != int(size) or proc.stdout.read(1) != b"\n":
                    raise ValueError(f"Incomplete Git blob {name}")
                yield name, data
        finally:
            proc.stdin.close()
    if proc.returncode:
        raise RuntimeError("git cat-file failed")


def stamp(template, key, digest):
    if template.count(key) != 1:
        raise ValueError(f"Expected one placeholder {key}")
    return template.replace(key, digest.encode("ascii"))


def put(archive, name, data):
    info = ZipInfo(name)
    info.create_system = 0
    archive.writestr(info, data, compress_type=ZIP_STORED if name.endswith((".zip", ".cvd"))
                     else ZIP_DEFLATED, compresslevel=6)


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
        if name.casefold() in seen or name.casefold() == apply.INDEX.casefold():
            raise ValueError(f"Duplicate or reserved file {name}")
        seen.add(name.casefold())
        if name == VERIFIER:
            verifier = data
            continue
        if name.startswith("tools/update3811/") and name.split("/")[-1] in INSTALLER:
            installer[name.split("/")[-1]] = data
        add(name, data)

    if not verifier or installer.keys() != set(INSTALLER):
        raise ValueError("Missing verifier or installer")
    add(VERIFIER, stamp(verifier, b"@MANGO3811-INDEX@", sha(apply.release_index(files))))
    add(apply.INDEX, apply.release_index(files))
    if not apply.REQUIRED.issubset(files):
        raise ValueError(f"Missing required files {sorted(apply.REQUIRED - files.keys())}")

    manifest = dict(version=apply.VERSION, revision=apply.REVISION, previous=[apply.BASE, apply.VERSION], files=files)
    raw = json.dumps(manifest, sort_keys=True, separators=(",", ":")).encode("utf-8")
    installer["apply.py"] = stamp(installer["apply.py"], b"@MANGO3811-MANIFEST@", sha(raw))
    installer["manifest.json"] = raw
    for name, data in sorted(installer.items()):
        put(patch, PREFIX + name, data)
    return files, installer


def check_zip(path, expected):
    with ZipFile(path) as archive:
        if len(archive.infolist()) != len(expected) or set(archive.namelist()) != set(expected):
            raise ValueError(f"Unexpected archive entries {path.name}")
        for name, digest in expected.items():
            if sha(archive.read(name)) != digest:
                raise ValueError(f"Unexpected data {name}")


def append_main(stage, directory, full):
    """Either a combined update or both parts extracted together produce the same installer."""
    shutil.copyfile(stage / PATCH, stage / COMBINED)
    with ExitStack() as stack:
        extra = stack.enter_context(ZipFile(stage / MAIN, "x"))
        combined = stack.enter_context(ZipFile(stage / COMBINED, "a"))
        portable = stack.enter_context(ZipFile(stage / PORTABLE, "a")) if full else None
        for name, expected in apply.MAIN.items():
            src = apply.source(directory, Path(name).name)
            if src.stat().st_size > 96 * 1024**2:
                raise ValueError(f"Invalid size for {name}")
            data = src.read_bytes()
            if sha(data) != expected:
                raise ValueError(f"Invalid database pair {name}")
            for archive in (extra, combined):
                put(archive, PREFIX + "optional/" + name, data)
            if portable is not None:
                put(portable, FOLDER + name, data)


# The r2 installer was published only as a full release asset. These are all
# changes to its MANGO3811-SHA256.txt relative to the original checked-in ZIP.
# Check the entire reconstructed index, including unchanged entries, before use.
R2_CHANGES = {
    "app/clamwin377.py": "b63151b41c7675f157cd3aebd25ede2567975e937e4b404c2d2b7ded3d30e3ed",
    "app/integrity3811.py": "1617962f0e4556a12cd6dc9333b3dcd359b096ec1541a7a69c296a4db32ca67e",
    "qa/device3811_android.py": "260b8b5a5ca50a7da212fceb24614e5da1fedef9b47e3e1ae6d8157904190ab7",
    "qa/post.py": "c0981e4a054405195817d62db8fa6d209661625aa7fd0dee2b2700e8d0593e14",
    "qa/test_clamwin377.py": "d0e62d1b0a947c1d640df48449fbc0abf149864db834d5c6050d3fb15f2b8e93",
    "qa/test_update3811.py": "c4a9dbbebda8a5076f9fe3877de3b3b32828ec1a1c966e00e5599d6c8e4a0216",
    "qa/ui_documents381.py": "51e0735059c1da51f10d348c48814f43dd9ebcac599c1cadae259becf6f035ca",
    "tools/update3811/apply.py": "15483fcd1c8c026f74f986d745d5be3462af886372e025f2f11235f382aabc14",
}


def shared_baseline(tree):
    """Only reuse bytes common to the three supported Windows releases."""
    with ZipFile(io.BytesIO(git("cat-file", "blob", tree + ":dist-381/Mango-38.1-Update.zip"))) as base:
        index = base.read("Mango-38.1-Update/payload/" + apply.BASE_INDEX)
    baseline = apply.reusable_files(index, apply.BASE_HASH)
    with ZipFile(io.BytesIO(git("cat-file", "blob", tree + ":dist-3811/" + PATCH))) as original:
        index = original.read(PREFIX + "payload/" + apply.INDEX)
    first = apply.reusable_files(index, apply.ORIGINAL_HASH)
    index = apply.release_index({k: ("old", v) for k, v in (first | R2_CHANGES).items()})
    second = apply.reusable_files(index, apply.R2_HASH)
    return {k: v for k, v in baseline.items() if first.get(k) == v == second.get(k)}


def release(destination, full=False, main=None):
    out = Path(destination).resolve()
    out.mkdir(parents=True, exist_ok=True)
    targets = [PATCH, PORTABLE] if full else [PATCH]
    if main:
        targets.extend([MAIN, COMBINED])
    if any((out / name).exists() for name in targets):
        raise FileExistsError("Use a new output directory.")
    tree = git("rev-parse", "HEAD:workshop-37.1").decode().strip()
    baseline = shared_baseline(tree)
    with tempfile.TemporaryDirectory(dir=out) as scratch:
        stage = Path(scratch)
        with ExitStack() as stack:
            patch = stack.enter_context(ZipFile(stage / PATCH, "x"))
            portable = stack.enter_context(ZipFile(stage / PORTABLE, "x")) if full else None
            files, installer = package(committed(tree), baseline, patch, portable)
        expected = {PREFIX + name: sha(data) for name, data in installer.items()}
        expected.update({PREFIX + "payload/" + k: v for k, (kind, v) in files.items() if kind == "new"})
        check_zip(stage / PATCH, expected)
        if main:
            append_main(stage, Path(main).resolve(strict=True), full)
            pair = {PREFIX + "optional/" + k: v for k, v in apply.MAIN.items()}
            check_zip(stage / MAIN, pair)
            check_zip(stage / COMBINED, {**expected, **pair})
        if full:
            contents = {FOLDER + k: v for k, (_, v) in files.items()}
            if main:
                contents.update({FOLDER + k: v for k, v in apply.MAIN.items()})
            check_zip(stage / PORTABLE, contents)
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
    parser.add_argument("--portable", action="store_true", help="Also build the independent Windows x64 ZIP.")
    parser.add_argument("--main", metavar="DIR", help="Include a verified main.cvd and detached signature from DIR.")
    args = parser.parse_args()
    release(args.destination, args.portable, args.main)
