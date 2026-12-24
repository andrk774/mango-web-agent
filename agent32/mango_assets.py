"""Build a read-only inventory of your Unity project, export package or asset container."""

import argparse
import json
import re
import tarfile
from collections import Counter
from pathlib import Path

LIMIT = 5000
KINDS = {
    ".unity": "Scene",
    ".prefab": "Prefab",
    ".anim": "AnimationClip",
    ".controller": "AnimatorController",
    ".mat": "Material",
    ".png": "Texture2D",
    ".jpg": "Texture2D",
    ".jpeg": "Texture2D",
    ".tga": "Texture2D",
    ".obj": "Model",
    ".glb": "Model",
    ".fbx": "Model",
    ".asset": "Asset",
    ".shader": "Shader",
    ".wav": "AudioClip",
    ".mp3": "AudioClip",
    ".cs": "Script",
    ".mtl": "Material",
}


def project(root):
    assets = root / "Assets" if (root / "Assets").is_dir() else root
    if assets.is_symlink():
        raise ValueError("Укажите сам каталог Assets.")
    for path in sorted(assets.rglob("*")):
        if path.suffix.lower() not in KINDS or path.is_symlink() or not path.is_file():
            continue
        meta = path.with_name(path.name + ".meta")
        guid = ""
        if not meta.is_symlink() and meta.is_file():
            with meta.open("rb") as fp:
                match = re.search(rb"(?m)^guid:\s*([a-f0-9]{32})\s*$", fp.read(2048))
                if match:
                    guid = match[1].decode()
        yield dict(
            name=path.relative_to(assets).as_posix(),
            kind=KINDS[path.suffix.lower()],
            size=path.stat().st_size,
            guid=guid,
        )


def package(path):
    names = {}
    sizes = {}
    with tarfile.open(path, mode="r|gz") as tar:
        for i, entry in enumerate(tar):
            if i > 25000 or entry.offset_data + entry.size > 512 * 1024**2:
                raise ValueError("Слишком большой пакет.")
            m = re.fullmatch(r"(?:\./)?([0-9a-f]{32})/(asset|pathname)", entry.name)
            if not entry.isfile() or not m:
                continue
            if m[2] == "asset":
                sizes[m[1]] = entry.size
            elif 0 < entry.size <= 2048:
                names[m[1]] = tar.extractfile(entry).read().decode("utf-8", errors="replace").strip()
    for guid, name in names.items():
        if guid in sizes:
            yield dict(
                name=name,
                kind=KINDS.get(Path(name).suffix.lower(), "Other"),
                size=sizes[guid],
                guid=guid,
            )


def container(path):
    # Local opt-in. Read object table metadata only. No conversion or export of game content.
    try:
        import UnityPy
    except ImportError as e:
        raise ValueError("Для собственных .assets и .bundle установите UnityPy 1.25.2.") from e
    env = UnityPy.load(path.read_bytes())
    for obj in env.objects:
        yield dict(
            kind=obj.type.name, name=f"{obj.type.name} #{obj.path_id}", size=obj.byte_size, guid=""
        )


def inventory(path):
    if path.is_dir():
        reader = project
    elif path.stat().st_size > 128 * 1024**2:
        raise ValueError("Выберите файл до 128 МиБ.")
    elif path.suffix.lower() == ".unitypackage":
        reader = package
    elif path.suffix.lower() in (".assets", ".bundle"):
        reader = container
    else:
        raise ValueError("Выберите проект Unity, каталог Assets или поддерживаемый пакет.")
    rows = []
    for item in reader(path):
        if len(rows) >= LIMIT:
            raise ValueError("Выберите подпапку до 5000 ресурсов.")
        rows.append(item)
    if not rows:
        raise ValueError("Нет доступных ресурсов.")
    guids = Counter(row["guid"] for row in rows if row["guid"])
    return dict(
        schema="mango-assets/1",
        mode=reader.__name__,
        items=rows,
        counts=dict(Counter(row["kind"] for row in rows)),
        bytes=sum(x["size"] for x in rows),
        duplicates=[g for g, n in guids.items() if n > 1],
        missingMeta=sum(not x["guid"] for x in rows) if reader == project else None,
    )


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("input", type=Path)
    cli.add_argument("-o", "--output", type=Path)
    args = cli.parse_args()
    try:
        data = json.dumps(inventory(args.input), indent=2, ensure_ascii=False)
        if args.output:
            with args.output.open("x", encoding="utf-8") as fp:
                print(data, file=fp)
        else:
            print(data)
    except (OSError, ValueError, tarfile.TarError) as e:
        cli.error(str(e))
