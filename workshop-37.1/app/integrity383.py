"""Read-only local integrity check of installed Windows program files."""
import hashlib
from pathlib import Path
import stat

# Stamped by tools/update383/portable.py. Keep a checkout distinct from an installed ZIP.
INDEX_PIN = "@MANGO383-INDEX@"
INDEX = "MANGO383-SHA256.txt"
SELF = "app/integrity383.py"
VIDEO = {"app/video382.py", "app/video382.css", "app/video382.js", "app/video-core382.js",
         "app/video-render382.js", "app/video-zip382.js", "app/video-speech382.js",
         "app/video-vosk382.js", "app/video-ru382.tar.gz"}
REQUIRED = VIDEO | {SELF, "app/server.py", "app/hub37.html", "app/hub37.js", "app/hub37.py",
                    "app/security380.js", "app/documents381.js", "runtime-win64/python.exe"}
SCOPE = ("app/", "ClamAV/bin/", "ClamAV/certs/", "runtime-win64/", "winrust/")
LAUNCH = {"Start-Mango-38.3.cmd", "Start-Mango-38.3-Offline.cmd"}
REQUIRED.update(LAUNCH)
REQUIRED.update({"app/mesh383.py", "app/mesh383.js", "app/center383.css", "app/center383.js",
                    "app/voice383.js", "app/video-speech382.js", "app/hub383.js", "app/usbsha.js"})


def _file(root, name):
    path = root
    for part in name.split("/"):
        if part in ("", ".", "..") or "\\" in part or ":" in part:
            raise ValueError("path")
        path = path / part
        info = path.lstat()
        if stat.S_ISLNK(info.st_mode) or getattr(info, "st_file_attributes", 0) & 0x400:
            raise ValueError("link")
    if not stat.S_ISREG(info.st_mode):
        raise ValueError("file")
    return path.open("rb")


def _records(root, pin):
    with _file(root, INDEX) as stream:
        raw = stream.read(2 * 1024 * 1024 + 1)
    if len(raw) > 2 * 1024 * 1024:
        raise ValueError("size")

    # Avoid a circular hash. The verifier itself has a normal checksum in the
    # installed index, but only the other lines are pinned in the verifier.
    anchor = hashlib.sha256()
    records = {}
    seen = set()
    for row in raw.splitlines(keepends=True):
        digest, sep, name = row[:-1].decode("utf-8").partition("  ")
        if (not row.endswith(b"\n") or not sep or not name or name.casefold() in seen
                or len(digest) != 64 or any(c not in "0123456789abcdef" for c in digest)):
            raise ValueError("index")
        seen.add(name.casefold())
        if name != SELF:
            anchor.update(row)
        if name.startswith(SCOPE) or name in LAUNCH:
            records[name] = digest
    if anchor.hexdigest() != pin or not REQUIRED.issubset(records):
        raise ValueError("index")
    return records


def _verify(root, pin):
    result = dict(ok=False, checked=0, missing=0, changed=0, available=len(pin) == 64, detail="")
    if not result["available"]:
        result["detail"] = "Для проверки нужна распакованная поставка Mango 38.3 для Windows."
        return result
    try:
        records = _records(root, pin)
    except (OSError, ValueError):
        result["detail"] = "Список файлов отсутствует, повреждён или не соответствует версии Mango."
        return result

    for name, expected in records.items():
        result["checked"] += 1
        try:
            with _file(root, name) as stream:
                digest = hashlib.sha256()
                for block in iter(lambda: stream.read(256 * 1024), b""):
                    digest.update(block)
            if digest.hexdigest() != expected:
                result["changed"] += 1
        except FileNotFoundError:
            result["missing"] += 1
        except (OSError, ValueError):
            result["changed"] += 1
    result["ok"] = not (result["missing"] or result["changed"])
    detail = (f"Проверено файлов — {result['checked']}. Все совпадают с поставкой." if result["ok"] else
              f"Проверено файлов — {result['checked']}. Отсутствуют — {result['missing']}, "
              f"изменены или недоступны — {result['changed']}.")
    result["detail"] = detail
    return result


def verify():
    """Check only pinned program files. Never enumerate the profile, models, AV databases or project."""
    return _verify(Path(__file__).resolve().parents[1], INDEX_PIN)
