"""Mango Unity asset packaging. Never extracts archives into a project or imports user scripts."""

import gzip
import hashlib
import io
import math
import os
import re
import stat
import tarfile
import unicodedata
import zipfile
import zlib
from dataclasses import dataclass
from pathlib import Path
from typing import Literal

from PIL import Image
from pydantic import BaseModel, ConfigDict, Field, field_validator

from net import Problem

MIB = 1024 * 1024
MAX_UPLOAD = 40 * MIB
MAX_RAW = 88 * MIB
MAX_FILES = 80
IMAGES = {".png", ".jpg", ".jpeg"}
SUPPORTED = IMAGES | {".obj", ".mtl"}
SAMPLES = {"forma": "Mango-Forma-Unity.zip", "paints": "Steel-Warden-Unity-30.zip"}
RESERVED = re.compile(r"^(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\.|$)", re.I)
ROOT = "Assets/MangoImports"


class Options(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    source: Literal["demo", "forma", "paints", "files", "drive"] = "demo"
    folder: str = Field(
        default="Crystal", min_length=1, max_length=48, pattern=r"^[a-zA-Z0-9][a-zA-Z0-9_-]*$"
    )
    texture: Literal["color", "sprite", "normal", "data"] = "color"
    size: Literal[256, 512, 1024, 2048, 4096, 8192] = 2048
    wrap: Literal["repeat", "clamp"] = "repeat"
    mipmaps: bool = True
    scale: float = Field(default=1, ge=0.001, le=1000)
    ids: list[str] = Field(default_factory=list, max_length=MAX_FILES)

    @field_validator("folder")
    @classmethod
    def portable(cls, value):
        if RESERVED.match(value):
            raise ValueError("Выберите другое имя папки.")
        return value


def samples():
    folder = os.getenv("MANGO_UNITY_SAMPLES")
    if not folder:
        return {}
    return {k: Path(folder) / name for k, name in SAMPLES.items() if (Path(folder) / name).is_file()}


def demo():
    return [
        (
            "Crystal.obj",
            b"""mtllib Crystal.mtl
o Crystal
v 0 1 0
v 0.65 0 0
v 0 0 0.65
v -0.65 0 0
v 0 0 -0.65
v 0 -0.65 0
s off
usemtl Jade
f 1 3 2
f 1 4 3
f 1 5 4
f 1 2 5
usemtl Indigo
f 6 2 3
f 6 3 4
f 6 4 5
f 6 5 2
""",
        ),
        ("Crystal.mtl", b"newmtl Jade\nKd 0.16 0.76 0.66\n\nnewmtl Indigo\nKd 0.29 0.22 0.80\n"),
    ]


def portable_path(name):
    name = unicodedata.normalize("NFC", name)
    pieces = name.split("/")
    if (
        len(name) > 160
        or len(pieces) > 9
        or any(
            not re.fullmatch(r"[\w() -][\w(). +@-]{0,94}", p)
            or p != p.strip(" .")
            or p.endswith("~")
            or RESERVED.match(p)
            for p in pieces
        )
    ):
        raise Problem(
            "Проверьте путь в наборе. Используйте короткие имена без специальных символов, точек в начале и пробелов по краям."
        )
    if len(pieces) > 1 and pieces[0].lower() == "assets":
        pieces = pieces[1:]
    return "/".join(pieces)


def unpack(inputs):
    total = sum(len(data) for _, data in inputs)
    if not inputs or total > MAX_UPLOAD or len(inputs) > MAX_FILES:
        raise Problem("Выберите от 1 до 80 файлов общим размером до 40 МБ.")
    if not any(n.lower().endswith(".zip") for n, _ in inputs):
        return [(portable_path(key), raw) for key, raw in inputs], 0
    if len(inputs) != 1:
        raise Problem("Выберите один ZIP отдельно от других файлов.")
    try:
        with zipfile.ZipFile(io.BytesIO(inputs[0][1])) as archive:
            entries = archive.infolist()
            if len(entries) > 240 or sum(f.file_size for f in entries) > MAX_RAW:
                raise Problem("В ZIP допустимо до 240 записей и 88 МБ после распаковки.")
            result = []
            ignored = 0
            for item in entries:
                if item.is_dir():
                    continue
                if stat.S_ISLNK(item.external_attr >> 16) or item.flag_bits & 1:
                    raise Problem("Ссылки и зашифрованные файлы не поддерживаются.")
                name = portable_path(item.filename)
                if (
                    name.lower().endswith((".meta", ".md", ".txt", ".json"))
                    or Path(name).name == "SHA256SUMS"
                ):
                    ignored += 1
                    continue
                if Path(name).suffix.lower() not in SUPPORTED:
                    raise Problem(
                        "Лишний файл в ZIP. Нужны OBJ, MTL, PNG или JPG. Исходные .meta и документация пропускаются."
                    )
                if len(result) >= MAX_FILES:
                    raise Problem("В наборе больше 80 ресурсов.")
                result.append((name, archive.read(item)))
            return result, ignored
    except (
        zipfile.BadZipFile,
        zipfile.LargeZipFile,
        RuntimeError,
        EOFError,
        ValueError,
        OSError,
        NotImplementedError,
        zlib.error,
    ):
        raise Problem("Не удалось прочитать ZIP. Проверьте целостность и метод сжатия.") from None


def reference(parent, value, files, exts):
    # Forma exports plain relative references. Do not follow external paths.
    local = parent.rpartition("/")[0]
    target = unicodedata.normalize("NFC", value.removeprefix("./"))
    target = (local + "/" if local else "") + target
    if target not in files or Path(target).suffix.lower() not in exts:
        raise Problem(
            f"{parent} — не найден зависимый файл «{value[:100]}». Сохраните структуру папок и регистр букв."
        )
    return target


def lines(name, raw):
    try:
        for idx, b in enumerate(io.BytesIO(raw), 1):
            if len(b) > 65536 or b"\x00" in b:
                raise Problem(f"{name} — ошибка формата в строке {idx}.")
            b.decode("utf-8")
            b = b.split(b"#", 1)[0].strip()
            if idx == 1:
                b = b.removeprefix(b"\xef\xbb\xbf")
            if not b:
                continue
            key, _, rest = b.replace(b"\t", b" ").partition(b" ")
            yield idx, key.lower(), rest.strip()
    except UnicodeError:
        raise Problem(f"{name} — используйте текст UTF-8.") from None


def material(name, raw, files):
    names = set()
    for idx, key, v in lines(name, raw):
        if key == b"newmtl" and v:
            names.add(v)
        elif key.startswith(b"map_") or key in {b"normal", b"norm", b"bump", b"disp", b"decal", b"refl"}:
            reference(name, v.decode("utf-8"), files, IMAGES)
        elif key in {b"include", b"call", b"mtllib"}:
            raise Problem(f"{name} — неподдерживаемая ссылка в строке {idx}.")
    if not names:
        raise Problem(f"{name} — отсутствует newmtl.")
    return names


def inspect_mesh(name, raw, materials):
    counts = [0, 0, 0]
    triangles = 0
    known = set()
    used = set()
    limits = [0, 0, 0]
    try:
        for idx, key, v in lines(name, raw):
            if key in (b"v", b"vt", b"vn"):
                axis = {b"v": 0, b"vt": 1, b"vn": 2}[key]
                vals = v.split()
                if len(vals) < (1 if axis == 1 else 3) or not all(math.isfinite(float(n)) for n in vals):
                    raise ValueError
                counts[axis] += 1
            elif key == b"f":
                corners = v.split()
                if len(corners) < 3:
                    raise ValueError
                for corner in corners:
                    indices = corner.split(b"/")
                    if not indices[0] or len(indices) > 3:
                        raise ValueError
                    for j, s in enumerate(indices):
                        if not s:
                            continue
                        num = int(s)
                        if num == 0 or num < -counts[j]:
                            raise ValueError
                        limits[j] = max(limits[j], num)
                triangles += len(corners) - 2
            elif key == b"mtllib":
                target = reference(name, v.decode("utf-8"), materials, {".mtl"})
                known.update(materials[target])
            elif key == b"usemtl":
                used.add(v)
            elif key in {b"call", b"csh", b"maplib"}:
                raise Problem(f"{name} — неподдерживаемая директива OBJ в строке {idx}.")
    except (ValueError, OverflowError):
        raise Problem(f"{name} — неверные данные OBJ в строке {idx}.") from None
    if any(high > count for high, count in zip(limits, counts, strict=True)) or not triangles:
        raise Problem(f"{name} — нет граней или неверный индекс вершины, UV либо нормали.")
    if used - known:
        raise Problem(f"{name} — материал usemtl отсутствует в подключённом MTL.")
    return {"vertices": counts[0], "triangles": triangles, "materials": len(used)}


def inspect_image(name, raw):
    try:
        with Image.open(io.BytesIO(raw), formats=["PNG", "JPEG"]) as img:
            if (
                getattr(img, "is_animated", False)
                or img.format != ("PNG" if name.lower().endswith(".png") else "JPEG")
                or max(img.size) > 8192
                or img.width * img.height > 24_000_000
            ):
                raise Problem(f"{name} — проверьте формат, лимит 8192 по стороне и 24 Мп.")
            dims = img.size
            img.verify()
        with Image.open(io.BytesIO(raw), formats=["PNG", "JPEG"]) as img:
            img.load()
        return {"width": dims[0], "height": dims[1]}
    except (OSError, Image.DecompressionBombError, ValueError, SyntaxError):
        raise Problem(f"{name} — не удалось прочитать изображение.") from None


def guid(path):
    return hashlib.sha256(("mango-unity-v1/" + path.casefold()).encode()).hexdigest()[:32]


def meta(path, settings, folder=False):
    header = f"fileFormatVersion: 2\nguid: {guid(path)}\n"
    ext = Path(path).suffix.lower()
    if folder:
        body = "folderAsset: yes\nDefaultImporter:\n  externalObjects: {}\n"
    elif ext in IMAGES:
        sprite = settings.texture == "sprite"
        srgb = settings.texture in ("color", "sprite")
        wrap = int(settings.wrap == "clamp" or sprite)
        texture_type = {"color": 0, "data": 0, "normal": 1, "sprite": 8}[settings.texture]
        body = f"""TextureImporter:
  internalIDToNameTable: []
  externalObjects: {{}}
  serializedVersion: 12
  mipmaps:
    mipMapMode: 0
    enableMipMap: {int(settings.mipmaps and not sprite)}
    sRGBTexture: {int(srgb)}
    linearTexture: {int(not srgb)}
  bumpmap:
    convertToNormalMap: 0
    normalMapFilter: 0
  isReadable: 0
  maxTextureSize: {settings.size}
  textureSettings:
    serializedVersion: 2
    filterMode: 1
    aniso: 1
    mipBias: 0
    wrapU: {wrap}
    wrapV: {wrap}
    wrapW: {wrap}
  nPOTScale: 0
  spriteMode: {int(sprite)}
  spritePixelsToUnits: 100
  spritePivot: {{x: 0.5, y: 0.5}}
  alphaUsage: 1
  alphaIsTransparency: {int(sprite)}
  textureType: {texture_type}
  textureShape: 1
  platformSettings:
  - serializedVersion: 3
    buildTarget: DefaultTexturePlatform
    maxTextureSize: {settings.size}
    textureFormat: -1
    textureCompression: 1
    compressionQuality: 50
    overridden: 0
"""
    elif ext == ".obj":
        body = f"""ModelImporter:
  serializedVersion: 21300
  internalIDToNameTable: []
  externalObjects: {{}}
  materials:
    materialImportMode: 2
    materialName: 0
    materialSearch: 1
    materialLocation: 1
  meshes:
    globalScale: {settings.scale:.8g}
    meshCompression: 0
    addColliders: 0
    useFileUnits: 1
    indexFormat: 0
    weldVertices: 1
  importAnimation: 0
  animationType: 0
"""
    elif ext == ".cs":
        body = "MonoImporter:\n  externalObjects: {}\n  serializedVersion: 2\n  defaultReferences: []\n  executionOrder: 0\n  icon: {instanceID: 0}\n"
    else:
        body = "DefaultImporter:\n  externalObjects: {}\n"
    return (header + body + "  userData:\n  assetBundleName:\n  assetBundleVariant:\n").encode()


@dataclass
class Bundle:
    files: dict[str, bytes]
    settings: Options
    report: dict

    def members(self):
        folders = set()
        for path in self.files:
            parent = path.rpartition("/")[0]
            while parent and parent != "Assets":
                folders.add(parent)
                parent = parent.rpartition("/")[0]
        for path in sorted(folders):
            yield path, None, meta(path, self.settings, True)
        for path, data in sorted(self.files.items()):
            yield path, data, meta(path, self.settings)

    def bytes(self, fmt):
        buf = io.BytesIO()
        if fmt in ("zip", "project"):
            with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=4) as z:
                prefix = "ExportedProject/" if fmt == "project" else ""
                if prefix:
                    z.writestr(
                        zipfile.ZipInfo(prefix + "ProjectSettings/ProjectVersion.txt"),
                        b"m_EditorVersion: 2021.3.21f1\n",
                    )
                    z.writestr(
                        zipfile.ZipInfo(prefix + "Packages/manifest.json"),
                        b'{"dependencies":{"com.unity.modules.animation":"1.0.0","com.unity.modules.imageconversion":"1.0.0","com.unity.modules.physics":"1.0.0"}}\n',
                    )
                for path, data, info in self.members():
                    path = prefix + path
                    if data is not None:
                        z.writestr(
                            zipfile.ZipInfo(path),
                            data,
                            compress_type=zipfile.ZIP_DEFLATED,
                            compresslevel=4,
                        )
                    z.writestr(zipfile.ZipInfo(path + ".meta"), info, compress_type=zipfile.ZIP_DEFLATED)
        elif fmt == "unitypackage":
            with (
                gzip.GzipFile(fileobj=buf, mode="wb", mtime=0, compresslevel=4) as gz,
                tarfile.open(fileobj=gz, mode="w|", format=tarfile.USTAR_FORMAT) as tar,
            ):
                for path, data, info in self.members():
                    key = guid(path) + "/"
                    folder = tarfile.TarInfo(key)
                    folder.type = tarfile.DIRTYPE
                    folder.mode = 0o755
                    tar.addfile(folder)
                    for name, raw in [
                        ("pathname", path.encode()),
                        ("asset.meta", info),
                        ("asset", data),
                    ]:
                        if raw is not None:
                            item = tarfile.TarInfo(key + name)
                            item.size = len(raw)
                            tar.addfile(item, io.BytesIO(raw))
        else:
            raise Problem("Неизвестный формат.")
        return buf.getvalue()


def prepare(options, inputs):
    if options.source == "demo":
        inputs = demo()
    elif options.source in SAMPLES:
        sample = samples().get(options.source)
        if not sample or sample.stat().st_size > MAX_UPLOAD:
            raise Problem("Этот набор отсутствует. Выберите ZIP с устройства.")
        inputs = [(sample.name, sample.read_bytes())]
    entries, ignored = unpack(inputs)
    names = {}
    files = {}
    folders = {}
    root = f"{ROOT}/{options.folder}"
    for name, raw in entries:
        if not raw or Path(name).suffix.lower() not in SUPPORTED:
            raise Problem("Поддерживаются непустые файлы OBJ, MTL, PNG и JPG.")
        if name.casefold() in names or name.casefold() in folders:
            raise Problem(f"Повторяется путь «{name}». Переименуйте один из файлов.")
        parent = name.rpartition("/")[0]
        while parent:
            folded = parent.casefold()
            if folded in names or (folded in folders and folders[folded] != parent):
                raise Problem(f"Конфликт путей в папке «{parent}».")
            folders[folded] = parent
            parent = parent.rpartition("/")[0]
        names[name.casefold()] = name
        files[name] = raw
    if not files or all(name.lower().endswith(".mtl") for name in files):
        raise Problem("Набор должен содержать хотя бы одну модель или изображение.")
    materials = {n: material(n, d, files) for n, d in files.items() if n.lower().endswith(".mtl")}
    manifest = []
    warnings = []
    for name, raw in sorted(files.items()):
        ext = Path(name).suffix.lower()
        if ext in IMAGES:
            details = inspect_image(name, raw)
            if max(details["width"], details["height"]) > options.size:
                warnings.append(f"{name} · Unity уменьшит текстуру при импорте.")
        elif ext == ".obj":
            details = inspect_mesh(name, raw, materials)
        else:
            details = {"materials": len(materials[name])}
        path = root + "/" + name
        manifest.append(
            dict(
                name=name,
                path=path,
                guid=guid(path),
                size=len(raw),
                sha256=hashlib.sha256(raw).hexdigest(),
                **details,
            )
        )
    report = dict(
        root=root,
        assets=manifest,
        ignored=ignored,
        warnings=warnings,
        settings=options.model_dump(exclude={"ids"}),
    )
    return Bundle({root + "/" + n: d for n, d in files.items()}, options, report)


def editor_bundle():
    root = Path(__file__).resolve().parent
    # Only authored, versioned sources enter the separate editor package.
    return Bundle(
        {
            "Assets/MangoUnity/Editor/MangoUnity.cs": (root / "unity/Editor/MangoUnity.cs").read_bytes(),
            "Assets/MangoUnity/LICENSE.txt": (root / "LICENSE").read_bytes(),
        },
        Options(),
        {},
    )
