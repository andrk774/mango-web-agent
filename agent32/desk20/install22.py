"""Check a release or copy it into a new private, versioned application directory."""
from pathlib import Path
import hashlib
import json
import os
import re
import shutil
import sys
import tempfile

BASE = Path(__file__).resolve().parent


def check(folder):
    paths = json.loads((folder / "MANIFEST22.json").read_text(encoding="utf8"))
    if not {"runtime/python.exe", "Start-Mango.cmd", "desk20/launch.py", "public/desktop20.js"} <= paths.keys():
        raise ValueError("Incomplete manifest")
    seen = set()
    for name, expected in paths.items():
        if not re.fullmatch(r"[\w +@()\-./]+", name) or name.casefold() in seen:
            raise ValueError("Invalid filename in manifest")
        seen.add(name.casefold())
        current = folder
        for part in name.split("/"):
            if not part or part.endswith((" ", ".")) or Path(part).is_reserved():
                raise ValueError("Invalid path in manifest")
            current = current / part
            if current.is_symlink() or getattr(current, "is_junction", lambda: False)():
                raise ValueError("Links are not supported")
        if not current.resolve(strict=True).is_relative_to(folder.resolve()):
            raise ValueError("Invalid release path")
        with current.open("rb") as stream:
            actual = hashlib.file_digest(stream, "sha256").hexdigest()
        if actual != expected:
            raise ValueError("File failed SHA-256 check — " + name)
    return paths


def install(base, local, programs):
    paths = check(base)
    root = local / "Mango"
    root.mkdir(parents=True, exist_ok=True)
    programs.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=root) as staging:
        bundle = Path(staging) / "files"
        for name in [*paths, "MANIFEST22.json"]:
            dst = bundle / name
            dst.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(base / name, dst)
        check(bundle)
        for suffix in [""] + [f"-{i}" for i in range(2, 100)]:
            dest = root / ("Desktop31" + suffix)
            launcher = programs / ("Mango 31" + suffix + ".cmd")
            if dest.exists() or launcher.exists():
                continue
            bundle.rename(dest)
            with launcher.open("x", encoding="ascii", newline="\r\n") as f:
                f.write('@echo off\nsetlocal DisableDelayedExpansion\n"%LOCALAPPDATA%\\Mango\\' + dest.name + '\\Start-Mango.cmd"\n')
            return dest
        raise ValueError("Too many separate copies")


def main():
    paths = check(BASE)
    print(f"Verified {len(paths)} files (SHA-256).")
    if sys.platform == "win32":
        import sqlite3
        print("SQLite", sqlite3.sqlite_version)
    if sys.argv[1:] == ["--install"] and sys.platform == "win32":
        programs = Path(os.environ["APPDATA"]) / "Microsoft/Windows/Start Menu/Programs"
        print("Installed at", install(BASE, Path(os.environ["LOCALAPPDATA"]), programs))
    elif len(sys.argv) != 1:
        raise ValueError("Use Install-Mango.cmd on Windows.")


if __name__ == "__main__":
    try:
        main()
    except (ImportError, OSError, ValueError, TypeError, AttributeError) as err:
        sys.exit("Mango check failed — " + str(err))
