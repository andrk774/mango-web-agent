"""Mango 9.3. Fixed geometry presets and non-destructive video editing."""

import asyncio, base64, io, json, os, math, re, shutil, struct, subprocess, tempfile, zipfile
from pathlib import Path
from typing import Literal
from fastapi import APIRouter, File, Form, UploadFile, Response
from pydantic import Field
import plugins6, video_local as media
from net import Problem

ROOT = Path(__file__).resolve().parent
router = APIRouter(prefix="/agent/api")
sculta = asyncio.Lock()


class Shape(plugins6.Strict):
    shape: Literal["ring", "plate", "gear", "vase", "arch", "crystal"]
    size: float = Field(ge=0.1, le=6)
    depth: float = Field(ge=0.05, le=4)
    sides: int = Field(ge=8, le=48)
    color: str = Field(pattern=r"^#[A-Fa-f0-9]{6}$")
    metal: float = Field(ge=0, le=1)
    rough: float = Field(ge=0.05, le=1)


def program(d):
    w, h, n = d.size, d.depth, d.sides
    body = {
        "plate": f"box({w},{w * 0.65},{h}) | cut(cyl({w * 0.085},{h * 1.8},segs={n}), at=[(-{w * 0.32},0,0),({w * 0.32},0,0)])",
        "ring": f"pipe({w / 2},{w * 0.32},{h},segs={n})",
        "gear": f"gear({n},module={w / (n + 2)},h={h},bore={w * 0.13})",
        "vase": f"revolve([({w * 0.32},0),({w * 0.5},{h * 0.29}),({w * 0.49},{h * 0.45}),({w * 0.23},{h * 0.88}),({w * 0.28},{h}),({w * 0.21},{h}),({w * 0.17},{h * 0.87}),({w * 0.41},{h * 0.43}),({w * 0.43},{h * 0.31}),({w * 0.28},{h * 0.07})],segs={n})",
        "arch": f"box({w},{w * 0.28},{h}) | cut(box({w * 0.55},{w * 0.5},{h * 1.2},at=(0,0,-{h * 0.32})))",
        "crystal": f"revolve([({w * 0.18},0),({w * 0.5},{h * 0.20}),({w * 0.41},{h * 0.68}),({w * 0.012},{h})],segs={n})",
    }[d.shape]
    rgb = ",".join(f"{int(d.color[i : i + 2], 16) / 255:.5f}" for i in [1, 3, 5])
    return f'part = {body} | mat("Mango",color=({rgb}),metallic={d.metal},roughness={d.rough})\n'


def convert(raw, d):
    # Only our single, untransformed, triangle mesh produced by Sculta.
    offset = 20 + struct.unpack_from("<I", raw, 12)[0]
    gltf = json.loads(raw[20:offset])
    prim = gltf["meshes"][0]["primitives"][0]

    def unpack(key):
        a = gltf["accessors"][key]
        v = gltf["bufferViews"][a["bufferView"]]
        length = a["count"] * {"SCALAR": 1, "VEC3": 3}[a["type"]]
        fmt = {5126: "f", 5123: "H", 5125: "I"}[a["componentType"]]
        return struct.unpack_from(
            "<" + str(length) + fmt, raw, offset + 8 + v.get("byteOffset", 0) + a.get("byteOffset", 0)
        )

    points = unpack(prim["attributes"]["POSITION"])
    tri = unpack(prim["indices"])
    part = dict(positions=points, triangles=tri, normals=unpack(prim["attributes"]["NORMAL"]), mat=0)
    size = [round(max(points[i::3]) - min(points[i::3]), 4) for i in range(3)]
    return dict(
        format="forma/2",
        parts=[part],
        primary=0,
        materials=[dict(name="Surface", color=d.color[1:], metal=d.metal, rough=d.rough)],
    ), size


def build(d):
    cli = next(
        (
            p / "node_modules/sculta-3d/bin/sculta.mjs"
            for p in (ROOT / "lab93", ROOT.parent / "mango-sculta-93")
            if (p / "node_modules/sculta-3d/bin/sculta.mjs").is_file()
        ),
        None,
    )
    if not cli or not shutil.which("node"):
        raise Problem("Установите Node.js и зависимости lab93.")
    code = program(d)
    with tempfile.TemporaryDirectory() as folder:
        try:
            r = subprocess.run(
                [
                    shutil.which("node"),
                    "--max-old-space-size=160",
                    cli,
                    "eval",
                    "--strict",
                    "--out",
                    "shape.glb",
                    "--render",
                    "view.png",
                    "--size",
                    "610",
                    "--view",
                    "iso",
                    "-",
                ],
                input=code.encode(),
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                cwd=folder,
                timeout=18,
                env={"HOME": folder, "PATH": os.defpath},
            )
            if r.returncode:
                raise Problem("Sculta не смог построить эту форму. Измените размеры или число граней.")
            raw = (Path(folder) / "shape.glb").read_bytes()
            forma, size = convert(raw, d)
            return dict(
                forma=forma,
                triangles=len(forma["parts"][0]["triangles"]) // 3,
                size=size,
                script=code,
                glb=base64.b64encode(raw).decode(),
                image=base64.b64encode((Path(folder) / "view.png").read_bytes()).decode(),
            )
        except (OSError, KeyError, IndexError, ValueError, struct.error, subprocess.TimeoutExpired):
            raise Problem("Sculta не завершил экспорт модели.") from None


@router.post("/plugins/sculpt/build")
async def sculpt(d: Shape):
    plugins6.active("sculpt")
    if sculta.locked():
        raise Problem("Sculta занят. Дождитесь окончания сборки.")
    async with sculta:
        return await asyncio.to_thread(build, d)


def plan(value, duration):
    if not isinstance(value, list) or len(value) > 24:
        raise Problem("Допускается до 24 вырезов.")
    kept = []
    pos = 0
    for pair in value:
        if (
            not isinstance(pair, list)
            or len(pair) != 2
            or not all(type(t) in (int, float) and math.isfinite(t) for t in pair)
        ):
            raise Problem("Проверьте интервалы.")
        a, b = pair
        if not pos <= a < b <= duration or b - a < 0.05:
            raise Problem("Упорядочьте непересекающиеся интервалы длиной от 0,05 с.")
        if a > pos:
            kept.append([pos, a])
        pos = b
    if pos < duration:
        kept.append([pos, duration])
    if sum(b - a for a, b in kept) < 0.3:
        raise Problem("Оставьте в ролике не менее 0,3 с.")
    return kept


def detect(path, flags, meta, level, minimum, pad):
    if not meta["audio"]:
        return dict(**meta, cuts=[], truncated=False)
    cmd = media.ff(path, flags, 0) + [
        "-loglevel",
        "info",
        "-vn",
        "-af",
        f"silencedetect=noise={level}dB:d={minimum}",
        "-f",
        "null",
        "-",
    ]
    try:
        lines = subprocess.run(
            cmd, stdin=subprocess.DEVNULL, capture_output=True, timeout=45, check=True
        ).stderr.decode(errors="ignore")
    except (subprocess.SubprocessError, OSError):
        raise Problem("Не удалось оценить паузы.") from None
    d = meta["duration"]
    cuts = []
    start = None
    for event, t in re.findall(r"\[silencedetect [^\]]*\] silence_(start|end): ([-\deE+.]+)", lines):
        if event == "start":
            start = max(float(t), 0)
            continue
        if start is None:
            continue
        a, b = round(start + pad, 3), round(min(d, float(t)) - pad, 3)
        if b - a >= 0.1:
            cuts.append([a, b])
        start = None
    if sum(b - a for a, b in cuts) > d - 0.3:
        return dict(**meta, cuts=[], truncated=False, silent=True)
    return dict(**meta, cuts=cuts[:24], truncated=len(cuts) > 24)


def composition(path, meta, kept):
    # The project is self-contained and preserves the original media and editable offsets.
    offset = 0
    clips = []
    with path.open("rb") as f:
        magic = f.read(12)
    file = "source." + (
        "webm" if magic.startswith(b"\x1aE\xdf\xa3") else "mov" if magic[8:12] == b"qt  " else "mp4"
    )
    for i, (a, b) in enumerate(kept):
        clips.append(
            f'<video class="clip" playsinline id="clip-{i}" data-track-index="1" data-start="{offset:.3f}" data-media-start="{a:.3f}" data-duration="{b - a:.3f}" data-has-audio="{str(meta["audio"]).lower()}" src="{file}"></video>'
        )
        offset += b - a
    html = (
        f'''<!doctype html><html lang="ru"><meta charset="utf-8"><title>Mango · HyperFrames</title>
<style>body{{margin:0;background:black}} main{{position:relative;width:{meta["width"]}px;height:{meta["height"]}px}} video{{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}}</style>
<main data-composition-id="mango" data-start="0" data-width="{meta["width"]}" data-height="{meta["height"]}" data-duration="{offset:.3f}">
'''
        + "\n".join(clips)
        + "</main></html>"
    )
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w") as z:
        z.write(path, "Mango/" + file)
        z.writestr("Mango/index.html", html)
        z.writestr("Mango/edits.json", json.dumps(dict(meta=meta, keep=kept), indent=2))
        z.writestr(
            "Mango/README.txt",
            "Распакуйте папку Mango. В ней находятся исходный ролик и разметка HyperFrames. В этой папке с установленным HyperFrames CLI выполните hyperframes preview или hyperframes render. Время в edits.json указано в секундах.",
        )
    return out.getvalue()


def edit(path, action, cuts, level, minimum, pad):
    flags, meta = media.probe(path)
    duration = meta["duration"]
    if not 0.3 <= duration <= 120:
        raise Problem("Для монтажа нужен фрагмент от 0,3 до 120 секунд.")
    if action == "analyze":
        return detect(path, flags, meta, level, minimum, pad)
    kept = plan(cuts, duration)
    if action == "project":
        return composition(path, meta, kept)
    # Preserve the time between frames. The same cut boundaries drive video and audio.
    select = "+".join(f"gte(t,{a:.6f})*lt(t,{b:.6f})" for a, b in cuts) or "0"
    shift = "+".join(f"{b - a:.6f}*gte(PTS*TB,{b:.6f})" for a, b in cuts) or "0"
    args = media.ff(path, flags, 0) + [
        "-map_metadata",
        "-1",
        "-map",
        "0:v:0",
        "-vf",
        f"select='not({select})',setpts='PTS-({shift})/TB',scale=min(1280\\,iw):min(1280\\,ih):force_original_aspect_ratio=decrease:force_divisible_by=2,fps=25",
        "-c:v",
        "libx264",
        "-threads",
        "2",
        "-preset",
        "veryfast",
        "-pix_fmt",
        "yuv420p",
        "-crf",
        "23",
        "-maxrate",
        "2200k",
        "-bufsize",
        "4M",
    ]
    if meta["audio"]:
        args += [
            "-map",
            "0:a:0",
            "-af",
            f"aresample=48000,asetnsamples=n=480:p=0,aselect='not({select})',asetpts='PTS-({shift})/TB',aresample=async=1:first_pts=0",
            "-c:a",
            "aac",
            "-ac",
            "2",
            "-b:a",
            "128k",
        ]
    output = path.parent / "Mango.mp4"
    media.invoke(
        args
        + [
            "-movflags",
            "+faststart",
            "-t",
            str(sum(b - a for a, b in kept)),
            "-fs",
            str(48 * 1024**2),
            str(output),
        ],
        165,
    )
    _, result = media.probe(output)
    if abs(result["duration"] - sum(b - a for a, b in kept)) > 0.16 or result["audio"] != meta["audio"]:
        raise Problem("Не удалось сохранить дорожки или длительность. Выберите другой интервал.")
    return output.read_bytes()


@router.post("/video/cut")
async def cut(
    file: UploadFile = File(...),
    action: Literal["analyze", "mp4", "project"] = Form("analyze"),
    intervals: str = Form("[]", max_length=2800),
    level: int = Form(-38, ge=-70, le=-12),
    minimum: float = Form(0.65, ge=0.2, le=5),
    pad: float = Form(0.12, ge=0, le=0.5),
):
    plugins6.active("autocut")
    if media.gate.locked():
        raise Problem("Идёт обработка другого ролика.")
    if not file.size or file.size > media.MAX:
        raise Problem("Нужен ролик до 64 МБ.")
    if shutil.disk_usage(ROOT).free < 210 * 1024**2:
        raise Problem("Недостаточно свободного места для монтажа.")
    try:
        cuts = json.loads(intervals)
    except (ValueError, RecursionError):
        raise Problem("Проверьте интервалы.") from None
    async with media.gate:
        with tempfile.TemporaryDirectory(prefix="mango-cut-") as tmp:
            path = Path(tmp) / "source"
            with path.open("wb") as dst:
                while chunk := await file.read(1024 * 1024):
                    dst.write(chunk)
            await file.close()
            result = await asyncio.to_thread(edit, path, action, cuts, level, minimum, pad)
    if action == "analyze":
        return result
    ext = "zip" if action == "project" else "mp4"
    return Response(
        result,
        media_type="application/zip" if ext == "zip" else "video/mp4",
        headers={"Content-Disposition": f'attachment; filename="Mango.{ext}"'},
    )
