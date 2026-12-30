"""Package an offline Windows add-on from the pinned wheel directory. Requires pip."""
import hashlib
from pathlib import Path
import subprocess
import sys
import tempfile
from zipfile import ZipFile, ZIP_DEFLATED

MANIFEST = Path(__file__).with_name("SHA256SUMS.txt")
NOTICE = """Microsoft MarkItDown 0.1.10 для Mango Web Agent 32.2 Business. Windows x64, Python 3.13 из среды Mango-Windows версии 32.1.1. Распакуйте Mango-MarkItDown рядом с Mango-Windows в отдельную чистую папку. Перезапустите Mango и выберите Microsoft MarkItDown в разделе «Бизнес · документы и счета». Модуль использует только указанные документы. Внешние плагины, Azure, облачное распознавание аудио и загрузка адресов отключены. Сведения об авторах и лицензии включены в подкаталоги dist-info и каталоги библиотек. Исходные пакеты взяты с PyPI. Проверьте контрольную сумму ZIP до запуска.\n"""


def build(wheels, output):
    files = []
    for line in MANIFEST.read_text("utf-8").splitlines():
        digest, filename = line.split()
        path = (wheels / filename).resolve()
        if hashlib.sha256(path.read_bytes()).hexdigest() != digest:
            raise ValueError(filename)
        files.append(str(path))
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp) / "Mango-MarkItDown"
        subprocess.run([sys.executable, "-m", "pip", "--isolated", "--disable-pip-version-check",
            "install", "--no-index", "--no-deps", "--no-compile", "--no-cache-dir",
            "--platform", "win_amd64", "--python-version", "3.13", "--implementation", "cp",
            "--abi", "cp313", "--target", str(root), *files], check=True)
        with ZipFile(output, "x", ZIP_DEFLATED, compresslevel=5) as archive:
            for path in sorted(root.rglob("*")):
                if (not path.is_file() or path.relative_to(root).parts[0] == "bin"
                        or path.name in ("direct_url.json", "RECORD") or path.suffix == ".pyc"):
                    continue
                if path.suffix.lower() in (".pem", ".key", ".pfx", ".sqlite", ".log", ".env", ".jks", ".pth"):
                    raise ValueError(path)
                archive.write(path, path.relative_to(tmp).as_posix())
            archive.writestr("Mango-MarkItDown/README-RU.txt", NOTICE.encode("utf-8-sig"))
            archive.writestr("Mango-MarkItDown/wheels-SHA256.txt", MANIFEST.read_bytes())
    with ZipFile(output) as check:
        if check.testzip():
            raise ValueError("Invalid archive")


if __name__ == "__main__":
    build(Path(sys.argv[1]), Path(sys.argv[2]))
