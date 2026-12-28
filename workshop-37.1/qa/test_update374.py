"""python -B qa/test_update374.py [--integration UPDATE.zip OLD_DIR_OR_ZIP [PORTABLE_DIR]]"""
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest
from zipfile import ZipFile


def files(root):
    return {p.relative_to(root).as_posix(): hashlib.sha256(p.read_bytes()).hexdigest()
            for p in root.rglob("*") if p.is_file()}


def put(root, name, body):
    path = root / name
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(body)


def verify_target(old, new, expected):
    project = Path((new / "app/project373.txt").read_text(encoding="utf-8"))
    link = old / "app/project373.txt"
    previous = Path(link.read_text(encoding="utf-8-sig").strip()) if link.exists() else old / "demo"
    if not project.is_absolute() or project != previous.resolve():
        raise AssertionError("Lost project/identity.filespace path")
    actual = files(new)
    del actual["app/project373.txt"]
    if link.exists() and previous.parent != old and (old/'GPU-Models').is_dir():
        assert actual.pop('app/models374.txt')==hashlib.sha256(old.name.encode()).hexdigest()
    if actual != expected:
        raise AssertionError(sorted(k for k in actual.keys() | expected.keys()
                                    if actual.get(k) != expected.get(k))[:12])


def integration(update, source, portable=None):
    """Exercise the real ZIP on an isolated copy. On Windows use the old python.exe."""
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp).resolve()
        old = root / "Проверка Mango 37.2"
        source = Path(source)
        if source.is_dir():
            shutil.copytree(source, old, ignore=shutil.ignore_patterns("GPU-Models", "demo"))
        else:
            with ZipFile(source) as z:
                z.extractall(root)
                (root / z.namelist()[0].split("/")[0]).rename(old)
        put(old, "demo/index.html", b"existing version 37.2")
        put(old, "demo/.local/notes.txt", b"keep my project")
        put(old, "GPU-Models/model.bin", b"keep my model")
        snapshot = files(old)
        with ZipFile(update) as z:
            z.extractall(root)
        bundle = root / "Mango-37.4-Update"
        target = root / "Mango-37.4"
        if os.name == "nt":
            command = ["cmd.exe", "/d", "/c", "Update-Mango-37.4.cmd", str(old)]
        else:
            command = [sys.executable, "-I", "-B", "apply.py", str(old)]
        env = dict(os.environ, MANGO374_NO_PAUSE="1")
        subprocess.run(command, check=True, env=env, cwd=bundle, timeout=180)
        manifest = json.loads((bundle / "manifest.json").read_text(encoding="utf-8"))
        expected = {k: v[1] for k, v in manifest["files"].items()}
        if portable and files(Path(portable)) != expected:
            raise AssertionError("Update does not match the clean portable folder")
        verify_target(old, target, expected)
        if snapshot != files(old):
            raise AssertionError("Source changed!")
        print(f"PASS: {source.name}; {len(expected)} files; old demo and model preserved.")


if __name__ == "__main__" and sys.argv[1:2] == ["--integration"]:
    integration(*sys.argv[2:])
    sys.exit(0)

WORKSHOP = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(WORKSHOP))
from tools.update374.apply import install
from tools.update374.build import baseline, build


class UpdateTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        root = self.root = Path(tmp.name).resolve()
        self.old = root / "Старая сборка & Mango 37.2 !"
        self.new = root / "Mango-37.4"
        self.portable = root / "portable"
        for name in ("runtime-win64/python.exe", "runtime-win64/lib", "app/server.py",
                     "demo/index.html", "demo/list.csv", "GPU-Models/README.txt"):
            put(self.old, name, name.encode())
        shutil.copytree(self.old, self.portable)
        self.index = root / "shared.sha256"
        baseline([self.old], self.index)
        for name in ("demo/index.html", "demo/.mango/notes", "GPU-Models/local.bin"):
            put(self.old, name, b"existing user data")
        for name in ("app/server.py", "Start-Mango-37.4.cmd", "Start-Mango-37.4-Offline.cmd"):
            put(self.portable, name, b"v37.4")
        build(self.portable, root / "update.zip", self.index)
        with ZipFile(root / "update.zip") as archive:
            archive.extractall(root)
        self.bundle = root / "Mango-37.4-Update"

    def test_installs_side_by_side_and_rejects_double_update(self):
        snapshot = files(self.old)
        self.assertFalse((self.bundle / "payload/runtime-win64").exists())
        self.assertEqual(install(self.old, self.bundle), self.new)
        verify_target(self.old, self.new, files(self.portable))
        with self.assertRaises(FileExistsError):
            install(self.old, self.bundle)
        self.assertEqual(snapshot, files(self.old))
        verify_target(self.old, self.new, files(self.portable))

    def test_chain_preserves_original_project(self):
        first = self.root / "Исходная папка 37.2"
        put(first, "demo/.mango/id", b"original identity")
        put(self.old, "app/project373.txt", (str(first / "demo")+"\r\n").encode("utf-8-sig"))
        put(self.old, 'GPU-Models/example.gguf', b'test model placeholder')
        snapshot = files(first), files(self.old)
        install(self.old, self.bundle)
        verify_target(self.old, self.new, files(self.portable))
        self.assertEqual(snapshot, (files(first), files(self.old)))

    def test_rejects_invalid_or_missing_previous_project(self):
        for value in ["", "demo", "../demo", str(self.old / "app"), str(self.old / "app/../demo"),
                      "//server/share/demo", str(self.root / "missing/demo")]:
            put(self.old, "app/project373.txt", value.encode())
            with self.assertRaises((ValueError, OSError)):
                install(self.old, self.bundle)
            self.assertFalse(self.new.exists())

    @unittest.skipIf(os.name == "nt", "Windows symlinks can require elevated permissions")
    def test_no_linked_marker_or_linked_demo(self):
        path = self.old / "app/project373.txt"
        outside = self.root / "marker"
        outside.write_text(str(self.old / "demo"), encoding="utf-8")
        path.symlink_to(outside)
        with self.assertRaises(ValueError):
            install(self.old, self.bundle)
        path.unlink()
        (self.root / "demo").symlink_to(self.old / "demo")
        path.write_text(str(self.root / "demo"), encoding="utf-8")
        with self.assertRaises(ValueError):
            install(self.old, self.bundle)
        self.assertFalse(self.new.exists())

    def test_no_overwrite_of_unrelated_folder_or_zip(self):
        put(self.new, "photo.jpg", b"original")
        with self.assertRaises(FileExistsError):
            install(self.old, self.bundle)
        self.assertEqual(files(self.new), {"photo.jpg": hashlib.sha256(b"original").hexdigest()})
        before = (self.root / "update.zip").read_bytes()
        with self.assertRaises(FileExistsError):
            build(self.portable, self.root / "update.zip", self.index)
        self.assertEqual(before, (self.root / "update.zip").read_bytes())

    def test_integrity_failure_is_atomic(self):
        for path in (self.old / "runtime-win64/lib", self.bundle / "payload/app/server.py"):
            original = path.read_bytes()
            path.write_bytes(b"damaged input")
            snapshot = files(self.old)
            with self.assertRaises(ValueError):
                install(self.old, self.bundle)
            self.assertFalse(self.new.exists())
            self.assertFalse(list(self.root.glob(".mango-374-*")))
            self.assertEqual(snapshot, files(self.old))
            path.write_bytes(original)

    def test_rejects_unsafe_names(self):
        target = self.bundle / "manifest.json"
        original = json.loads(target.read_text(encoding="utf-8"))
        for name in ("../escape", "/absolute", "x/../bad", "x/CON", "x/y:stream",
                     "D:/path", "x\\file", "APP/SERVER.py", "app/project373.txt"):
            manifest = dict(original, files={**original["files"], name: ["new", "0" * 64]})
            target.write_text(json.dumps(manifest), encoding="utf-8")
            with self.assertRaises(ValueError):
                install(self.old, self.bundle)
        self.assertFalse(self.new.exists())

    @unittest.skipIf(os.name == "nt", "Windows symlinks can require elevated permissions")
    def test_rejects_symlinks(self):
        lib = self.old / "runtime-win64/lib"
        lib.rename(self.root / "outside")
        lib.symlink_to(self.root / "outside")
        with self.assertRaises(ValueError):
            install(self.old, self.bundle)
        self.assertFalse(self.new.exists())

    def test_rejects_user_data_in_release(self):
        put(self.portable, "demo/private.txt", b"secret")
        with self.assertRaises(ValueError):
            build(self.portable, self.root / "bad.zip", self.index)
        self.assertFalse((self.root / "bad.zip").exists())

    @unittest.skipUnless(os.name == "nt" and (WORKSHOP / "runtime-win64/python.exe").is_file(),
                         "Requires the bundled Windows runtime")
    def test_embedded_python_and_cmd_launchers(self):
        for file in (WORKSHOP / "runtime-win64").iterdir():
            if file.is_file():
                for directory in (self.old, self.portable):
                    shutil.copyfile(file, directory / "runtime-win64" / file.name)
        names = ("Start-Mango-37.4.cmd", "Start-Mango-37.4-Offline.cmd")
        for name in names:
            shutil.copyfile(WORKSHOP / name, self.portable / name)
        # Probe launch arguments without starting services, touching a profile or opening a browser.
        put(self.portable, "app/server.py", b"""import sys
from pathlib import Path
folder = Path(__file__).parent
value = sys.argv[sys.argv.index('--project')+1]
if not value:
    value = (folder / 'project373.txt').read_text(encoding='utf-8')
kind = 'offline' if '--device-only' in sys.argv else 'normal'
(folder / (kind+'.txt')).write_text(value, encoding='utf-8')
""")
        baseline([self.old], self.index)
        build(self.portable, self.root / "native.zip", self.index)
        with ZipFile(self.root / "native.zip") as archive:
            archive.extractall(self.root)
        env = dict(os.environ, MANGO374_NO_PAUSE="1")
        env.pop("MANGO35_PYTHON", None)
        def cmd(cwd, *args):
            subprocess.run(["cmd.exe", "/d", "/c", *args], cwd=cwd, check=True,
                           stdin=subprocess.DEVNULL, timeout=90, env=env)
        snapshot = files(self.old)
        cmd(self.bundle, "Update-Mango-37.4.cmd", str(self.old))
        verify_target(self.old, self.new, files(self.portable))
        for name, kind in zip(names, ("normal", "offline")):
            proof = self.new / "app" / (kind + ".txt")
            cmd(self.new, name)
            self.assertEqual(proof.read_text(encoding="utf-8"), str(self.old / "demo"))
            cmd(self.new, name, str(self.portable / "demo"))
            self.assertEqual(proof.read_text(encoding="utf-8"), str(self.portable / "demo"))
        self.assertEqual(snapshot, files(self.old))


if __name__ == "__main__":
    unittest.main()
