"""Offline Windows portable update. The existing installation is read-only."""
import hashlib
import json
import ntpath
import os
from pathlib import Path, PureWindowsPath
import shutil
import stat
import sys
import tempfile

VERSION = "38.1"
BASE = "38.0"
INDEX = "MANGO381-SHA256.txt"
BASE_INDEX = "MANGO380-SHA256.txt"
BASE_HASH = "fa17ddd1a2e7bce16b481ca03ca5d06812c199b1d26b82ef3872230b41aeb792"
ENGINE_HASH = "f14d2334f340d32851d8428dd3b37c7ab7b1bc8060cd426e4cfe613e61d82ee9"
# The release builder stamps this installer, separately from manifest.json and payload/.
# Check the downloaded ZIP against the published checksum before running the installer.
MANIFEST_HASH = "@MANGO381-MANIFEST@"
REQUIRED = {INDEX, "app/integrity381.py", "app/documents381.js", "app/security380.js", "app/security380.css", "app/security380.py",
            "app/monitor379.js", "app/monitor379.py", "app/pro379.css", "app/pro379.js",
            "app/space379.js", "app/space379.css", "app/space379.py", "app/player373.js",
            "runtime-win64/python.exe", "app/server.py", "app/sculta.exe",
            "Source/sculta-0.5.1.tar.gz", "licenses/Sculta-GPL-3.0.txt",
            "app/sculta375.js", "app/forma375.html", "app/perf375.js", "app/perf375.css",
            "app/guard-core376.js", "app/guard376.js", "app/guard376.css", "app/guard376.py",
            "app/guard-zip376.js", "app/av377.js", "app/mango377.ndb", "app/clamwin377.py",
            "app/desk378.py", "app/widgets378.js", "app/widgets378.css",
            "app/desk378.js", "app/desk378.css", "app/vault378.js", "app/vault378.css", "app/vault378.py",
            f"Start-Mango-{VERSION}.cmd", f"Start-Mango-{VERSION}-Offline.cmd"}
LINK = "app/project373.txt"
LEGACY_MODELS = "app/models374.txt"
MODELS = "app/models375.json"
MARKERS = (LINK, LEGACY_MODELS, MODELS)
SEEDS = {"demo/index.html", "demo/list.csv", "GPU-Models/README.txt"}
# A release must never carry private protection records or a local ClamAV installation.
PRIVATE_EXT = (".keystore", ".jks", ".pem", ".pyc", ".gguf", ".log", ".p12", ".env",
               ".cvd", ".cld", ".cud", ".hdb", ".hsb", ".mdb", ".msb", ".ndb", ".ldb") + tuple(
    ext + suffix for ext in (".sqlite", ".sqlite3", ".db") for suffix in ("", "-wal", "-shm", "-journal")
)
PRIVATE_NAMES = {".local", ".git", "__pycache__", "clamscan.exe", "freshclam.exe",
                 "clamd.exe", "clamd.conf", "freshclam.conf", "libclamav.dll"}
ANDROID_AV = ("Source/mango-mail/clamav/", "Source/mango-mail/assets/clamav/")


def reserved(part):
    # ntpath.isreserved supersedes PureWindowsPath.is_reserved in Python 3.13.
    if hasattr(ntpath, "isreserved"):
        return ntpath.isreserved(part)
    return PureWindowsPath(part).is_reserved()


def check_path(name):
    parts = name.split("/")
    if any(not part or part.endswith((".", " ")) or reserved(part)
           or any(c in '\\:*?"<>|' or ord(c) < 32 for c in part) for part in parts):
        raise ValueError(f"Некорректный путь в обновлении — {name!r}")


def check_release(name):
    """Avoid carrying profile data, installation markers or user models into a build."""
    check_path(name)
    if name in ENGINE:
        return
    lower = name.casefold()
    parts = lower.split("/")
    if ((parts[0] in ("demo", "gpu-models") and name not in SEEDS)
            or ("clamav" in parts and not name.startswith(ANDROID_AV))
            or (lower.endswith(PRIVATE_EXT) and name != "app/mango377.ndb")
            or any(p.startswith(".mango") or p in PRIVATE_NAMES for p in parts)
            or any(p.startswith("desk378-") and p.endswith(".json") for p in parts)
            or any(lower == m or lower.startswith(m + "/") for m in MARKERS)):
        raise ValueError(f"В поставке не должно быть пользовательских данных — {name}")


def reusable_files(index, expected):
    if hashlib.sha256(index).hexdigest() != expected:
        raise ValueError("Не совпала контрольная сумма списка файлов. Проверьте комплект Mango.")
    return {name: digest for digest, name in
            (row.split("  ", 1) for row in index.decode("utf-8").splitlines())}


def read_index(root, name):
    limit = 2 * 1024 * 1024
    with source(root, name).open("rb") as stream:
        data = stream.read(limit + 1)
    if len(data) > limit:
        raise ValueError(f"Слишком большой список файлов — {name}")
    return data


def release_index(files):
    return "".join(f"{files[name][1]}  {name}\n" for name in sorted(files) if name != INDEX).encode()


def fresh(name):
    return name in SEEDS or name.startswith("ClamAV/database/")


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


# Pin the complete redistributable Windows engine independently of any user installation.
ENGINE = reusable_files(read_index(Path(__file__).parent, "engine.sha256"), ENGINE_HASH)
if (not {"ClamAV/bin/clamscan.exe", "ClamAV/bin/libclamav.dll", "ClamAV/certs/clamav.crt",
         "ClamAV/database/daily.cvd", "ClamAV/database/bytecode.cvd", "ClamAV/COPYING.txt"} <= ENGINE.keys()
        or any(not name.startswith("ClamAV/") for name in ENGINE)):
    raise ValueError("Неверный список файлов движка ClamAV.")
REQUIRED.update(ENGINE)

# Optional exact pair also shipped in the official full package.
MAIN = {
    "ClamAV/database/main.cvd": "0b2182d229f46981ec8f535382222f7c9dfdd656b250ad47988b910a8d302365",
    "ClamAV/database/main-63.cvd.sign": "c030a2235e0ac8b53f95bc6f79563c2b3ddfdcf4fd1d722634578a79530898e2",
}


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


def restore_main(old, stage):
    """Keep Full installations full without trusting a filename or running any old scanner."""
    try:
        for directory in (old / "ClamAV", old / "ClamAV/database"):
            if not stat.S_ISDIR(plain(directory).st_mode):
                return
        entries = {entry.name for entry in directory.iterdir()}
    except FileNotFoundError:
        return
    except (OSError, ValueError):
        print("Не удалось проверить старые базы. Прежняя папка ClamAV остаётся без изменений.")
        return

    expected = {Path(name).name for name in ENGINE if name.startswith("ClamAV/database/")}
    updates = entries - expected
    if not updates:
        return

    if all(Path(name).name in entries for name in MAIN):
        # Stage the pair together. Missing, altered and linked files must never
        # leave just a database or just its signature in the installed folder.
        with tempfile.TemporaryDirectory(dir=stage) as scratch:
            try:
                for name, checksum in MAIN.items():
                    path = source(old, name)
                    if path.stat().st_size > (96 * 1024**2 if name.endswith(".cvd") else 65536):
                        raise ValueError("Превышен размер базы ClamAV.")
                    copy_checked(path, Path(scratch) / path.name, checksum)
            except (ValueError, FileNotFoundError):
                pass
            else:
                for name in MAIN:
                    leaf = Path(name).name
                    (Path(scratch) / leaf).rename(stage / name)
                    updates.discard(leaf)
    if updates:
        print("Есть дополнительные или изменённые базы. Они остались в прежней папке. "
              "Для переноса см. раздел «Базы ClamAV» в README-RU.md.")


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


def model_folders(old, project):
    """Retain intermediate model locations in newest-first order, without copying models."""
    names = []
    if project.parent != old and os.path.lexists(old / "GPU-Models"):
        names.append(old.name)
    if os.path.lexists(old / MODELS):
        marker = source(old, MODELS)
        if marker.stat().st_size > 65536:
            raise ValueError("Слишком большой список папок моделей.")
        siblings = json.loads(marker.read_text(encoding="utf-8-sig"))
        if type(siblings) is not list or len(siblings) > 16 or not all(type(s) is str for s in siblings):
            raise ValueError("Проверьте список папок моделей в app/models375.json.")
        names.extend(siblings)
    elif os.path.lexists(old / LEGACY_MODELS):
        marker = source(old, LEGACY_MODELS)
        if marker.stat().st_size > 4096:
            raise ValueError("Слишком длинное имя папки с моделями.")
        names.append(marker.read_text(encoding="utf-8-sig").rstrip("\r\n"))

    result = []
    for name in names:
        check_path(name)
        if "/" in name:
            raise ValueError("Укажите имя соседней папки с моделями без разделителей пути.")
        sibling = old.parent / name
        plain(sibling)
        source(sibling, "app/server.py")
        if not stat.S_ISDIR(plain(sibling / "GPU-Models").st_mode):
            raise ValueError(f"Нет папки моделей — {sibling}")
        if sibling != project.parent and name not in result:
            result.append(name)
    if len(result) > 16:
        raise ValueError("Превышен лимит в 16 соседних папок моделей.")
    return result


def unique_object(pairs):
    fields = dict(pairs)
    if len(fields) != len(pairs):
        raise ValueError("Повторяющиеся ключи в описании пакета.")
    return fields


def install(previous, bundle):
    plain(Path(previous))
    old = Path(previous).resolve(strict=True)
    project = previous_project(old)
    folders = model_folders(old, project)
    for name in ("app/server.py", "runtime-win64/python.exe"):
        source(old, name)
    target = old.parent / f"Mango-{VERSION}"
    if os.path.lexists(target):
        raise FileExistsError(f"Папка уже существует — {target}. Ничего не заменено.")

    plain(Path(bundle))
    bundle = Path(bundle).resolve(strict=True)
    plain(bundle / "payload")
    raw = read_index(bundle, "manifest.json")
    if hashlib.sha256(raw).hexdigest() != MANIFEST_HASH:
        raise ValueError("Не совпала контрольная сумма описания обновления.")
    manifest = json.loads(raw.decode("utf-8"), object_pairs_hook=unique_object)
    if manifest["version"] != VERSION or manifest["previous"] != BASE:
        raise ValueError("Неподходящая версия обновления.")
    files = manifest["files"]
    if not isinstance(files, dict) or not REQUIRED.issubset(files):
        raise ValueError(f"В обновлении нет обязательных файлов Mango {VERSION}.")
    if files[INDEX] != ["new", hashlib.sha256(release_index(files)).hexdigest()]:
        raise ValueError("Неверная контрольная сумма индекса поставки.")
    reusable = reusable_files(read_index(old, BASE_INDEX), BASE_HASH)
    seen = set()
    plan = []
    for name, (kind, digest) in files.items():
        check_release(name)
        if (kind not in ("old", "new") or name.casefold() in seen
                or not isinstance(digest, str) or len(digest) != 64
                or any(c not in "0123456789abcdef" for c in digest)):
            raise ValueError(f"Неверная запись в обновлении — {name}")
        if name in ENGINE and digest != ENGINE[name]:
            raise ValueError(f"Неверная версия файла движка — {name}")
        if kind == "old" and (fresh(name) or reusable.get(name) != digest):
            raise ValueError("Обновление не копирует данные пользователя.")
        seen.add(name.casefold())
        src = source(old if kind == "old" else bundle / "payload", name)
        plan.append((name, src, digest))
    stage = Path(tempfile.mkdtemp(prefix=".mango-381-", dir=old.parent))
    try:
        for name, src, digest in plan:
            copy_checked(src, stage / name, digest)
        restore_main(old, stage)
        with (stage / LINK).open("x", encoding="utf-8") as marker:
            marker.write(str(project))
        if folders:
            with (stage / MODELS).open("x", encoding="utf-8") as marker:
                json.dump(folders, marker, ensure_ascii=False)
        if os.path.lexists(target):
            raise FileExistsError(f"Папка уже существует — {target}")
        stage.rename(target)
    except BaseException:
        shutil.rmtree(stage, ignore_errors=True)
        raise
    return target


if __name__ == "__main__":
    # Redirection on a non-Russian Windows locale can otherwise throw after a successful rename.
    if os.name == "nt":
        for stream in (sys.stdout, sys.stderr):
            if stream is not None:
                stream.reconfigure(encoding="utf-8", errors="backslashreplace")
    try:
        previous = sys.argv[1] if len(sys.argv) == 2 else os.environ.get("MANGO381_PREVIOUS")
        if not previous:
            raise ValueError("Укажите папку предыдущей версии Mango 38.0.")
        print(f"Проверяю файлы и собираю Mango {VERSION} рядом со старой версией…", flush=True)
        result = install(previous, Path(__file__).parent)
        print(f"Готово. Откройте {result / f'Start-Mango-{VERSION}-Offline.cmd'}")
        if (result / "ClamAV/database/main.cvd").is_file():
            print("Перенесены проверенные main 63 и подпись.")
        print("Сохраните старые папки. Путь к проекту указан в app/project373.txt.")
    except (OSError, ValueError, KeyError, TypeError) as exc:
        print(f"Установка остановлена. {exc}", file=sys.stderr)
        sys.exit(1)
