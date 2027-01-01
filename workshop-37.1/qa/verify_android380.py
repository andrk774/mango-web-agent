"""Check a 2.1, 2.1.1 or 2.1.2 update path without installing it or accessing private keys."""
from pathlib import Path
import argparse
import hashlib
import re
import subprocess
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "Source/mango-mail"
VERSIONS = {13: "2.1", 14: "2.1.1", 15: "2.1.2"}
# The r2 UI and bundled databases predate the checked-out sources.
RELEASE_211 = {
    "a8092e4fe04378a7293a925403b83fba7397048f559d64b90b7b409e0c99bf2c",
    "66908544651bc14ec7e8f7287d23dec9f6049dd270c206f90db0859623aeed75",
}


def run(*args):
    return subprocess.check_output(args, text=True)


def verify(apksig, aapt2, previous, release):
    signer = re.search(r'SIGNER_19\s*=\s*"([a-f0-9]{64})"', (SRC / "Security380.java").read_text())[1]
    result = run("java", "-cp", apksig, ROOT/"qa/Verify.java", previous, release)
    if result.count("v3=true SHA-256 " + signer) != 2:
        raise ValueError("Expected two v3 signatures matching the on-device reference")
    versions = []
    for apk in (previous, release):
        info = run(aapt2, "dump", "badging", apk)
        match = re.search(r"^package: name='app\.mango\.post' versionCode='([0-9]+)' versionName='([^']+)'", info, re.M)
        if not match or VERSIONS.get(int(match[1])) != match[2]:
            raise ValueError(f"Unexpected identity for {apk}")
        versions.append(int(match[1]))
    before, after = versions
    if before >= after:
        raise ValueError("Version code must increase")
    label = f"{VERSIONS[before]} → {VERSIONS[after]}"
    if run(aapt2, "dump", "permissions", previous) != run(aapt2, "dump", "permissions", release):
        raise ValueError("Permission set changed")
    if after == 14:
        digest = hashlib.sha256()
        with release.open("rb") as f:
            for chunk in iter(lambda: f.read(1024 * 1024), b""):
                digest.update(chunk)
        if digest.hexdigest() not in RELEASE_211:
            raise ValueError("Unexpected 2.1.1 APK digest")
        print(f"PASS {label} package, v3 certificate and runtime reference, permissions, published APK digest")
        return
    html = (SRC / "assets/index.html").read_text()
    names = set(re.findall(r'(?:src|href)="([^"]+)"', html)) | {"index.html"}
    with ZipFile(previous) as old, ZipFile(release) as new:
        for name in names:
            path = SRC / "assets" / name
            if not path.is_file():
                path = ROOT / "app" / name
            if new.read("assets/" + name) != path.read_bytes():
                raise ValueError(f"Source mismatch for {name}")
        for name in old.namelist():
            if name.startswith("lib/") or name.endswith((".ndb", ".crt")):
                if old.read(name) != new.read(name):
                    raise ValueError(f"Unexpected engine or trust anchor change in {name}")
        pinned = {}
        manifests = ["BASE-SHA256SUMS"]
        if "assets/main.cvd" in new.namelist():
            manifests.append("FULL-SHA256SUMS")
        for manifest in manifests:
            for line in (SRC / "clamav" / manifest).read_text().splitlines():
                digest, name = line.split()
                pinned["assets/" + name] = digest
        if set(pinned) != {name for name in new.namelist() if name.endswith((".cvd", ".sign"))}:
            raise ValueError("Unexpected CVD or signature files")
        for name, digest in pinned.items():
            if hashlib.sha256(new.read(name)).hexdigest() != digest:
                raise ValueError(f"Database mismatch for {name}")
    print(f"PASS {label} package, v3 certificate and runtime reference, permissions, libraries, {len(pinned)//2} database pairs, {len(names)} UI assets")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("apksig", type=Path)
    parser.add_argument("aapt2", type=Path)
    parser.add_argument("previous", type=Path)
    parser.add_argument("release", type=Path)
    verify(**vars(parser.parse_args()))
