"""Install pinned, user-local Java desk dependencies on Linux x86-64 (Python 3.12+, JDK 21)."""

from pathlib import Path
import hashlib, tarfile, zipfile, shutil, sys, os, subprocess, urllib.request, tempfile, json, platform

here = Path(__file__).resolve().parent
pins = {
    "nvim": (
        "https://github.com/neovim/neovim/releases/download/v0.11.5/nvim-linux-x86_64.tar.gz",
        "b2f91117be5b5ea39edd7297156dc2a4a8df4add6c95a90809a8df19e7ab6f52",
    ),
    "jadx": (
        "https://github.com/skylot/jadx/releases/download/v1.5.3/jadx-1.5.3.zip",
        "8280f3799c0273fe797a2bcd90258c943e451fd195f13d05400de5e6451d15ec",
    ),
    "jdtls": (
        "https://download.eclipse.org/jdtls/milestones/1.50.0/jdt-language-server-1.50.0-202509041425.tar.gz",
        "3292c5c33888f95ab0ff718e777ee94ff5496b8635a23a8844b876ee090ebdea",
    ),
}
pins.update(
    {
        "plugins/" + k: v
        for k, v in json.loads((here / "plugins.json").read_text()).items()
        if k != "lazy.nvim"
    }
)


def install(dest):
    if platform.system() != "Linux" or platform.machine() != "x86_64" or sys.version_info < (3, 12):
        raise SystemExit("Нужны Python 3.12+ и Linux x86-64.")
    for tool in ("java", "javac"):
        subprocess.run([tool, "-version"], check=True)
    dest.mkdir(exist_ok=True, parents=True)
    for name, (url, digest) in pins.items():
        target = dest / name
        if target.exists():
            print("Сохранена существующая папка", name)
            continue
        print("Установка", name, flush=True)
        with tempfile.TemporaryDirectory(dir=dest) as d:
            file = Path(d) / "pkg"
            out = Path(d) / "files"
            with urllib.request.urlopen(url, timeout=120) as response, file.open("wb") as stream:
                shutil.copyfileobj(response, stream)
            with file.open("rb") as stream:
                if hashlib.file_digest(stream, "sha256").hexdigest() != digest:
                    raise ValueError("SHA-256 " + name)
            if name == "jadx":
                with zipfile.ZipFile(file) as z:
                    for entry in ["lib/jadx-1.5.3-all.jar", "LICENSE", "bin/jadx", "bin/jadx-gui"]:
                        z.extract(entry, out)
            else:
                with tarfile.open(file) as t:
                    t.extractall(out, filter="data")
                if name != "jdtls":
                    [out] = out.iterdir()
            target.parent.mkdir(exist_ok=True)
            out.rename(target)


if __name__ == "__main__":
    install(Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else here / "runtime")
