"""Fetch the optional portable Mono and PHP runtime for Debian 13 amd64.
Unpack only pinned packages, without sudo, maintainer scripts or package manager changes.
"""

import hashlib
import json
from pathlib import Path
import subprocess
import tempfile

if __name__ == "__main__":
    base = Path(__file__).resolve().parent
    pins = json.loads((base / "debian102.json").read_text())
    work = base.parent / "work"
    work.mkdir(mode=0o700, exist_ok=True)
    target = work / "academy-tools"
    if target.exists():
        raise SystemExit("work/academy-tools already exists")
    with tempfile.TemporaryDirectory(dir=work) as tmp:
        stage = Path(tmp) / "kit"
        for name, (path, sha) in pins.items():
            if not path.startswith("pool/main/") or ".." in path:
                raise ValueError(name)
            archive = Path(tmp) / "package.deb"
            subprocess.run(
                [
                    "curl",
                    "--proto",
                    "=https",
                    "-fsSL",
                    "--max-time",
                    "90",
                    "-o",
                    archive,
                    "https://deb.debian.org/debian/" + path,
                ],
                check=True,
            )
            if hashlib.sha256(archive.read_bytes()).hexdigest() != sha:
                raise ValueError(name)
            subprocess.run(["dpkg-deb", "-x", archive, stage], check=True)
        stage.rename(target)
