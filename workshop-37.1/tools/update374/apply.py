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
            "Start-Mango-37.4.cmd", "Start-Mango-37.4-Offline.cmd"}
LINK = "app/project373.txt"
MODELS = "app/models374.txt"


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


def previous_project(old):
    # 37.3 may have been installed alongside 37.2. Its own demo is only a sample.
    project = old / "demo"
    link = old / LINK
    if os.path.lexists(link):
        src = source(old, LINK)
        if src.stat().st_size > 131072:
            raise ValueError("Слишком длинный путь к прежнему проекту.")
        value = src.read_text(encoding="utf-8-sig").rstrip("\r\n")
        project = Path(value)
        if (not project.is_absolute() or project.name != "demo" or ".." in project.parts
                or project.anchor.startswith(("//", chr(92)*2)) or any(ord(c) < 32 for c in value)):
            raise ValueError("Недопустимый путь в app/project373.txt.")
        if os.name == "nt":
            check_path("/".join(project.parts[1:]))
        for folder in reversed(project.parents):
            plain(folder)
    if not stat.S_ISDIR(plain(project).st_mode):
        raise ValueError("Не найдена папка прежнего проекта demo.")
    return project


def unique_object(pairs):
    fields = dict(pairs)
    if len(fields) != len(pairs):
        raise ValueError("Повторяющиеся ключи в описании пакета.")
    return fields


def install(previous, bundle):
    plain(Path(previous))
    old = Path(previous).resolve(strict=True)
    project = previous_project(old)
    for name in ("app/server.py", "runtime-win64/python.exe"):
        source(old, name)
    target = old.parent / "Mango-37.4"
    if os.path.lexists(target):
        raise FileExistsError(f"Папка уже существует — {target}. Ничего не заменено.")

    plain(Path(bundle))
    bundle = Path(bundle).resolve(strict=True)
    plain(bundle / "payload")
    manifest = json.loads(source(bundle, "manifest.json").read_text(encoding="utf-8"),object_pairs_hook=unique_object)
    if manifest["version"] != "37.4":
        raise ValueError("Неподходящая версия обновления.")
    files = manifest["files"]
    if not isinstance(files, dict) or not REQUIRED.issubset(files):
        raise ValueError("В обновлении нет обязательных файлов Mango 37.4.")
    seen = {LINK.casefold(),MODELS.casefold()}
    plan = []
    for name, (kind, digest) in files.items():
        check_path(name)
        if (kind not in ("old", "new") or name.casefold() in seen
                or name.casefold().startswith((LINK + "/", MODELS + "/"))
                or not isinstance(digest, str) or len(digest) != 64
                or any(c not in "0123456789abcdef" for c in digest)):
            raise ValueError(f"Неверная запись в обновлении — {name}")
        if kind == "old" and name.split("/")[0].casefold() in ("demo", "gpu-models"):
            raise ValueError("Обновление не копирует данные пользователя.")
        seen.add(name.casefold())
        src = source(old if kind == "old" else bundle / "payload", name)
        plan.append((name, src, digest))
    stage = Path(tempfile.mkdtemp(prefix=".mango-374-", dir=old.parent))
    try:
        for name, src, digest in plan:
            copy_checked(src, stage / name, digest)
        with (stage / LINK).open("x", encoding="utf-8") as marker:
            marker.write(str(project))
        if project.parent != old and (old / "GPU-Models").is_dir():
            plain(old / "GPU-Models")
            # A 37.3 upgrade may still point to the original demo from 37.2.
            # The sibling name keeps newer models discoverable without copying them.
            (stage / MODELS).write_text(old.name,encoding="utf-8")
        if os.path.lexists(target):
            raise FileExistsError(f"Папка уже существует — {target}")
        stage.rename(target)
    except BaseException:
        shutil.rmtree(stage, ignore_errors=True)
        raise
    return target


if __name__ == "__main__":
    try:
        previous = sys.argv[1] if len(sys.argv) == 2 else os.environ.get("MANGO374_PREVIOUS")
        if not previous:
            raise ValueError("Укажите папку предыдущей версии Mango 37.3 или 37.2.")
        result = install(previous, Path(__file__).parent)
        print(f"Готово. Откройте {result / 'Start-Mango-37.4-Offline.cmd'}")
        print("Сохраните старые папки. Путь к проекту указан в app/project373.txt.")
    except (OSError, ValueError, KeyError, TypeError) as exc:
        print(f"Установка остановлена. {exc}", file=sys.stderr)
        sys.exit(1)
