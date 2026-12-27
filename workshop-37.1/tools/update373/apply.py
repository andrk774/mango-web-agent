"""Offline Windows portable update. The existing installation is read-only."""
import hashlib
import json
import os
from pathlib import Path, PureWindowsPath
import shutil
import stat
import sys
import tempfile

REQUIRED = {"runtime-win64/python.exe", "app/server.py",
            "Start-Mango-37.3.cmd", "Start-Mango-37.3-Offline.cmd"}
LINK = "app/project373.txt"


def check_path(name):
    parts = name.split("/")
    if any(not part or part.endswith((".", " ")) or PureWindowsPath(part).is_reserved()
           or any(c in '\\:*?"<>|' or ord(c) < 32 for c in part) for part in parts):
        raise ValueError(f"Некорректный путь в обновлении — {name!r}")


def plain(path):
    mode = path.lstat()
    if stat.S_ISLNK(mode.st_mode) or getattr(mode, "st_file_attributes", 0) & 0x400:
        raise ValueError(f"Обнаружена ссылка или точка повторной обработки — {path}")
    return mode


def source(root, name):
    path = root
    for part in name.split("/"):
        path = path / part
        mode = plain(path)
    if not stat.S_ISREG(mode.st_mode):
        raise ValueError(f"Ожидался файл — {path}")
    return path


def copy_checked(src, dest, expected):
    digest = hashlib.sha256()
    dest.parent.mkdir(parents=True, exist_ok=True)
    with src.open("rb") as infile, dest.open("xb") as out:
        for block in iter(lambda: infile.read(1024 * 256), b""):
            digest.update(block)
            out.write(block)
    if digest.hexdigest() != expected:
        raise ValueError(f"Контрольная сумма не совпала — {src}. Используйте полную сборку.")
    if os.name != "nt":
        shutil.copymode(src, dest)


def install(previous, bundle):
    old = Path(previous).resolve(strict=True)
    project = old / "demo"
    if not stat.S_ISDIR(plain(project).st_mode):
        raise ValueError("Не найдена папка demo в выбранной поставке.")
    for name in ("app/server.py", "runtime-win64/python.exe"):
        source(old, name)
    target = old.parent / "Mango-37.3"
    if os.path.lexists(target):
        raise FileExistsError(f"Папка уже существует — {target}. Ничего не заменено.")

    bundle = Path(bundle).resolve(strict=True)
    plain(bundle / "payload")
    manifest = json.loads(source(bundle, "manifest.json").read_text(encoding="utf-8"))
    if manifest["version"] != "37.3":
        raise ValueError("Неподходящая версия обновления.")
    files = manifest["files"]
    if not REQUIRED.issubset(files):
        raise ValueError("В обновлении нет обязательных файлов Mango 37.3.")
    seen = {LINK.casefold()}
    plan = []
    for name, (kind, digest) in files.items():
        check_path(name)
        if kind not in ("old", "new") or name.casefold() in seen:
            raise ValueError(f"Неверная запись в обновлении — {name}")
        if kind == "old" and name.split("/")[0].casefold() in ("demo", "gpu-models"):
            raise ValueError("Обновление не копирует данные пользователя.")
        seen.add(name.casefold())
        src = source(old if kind == "old" else bundle / "payload", name)
        plan.append((name, src, digest))
    stage = Path(tempfile.mkdtemp(prefix=".mango-373-", dir=old.parent))
    try:
        for name, src, digest in plan:
            copy_checked(src, stage / name, digest)
        (stage / LINK).write_text(str(project), encoding="utf-8")
        if os.path.lexists(target):
            raise FileExistsError(f"Папка уже существует — {target}")
        stage.rename(target)
    except BaseException:
        shutil.rmtree(stage, ignore_errors=True)
        raise
    return target


if __name__ == "__main__":
    try:
        previous = sys.argv[1] if len(sys.argv) == 2 else os.environ.get("MANGO373_PREVIOUS")
        if not previous:
            raise ValueError("Укажите папку предыдущей версии Mango 37.2.")
        result = install(previous, Path(__file__).parent)
        print(f"Готово. Откройте {result / 'Start-Mango-37.3-Offline.cmd'}")
        print("Сохраните старую папку — проект остаётся в ней.")
    except (OSError, ValueError, KeyError, TypeError) as exc:
        print(f"Установка остановлена. {exc}", file=sys.stderr)
        sys.exit(1)
