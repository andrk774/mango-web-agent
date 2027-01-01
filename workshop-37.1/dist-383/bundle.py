"""Make a local-only NAS/USB folder archive with verified 38.3 packages."""
import argparse
import hashlib
import json
from pathlib import Path
import re
from zipfile import ZipFile, ZIP_STORED

from rebuild import FILES, HERE, verify


def check(root):
    for row in (HERE / "SHA256SUMS.txt").read_text().splitlines():
        digest, name = row.split("  ", 1)
        if name not in {"mango-updates.json", "Mango-38.3-Device-Tests.zip",
                        *(record[3] for record in FILES.values())}:
            raise ValueError(f"Неизвестный файл {name}")
        verify((root if name.endswith(("Full.zip", ".apk")) else HERE) / name, digest)
    catalog = json.loads((HERE / "mango-updates.json").read_bytes())
    expected = []
    html = (HERE / "index.template.html").read_text(encoding="utf-8")
    for key, (*_, name, sha) in FILES.items():
        size = (root / name).stat().st_size
        expected.append({"name": name, "size": size, "sha256": sha})
        html = html.replace("{{" + key + "_size}}", f"{size / 2**20:.1f}".replace(".", ","))
        html = html.replace("{{" + key + "_hash}}", sha)
    if catalog != {"format": "MangoUpdates/1", "files": expected} or "{{" in html:
        raise ValueError("Каталог или шаблон не соответствует файлам 38.3")
    return html, expected


def bundle(root, target):
    html, expected = check(root)
    directory = "Mango-38.3/"
    target.parent.mkdir(parents=True, exist_ok=True)
    with ZipFile(target, "x", compression=ZIP_STORED) as out:
        out.writestr(directory + "index.html", html.encode())
        for item in expected:
            out.write(root / item["name"], directory + item["name"])
        for name in ("mango-updates.json", "SHA256SUMS.txt", "Mango-38.3-Device-Tests.zip"):
            out.write(HERE / name, directory + name)
        for doc in ("UPDATE", "MESH", "SRT", "REVIEW"):
            name = doc + "-383-RU"
            source = HERE.parent / "docs" / (name + ".md")
            text = source.read_text(encoding="utf-8").replace("**", "").replace(chr(96), "")
            text = re.sub(r"(?m)^#+ ", "", text)
            text = re.sub(r"\[([^\]]+)\]\((?!https?://)[^)]+\)", r"\1", text)
            out.writestr(directory + name + ".txt", text.encode("utf-8-sig"))

    with ZipFile(target) as saved:
        damaged = saved.testzip()
        if damaged:
            raise ValueError(f"Повреждён файл {damaged}")
        for link in re.findall(r'href="([^"]+)"', html):
            saved.getinfo(directory + link)
        for item in expected:
            with saved.open(directory + item["name"]) as file:
                if hashlib.file_digest(file, "sha256").hexdigest() != item["sha256"]:
                    raise ValueError(f"SHA-256 внутри архива не совпадает для {item['name']}")
    print(f"OK  {target}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path, help="Папка с двумя установочными пакетами")
    parser.add_argument("output", type=Path, help="Новый ZIP для NAS или USB")
    args = parser.parse_args()
    bundle(args.folder, args.output)
