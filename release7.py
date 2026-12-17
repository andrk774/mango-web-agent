"""Local release gate. No publication. Run with the configured project Python."""

from contextlib import contextmanager
from hashlib import sha256
from pathlib import Path
import os
import socket
import subprocess
import sys
import tempfile
import time
import zipfile

root = Path(__file__).resolve().parent
out = root / "work"
out.mkdir(exist_ok=True)


def run(*args):
    print("Checking", *args, flush=True)
    subprocess.run(args, cwd=root, check=True, timeout=600)


@contextmanager
def temporary_server():
    address = ("127.0.0.1", 3051)
    with socket.socket() as s:
        if s.connect_ex(address) == 0:
            raise RuntimeError("Порт тестов 3051 уже занят.")
    with tempfile.TemporaryDirectory() as tmp:
        env = {
            **os.environ,
            "MANGO_PORT": "3051",
            "MANGO_DB": str(Path(tmp) / "empty.sqlite"),
            "MANGO_WORKERS": "[]",
        }
        server = subprocess.Popen([sys.executable, "run.py"], cwd=root, env=env)
        try:
            for _ in range(150):
                if server.poll() is not None:
                    raise RuntimeError("Сервер тестов остановился.")
                with socket.socket() as s:
                    if s.connect_ex(address) == 0:
                        break
                time.sleep(0.2)
            else:
                raise RuntimeError("Сервер тестов не запустился.")
            yield
        finally:
            server.terminate()
            try:
                server.wait(15)
            except subprocess.TimeoutExpired:
                server.kill()
                server.wait()


def pack():
    entries = (root / "release-files.txt").read_text().splitlines()
    files = {}
    for name in entries:
        path = root / name
        if (
            not path.is_file()
            or path.is_symlink()
            or not path.resolve().is_relative_to(root)
            or path.parts[len(root.parts)] in ("work", "data", "models", ".git", ".venv", "vision-models")
            or path.suffix in [".sqlite", ".env", ".p12", ".jks", ".gguf"]
        ):
            raise ValueError(name)
        files[name] = path.read_bytes()
    files["editor/Mango-Code-7.0.0.vsix"] = (out / "Mango-Code-7.0.0.vsix").read_bytes()
    shots = "studio11 studio11-mobile tripo-1366 tripo-390 vpn11 browser11-1400 browser11-phone browser11-wide team11-1450 team11-390 models11 compare11 browser102 browser102-dark browser102-phone activity102 tabagent-answer tabagent-390 youtube-tab control102-1420 control102-390 project102-1420 project102-390 academy-1420 academy-390 academy-dark brain10-1420 brain10-390 shelf96-1420 shelf96-390 shelf95-1420 shelf95-390 today94-1420 today94-390 layout94-1420 layout94-390 ya360 ya1360 view360 view1360 connections-360 connections-1360 dashboard9 dashboard9-phone office9-doc office9-slides office9-sheet office9-mobile mosaic93 mosaic93-mobile mosaic93-25 monitor93 monitor93-mobile network8 android8 routers routers-mobile code-desktop code-phone viewer viewer-mobile diagnostics diagnostics-mobile recent recent-mobile unity unity-mobile plugins6 plugins6-mobile desktop phone live studio1280 flow1280 agent-phone dataset research3 integrations connect-phone auto-mobile video-home video-phone video-result video-stats video-cover"
    for name in shots.split():
        path = out / (name + ".png")
        if path.exists():
            files["screenshots/" + path.name] = path.read_bytes()
    files["SHA256SUMS"] = "".join(
        f"{sha256(raw).hexdigest()}  {name}\n" for name, raw in files.items()
    ).encode()
    with tempfile.TemporaryDirectory(dir=out) as directory:
        target = Path(directory) / "Mango-Web-Agent.zip"
        with zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED, compresslevel=8) as z:
            for name, raw in files.items():
                z.writestr("Mango-Web-Agent/" + name, raw)
        with zipfile.ZipFile(target) as z:
            assert not z.testzip() and len(z.namelist()) == len(files)
            for name, raw in files.items():
                if z.read("Mango-Web-Agent/" + name) != raw:
                    raise ValueError(name)
        print("ZIP verified", len(files), sha256(target.read_bytes()).hexdigest())
        target.replace(out / target.name)


if __name__ == "__main__":
    run(sys.executable, "offline8.py")
    for js in [
        "terminal11","tripo11","team11","activity102","tabagent","control102","academy","academy-tasks","workspace101","brain10","shelf95","daily94","reconnect93","personal93","channel93","browser93","mosaic93","connections93","google-return","studio93","assets93","forma93","desk92","mov92","suite9","office9","modelview9","network8","network93","platform8","android8","sw",
        "code7",
        "router7",
        "workbench7",
        "tools6",
        "plugins6",
        "diagnostics6",
        "recent6",
        "unity6",
        "creator",
        "plus",
        "v3",
        "ui",
    ]:
        run("node", "--check", "public/" + js + ".js")
    for js in (root / "editor").glob("*.cjs"):
        run("node", "--check", str(js))
    for test in [
        "studio11_ui","vpn11_test","team11_test","team11_ui","browser11_ui","activity102_ui","tabagent_test","tabagent_ui","youtube_tab_ui","retention93","retention93_ui","channel93_test","knowledge11_test","knowledge11_ui","report11_ui","skills11_ui","personal_transport93_test","reconnect93_ui","devtools93_ui","lease93","personal93_test","connections93_api","studio93_api","desk92_api", "mobile91", "suite9", "reliability7",
        "studio6",
        "plugins6",
        "unity_assets",
        "v4",
        "video",
        "v3",
        "plus",
        "check",
        "schedule",
    ]:
        run(sys.executable, "tests/" + test + ".py")
    run(sys.executable, "tests/tripo11_test.py")
    run(sys.executable, "tests/tripo11_ui.py")
    run(sys.executable,"tests/brain10_test.py")
    run(sys.executable,"tests/brain10_ui.py")
    run(sys.executable,"tests/academy_ui.py")
    run(sys.executable,"tests/cloud_guard_test.py")
    run(sys.executable,"tests/shelf96.py")
    run(sys.executable,"tests/shelf96_ui.py")
    run(sys.executable,"tests/shelf95.py")
    run(sys.executable,"tests/shelf95_ui.py")
    run(sys.executable, "tests/desktop94_test.py")
    run(sys.executable, "tests/daily94_ui.py")
    run(sys.executable, "tests/catalog93_ui.py")
    run(sys.executable, "tests/mosaic93_groups.py")
    run(sys.executable, "tests/mosaic93_ui.py")
    run(sys.executable, "tests/network93_ui.py")
    with temporary_server():
        run("node", "tests/editor7.cjs")
        run(sys.executable, "tests/connections93_ui.py")
        run(sys.executable, "tests/code93_ui.py")
        run(sys.executable, "tests/studio93_ui.py")
        run(sys.executable, "tests/desk92_ui.py")
        run(sys.executable, "tests/viewer9_ui.py")
        run(sys.executable, "tests/suite9_ui.py")
        run(sys.executable, "tests/mobile91_ui.py")
        run(sys.executable, "tests/office9_ui.py")
        run(sys.executable, "tests/routers_ui.py")
        run(sys.executable, "tests/network8_ui.py")
        run(sys.executable, "tests/workbench7_ui.py")
    run(sys.executable, "editor/package.py")
    pack()
