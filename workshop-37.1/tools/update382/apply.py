"""Offline Windows portable update. The existing installation is read-only."""
import hashlib
import json
import ntpath
import os
import re
import subprocess
from pathlib import Path, PureWindowsPath
import shutil
import stat
import sys
import tempfile

VERSION = "38.2"
BASE = "38.1.1 r3"
INDEX = "MANGO382-SHA256.txt"
BASE_INDEX = "MANGO3811-SHA256.txt"
BASE_HASH = "3dec2bfd65a82fabfbb6e7776ec52c502258f7bb2345fd99312dc70858538cf7"
ENGINE_HASH = "bad6cce9347e6c98e914b2e3a0e16765bc9ba25a9811b61a54eacfff5e873b4e"
# The release builder stamps this installer, separately from manifest.json and payload/.
# Check the downloaded ZIP against the published checksum before running the installer.
MANIFEST_HASH = "@MANGO382-MANIFEST@"
VIDEO = {"app/video382.py", "app/video382.css", "app/video382.js", "app/video-core382.js",
         "app/video-render382.js", "app/video-zip382.js", "app/video-speech382.js",
         "app/video-vosk382.js", "app/video-ru382.tar.gz"}
REQUIRED = VIDEO | {INDEX, "app/integrity382.py", "licenses/Video-Speech-382.txt",
            "app/hub37.html", "app/hub37.js", "app/hub37.py",
            "app/documents381.js", "app/security380.js", "app/security380.css", "app/security380.py",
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
PRIVATE_NAMES = {"video382", ".local", ".git", "__pycache__", "clamscan.exe", "freshclam.exe",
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
    return name in SEEDS or name in ENGINE or name in VIDEO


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

# main is part of the full ZIP, sourced from the pinned official r3 package.
MAIN = {
    "ClamAV/database/main.cvd": "0b2182d229f46981ec8f535382222f7c9dfdd656b250ad47988b910a8d302365",
    "ClamAV/database/main-63.cvd.sign": "c030a2235e0ac8b53f95bc6f79563c2b3ddfdcf4fd1d722634578a79530898e2",
}
ENGINE.update(MAIN)
REQUIRED.update(MAIN)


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


MINIMUM = {"daily": 28227, "bytecode": 339, "main": 63}
MAX_CVD = {"daily": 64, "bytecode": 12, "main": 128}


def scanner_accepts(stage, scratch):
    """A newer CVD header is not proof. Check the exact staged pair using the pinned engine."""
    if os.name != "nt":
        return False
    bin_dir = stage / "ClamAV/bin"
    sample = scratch / "sample.txt"
    sample.write_bytes(b"Mango offline database verification\n")
    system = os.environ.get("SystemRoot", r"C:\Windows")
    env = {"SystemRoot": system, "WINDIR": system, "PATH": str(Path(system) / "System32"),
           "TMP": str(scratch), "TEMP": str(scratch)}
    result = subprocess.run([str(bin_dir / "clamscan.exe"), "--stdout", "--no-summary",
                             "--fips-limits", "--bytecode-unsigned=no",
                             "--cvdcertsdir=" + str(stage / "ClamAV/certs"),
                             "--database=" + str(scratch / "db"), str(sample)],
                            shell=False, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE,
                            stderr=subprocess.STDOUT, cwd=bin_dir, env=env, timeout=180,
                            creationflags=subprocess.CREATE_NO_WINDOW)
    # The OK line can include a path such as C:\Error logs\...\sample.txt.
    # Only ignore that exact result when checking the rest of the diagnostics.
    lines = result.stdout.splitlines()
    ok = re.compile(rb"(?:(?:[A-Za-z]:)?[\\/](?:[^:]*[\\/])?)?sample\.txt: OK")
    return (result.returncode == 0 and any(ok.fullmatch(line) for line in lines)
            and not any(b"error" in line.lower() for line in lines if not ok.fullmatch(line)))


def check_prior(old, stage, scratch, key):
    """Return a verified pair only. Never run anything from the previous ClamAV folder."""
    path = source(old, f"ClamAV/database/{key}.cvd")
    if path.stat().st_size > MAX_CVD[key] * 1024**2:
        raise ValueError("Слишком большая база")
    with path.open("rb") as handle:
        fields = handle.read(512).strip().split(b":")
    if (len(fields) != 9 or fields[0] != b"ClamAV-VDB"
            or not re.fullmatch(rb"[1-9][0-9]{0,8}", fields[2])):
        raise ValueError("Неверный заголовок")
    revision = int(fields[2])
    if revision <= MINIMUM[key]:
        return None
    candidate = scratch / "db"
    candidate.mkdir()
    signature = source(old, f"ClamAV/database/{key}-{revision}.cvd.sign")
    if not 0 < signature.stat().st_size <= 65536:
        raise ValueError("Некорректный размер подписи")
    for src in (path, signature):
        shutil.copyfile(src, candidate / src.name)
    print(f"Проверяю подпись более свежей базы {key} {revision}…", flush=True)
    if not scanner_accepts(stage, scratch):
        raise ValueError("Не удалось подтвердить подпись")
    return revision


def restore_databases(old, stage):
    db = stage / "ClamAV/database"
    for key in MINIMUM:
        with tempfile.TemporaryDirectory(dir=stage) as tmp:
            scratch = Path(tmp)
            try:
                revision = check_prior(old, stage, scratch, key)
            except FileNotFoundError:
                if not os.path.lexists(old / "ClamAV/database" / (key + ".cvd")):
                    continue
                revision = False
            except (ValueError, OSError, subprocess.SubprocessError):
                revision = False
            if revision is None:
                continue
            if not revision:
                print(f"Не удалось проверить прежнюю базу {key}. Она осталась в старой папке.")
                continue
            # Publication errors must abort the whole staged installation, not leave a mixed pair.
            (db / f"{key}-{MINIMUM[key]}.cvd.sign").unlink(missing_ok=True)
            for name in (f"{key}.cvd", f"{key}-{revision}.cvd.sign"):
                (scratch / "db" / name).replace(db / name)
            print(f"Перенесена проверенная база {key} {revision} и её подпись.")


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


def upgrade_source(old):
    # Do not infer release or location from a folder name.
    if os.path.lexists(old / INDEX):
        raise ValueError(f"В этой папке уже есть Mango {VERSION}.")
    if os.path.lexists(old / "MANGO381-SHA256.txt"):
        raise ValueError(f"Нужна отдельная папка Mango {BASE} без файлов других версий.")
    return reusable_files(read_index(old, BASE_INDEX), BASE_HASH)


def install(previous, bundle):
    plain(Path(previous))
    old = Path(previous).resolve(strict=True)
    reusable = upgrade_source(old)
    project = previous_project(old)
    folders = model_folders(old, project)
    for name in ("app/server.py", "runtime-win64/python.exe"):
        source(old, name)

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
    target = old.parent / f"Mango-{VERSION}"
    if os.path.lexists(target):
        raise FileExistsError(f"Папка уже существует — {target}. Ничего не заменено.")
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
    stage = Path(tempfile.mkdtemp(prefix=".mango-382-", dir=old.parent))
    try:
        for name, src, digest in plan:
            copy_checked(src, stage / name, digest)
        restore_databases(old, stage)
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
        previous = sys.argv[1] if len(sys.argv) == 2 else os.environ.get("MANGO382_PREVIOUS")
        if not previous:
            raise ValueError("Укажите папку Mango 38.1.1 r3.")
        print(f"Проверяю файлы и собираю Mango {VERSION} рядом со старой версией…", flush=True)
        result = install(previous, Path(__file__).parent)
        print(f"Готово. Откройте {result / f'Start-Mango-{VERSION}-Offline.cmd'}")
        print("Сохраните старые папки. Путь к проекту указан в app/project373.txt.")
    except (OSError, ValueError, KeyError, TypeError) as exc:
        print(f"Установка остановлена. {exc}", file=sys.stderr)
        sys.exit(1)
