"""Build a deterministic offline patch for a clean Windows portable folder."""
import argparse
import hashlib
import json
from pathlib import Path
import sys
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

HERE = Path(__file__).resolve().parent
if __name__ == "__main__":
    # Embeddable CPython and -I omit the script directory from sys.path.
    sys.path.insert(0, str(HERE))
    from apply import MARKERS, REQUIRED, VERSION, check_path, plain
else:
    from .apply import MARKERS, REQUIRED, VERSION, check_path, plain

INDEX = HERE / "shared.sha256"
PREFIX = f"Mango-{VERSION}-Update/"
SEEDS = {"demo/index.html", "demo/list.csv", "GPU-Models/README.txt"}


def sha(data):
    return hashlib.sha256(data).hexdigest()


def baseline(sources, output=INDEX):
    """Compute the intersection of trusted full installations (folders or ZIPs)."""
    shared = None
    for src in sources:
        if src.is_dir():
            current = {p.relative_to(src).as_posix(): sha(p.read_bytes())
                       for p in src.rglob("*") if p.is_file() and not p.is_symlink()}
        else:
            with ZipFile(src) as archive:
                current = {i.filename.partition("/")[2]: sha(archive.read(i))
                           for i in archive.infolist() if not i.is_dir()}
        if shared is None:
            shared = current
        else:
            shared = {k: v for k, v in shared.items() if current.get(k) == v}
    shared = {k: v for k, v in shared.items()
              if k.split("/")[0].casefold() not in ("demo", "gpu-models") and k.casefold() not in MARKERS}
    if "runtime-win64/python.exe" not in shared:
        raise ValueError("Нет общей версии runtime-win64/python.exe")
    output.write_text("".join(f"{shared[k]}  {k}\n" for k in sorted(shared)), encoding="utf-8")
    print(f"Общих файлов: {len(shared)}")


def put(z, name, data):
    info = ZipInfo(PREFIX + name)
    info.create_system = 0
    z.writestr(info, data, compress_type=ZIP_DEFLATED, compresslevel=9)


def build(root, output, index=INDEX):
    root = Path(root).resolve(strict=True)
    output = Path(output).resolve()
    if output == root or root in output.parents:
        raise ValueError("Архив должен быть вне каталога сборки.")
    shared = {name: digest for digest, name in
              (row.split("  ", 1) for row in index.read_text(encoding="utf-8").splitlines())}
    files = {}
    payload = []
    for path in sorted(root.rglob("*")):
        plain(path)
        if path.is_dir() or "__pycache__" in path.parts or path.suffix == ".pyc":
            continue
        name = path.relative_to(root).as_posix()
        check_path(name)
        if any(name.casefold() == m or name.casefold().startswith(m + "/") for m in MARKERS) or (name.split("/")[0].casefold() in ("demo", "gpu-models") and name not in SEEDS):
            raise ValueError(f"Ожидалась чистая portable-сборка без данных пользователя — {name}")
        data = path.read_bytes()
        digest = sha(data)
        reuse = shared.get(name) == digest
        files[name] = ["old" if reuse else "new", digest]
        if not reuse:
            payload.append((name, data))
    if not REQUIRED.issubset(files):
        raise ValueError("Не хватает файлов в новой portable-сборке.")
    output.parent.mkdir(exist_ok=True, parents=True)
    manifest = json.dumps({"version": VERSION, "files": files}, ensure_ascii=False, separators=(",", ":"))
    with ZipFile(output, "x") as z:
        for name in ("apply.py", "README-RU.md", f"Update-Mango-{VERSION}.cmd"):
            data = (HERE / name).read_bytes()
            if name.endswith(".cmd"):
                data = data.replace(b"\r\n", b"\n").replace(b"\n", b"\r\n")
            put(z, name, data)
        put(z, "manifest.json", manifest.encode("utf-8"))
        for name, data in payload:
            put(z, "payload/" + name, data)
    print(f"{output} — {len(payload)} новых из {len(files)} файлов, {output.stat().st_size} байт")


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("portable", type=Path)
    cli.add_argument("output", type=Path)
    cli.add_argument("--register", type=Path, nargs="+", help="Пересчитать shared.sha256 по полным поставкам 37.2 Automation R2, 37.3, 37.4 и 37.5")
    args = cli.parse_args()
    if args.register:
        baseline(args.register)
    build(args.portable, args.output)
