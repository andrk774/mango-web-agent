"""python -B qa/test_update376.py [--integration UPDATE.zip OLD_DIR_OR_ZIP [PORTABLE_DIR]]
   python -B qa/test_update376.py --chain UPDATE.zip MANGO_372_R2.zip [PORTABLE_DIR]
"""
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
        siblings = [old.name]
        if (old / "app/models375.json").exists():
            siblings.extend(json.loads((old / "app/models375.json").read_text(encoding="utf-8-sig")))
        elif (old / "app/models374.txt").exists():
            siblings.append((old / "app/models374.txt").read_text(encoding="utf-8"))
        assert json.loads((new / "app/models375.json").read_text(encoding="utf-8")) == siblings
        del actual["app/models375.json"]
    if actual != expected:
        raise AssertionError(sorted(k for k in actual.keys() | expected.keys()
                                    if actual.get(k) != expected.get(k))[:12])


WORKSHOP = Path(__file__).resolve().parents[1]


def apply_zip(root, version, archive, old):
    with ZipFile(archive) as z:
        z.extractall(root)
    bundle = root / f"Mango-{version}-Update"
    if os.name == "nt":
        command = ["cmd.exe", "/d", "/c", f"Update-Mango-{version}.cmd", str(old)]
    else:
        command = [sys.executable, "-I", "-B", "apply.py", str(old)]
    env = dict(os.environ, MANGO373_NO_PAUSE="1", MANGO374_NO_PAUSE="1", MANGO375_NO_PAUSE="1", MANGO376_NO_PAUSE="1")
    subprocess.run(command, check=True, env=env, cwd=bundle, timeout=180)
    return root / f"Mango-{version}"


def integration(update, source, portable=None, *, chain=False):
    """Exercise the real ZIP on an isolated copy. On Windows use the old python.exe."""
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp).resolve()
        old = root / "Проверка Mango"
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
        snapshots = {old: files(old)}
        original = old
        if chain:
            for version in ("37.3", "37.4", "37.5", "37.5.1"):
                archive = WORKSHOP / ("dist-" + version.replace(".", "")) / f"Mango-{version}-Update.zip"
                old = apply_zip(root, version, archive, old)
                put(old, f"GPU-Models/test-{version}.gguf", version.encode())
                snapshots[old] = files(old)
        target = apply_zip(root, "37.6", update, old)
        bundle = root / "Mango-37.6-Update"
        manifest = json.loads((bundle / "manifest.json").read_text(encoding="utf-8"))
        expected = {k: v[1] for k, v in manifest["files"].items()}
        if portable and files(Path(portable)) != expected:
            raise AssertionError("Update does not match the clean portable folder")
        verify_target(old, target, expected)
        for folder, snapshot in snapshots.items():
            if snapshot != files(folder):
                raise AssertionError(f"Source changed: {folder}")
        if chain:
            assert (target / "app/project373.txt").read_text(encoding="utf-8") == str(original / "demo")
            assert json.loads((target / "app/models375.json").read_text(encoding="utf-8")) == [
                "Mango-37.5.1", "Mango-37.5", "Mango-37.4", "Mango-37.3"]
        print(f"PASS: {source.name}; {len(expected)} files; {len(snapshots)} old installations preserved.")


if __name__ == "__main__" and len(sys.argv) > 1 and sys.argv[1] in ("--integration", "--chain"):
    integration(*sys.argv[2:], chain=sys.argv[1] == "--chain")
    sys.exit(0)

sys.path.insert(0, str(WORKSHOP))
from tools.update376.apply import install, REQUIRED
from tools.update376.build import baseline, build


class UpdateTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        root = self.root = Path(tmp.name).resolve()
        self.old = root / "Старая сборка & Mango 37.5.1 !"
        self.new = root / "Mango-37.6"
        self.portable = root / "portable"
        for name in ("runtime-win64/python.exe", "runtime-win64/lib", "app/server.py",
                     "demo/index.html", "demo/list.csv", "GPU-Models/README.txt"):
            put(self.old, name, name.encode())
        shutil.copytree(self.old, self.portable)
        self.index = root / "shared.sha256"
        baseline([self.old], self.index)
        for name in ("demo/index.html", "demo/.mango/notes", "GPU-Models/local.bin"):
            put(self.old, name, b"existing user data")
        for name in REQUIRED - {"runtime-win64/python.exe"}:
            put(self.portable, name, b"v37.6")
        build(self.portable, root / "update.zip", self.index)
        with ZipFile(root / "update.zip") as archive:
            archive.extractall(root)
        self.bundle = root / "Mango-37.6-Update"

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

    def test_chain_372_373_374_preserves_both_intermediate_model_folders(self):
        first = self.root / "Mango-37.2"
        middle = self.root / "С моделями 37.3"
        put(first, "demo/.mango/id", b"original identity")
        put(first, "GPU-Models/old.gguf", b"first")
        put(middle, "app/server.py", b"v37.3")
        put(middle, "GPU-Models/local.gguf", b"middle")
        put(self.old, "app/project373.txt", str(first / "demo").encode())
        put(self.old, "app/models374.txt", middle.name.encode())
        put(self.old, "GPU-Models/current.gguf", b"latest")
        snapshot = files(first), files(middle), files(self.old)
        install(self.old, self.bundle)
        verify_target(self.old, self.new, files(self.portable))
        self.assertEqual(snapshot, (files(first), files(middle), files(self.old)))

    def test_upgrade_3751_with_json_model_folders(self):
        original = self.root / "Проект 37.2"
        put(original, "demo/.mango/id", b"original profile")
        folders = ["Сцены 37.5", "Расчёты 37.4", "Документы 37.3"]
        for name in folders:
            put(self.root/name, "app/server.py", b"old")
            put(self.root/name, "GPU-Models/model.gguf", name.encode())
        put(self.old, "app/project373.txt", str(original / "demo").encode())
        put(self.old, "app/models375.json", json.dumps(folders).encode("utf-8-sig"))
        before = files(self.old)
        install(self.old, self.bundle)
        verify_target(self.old, self.new, files(self.portable))
        self.assertEqual(before, files(self.old))

    def test_rejects_invalid_json_model_folders(self):
        for value in (None, {}, "old", [None], [17], ["/tmp"], ["../a"], ["a/b"],
                      ["a\b"], ["a:"], ["CON"], ["missing"], [self.old.name] * 17):
            put(self.old, "app/models375.json", json.dumps(value).encode())
            with self.assertRaises((ValueError, OSError)):
                install(self.old, self.bundle)
            self.assertFalse(self.new.exists())

    def test_rejects_unsafe_or_missing_model_locations(self):
        for value in ["", "..", "../a", "/abs", "a/b", "a\\b", "bad:name", "CON", "missing"]:
            put(self.old, "app/models374.txt", value.encode())
            with self.assertRaises((ValueError, OSError)):
                install(self.old, self.bundle)
            self.assertFalse(self.new.exists())

    @unittest.skipIf(os.name == "nt", "Windows symlinks can require elevated permissions")
    def test_rejects_linked_model_locations(self):
        other = self.root / "previous"
        put(other, "app/server.py", b"v37.3")
        (other / "GPU-Models").symlink_to(self.old / "GPU-Models")
        put(self.old, "app/models374.txt", other.name.encode())
        with self.assertRaises(ValueError):
            install(self.old, self.bundle)
        self.assertFalse(self.new.exists())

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
            self.assertFalse(list(self.root.glob(".mango-376-*")))
            self.assertEqual(snapshot, files(self.old))
            path.write_bytes(original)

    def test_rejects_unsafe_names(self):
        target = self.bundle / "manifest.json"
        original = json.loads(target.read_text(encoding="utf-8"))
        for name in ("../escape", "/absolute", "x/../bad", "x/CON", "x/y:stream",
                     "D:/path", "x\\file", "APP/SERVER.py", "app/project373.txt",
                     "APP/MODELS374.TXT", "app/models375.json", "app/models375.json/bad"):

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

    def test_rejects_untracked_project_and_private_data(self):
        for name in ("profile.secrets.jks", "Archive/Project.GGUF", ".mango-history/ops.json",
                     "app/Temp/INDEX.DB", "app/MODELS375.JSON", "demo/upload.zip",
                     "GPU-MODELS/model.txt", "Folder/.ENV", "Backup/passwords.PEM"):
            with self.subTest(name=name):
                path = self.portable / name
                put(self.portable, name, b'private state')
                with self.assertRaises(ValueError):
                    build(self.portable, self.root / "bad.zip", self.index)
                self.assertFalse((self.root / "bad.zip").exists())
                path.unlink()

    def test_new_module_is_mandatory(self):
        for name in ("app/guard-core376.js", "app/guard376.js", "app/guard376.css", "app/guard376.py", "app/guard-zip376.js"):
            self.assertIn(name, REQUIRED)
            file = self.portable / name
            contents = file.read_bytes()
            file.unlink()
            with self.assertRaises(ValueError):
                build(self.portable, self.root / "bad.zip", self.index)
            file.write_bytes(contents)

    def test_rejects_manifest_with_user_data(self):
        target = self.bundle / "manifest.json"
        original = json.loads(target.read_text(encoding="utf-8"))
        for name in ("demo/index.html", "GPU-Models/model.gguf", "Profile/secret.pem",
                     ".mango-workshop/profile", "app/private.DB", "Documents/notes.txt"):
            data = b"local"
            put(self.old, name, data)
            manifest = dict(original, files={**original["files"], name: ["old", hashlib.sha256(data).hexdigest()]})
            target.write_text(json.dumps(manifest), encoding="utf-8")
            with self.assertRaises(ValueError):
                install(self.old, self.bundle)
            self.assertFalse(self.new.exists())

    @unittest.skipUnless(os.name == "nt" and (WORKSHOP / "runtime-win64/python.exe").is_file(),
                         "Requires the bundled Windows runtime")
    def test_embedded_python_and_cmd_launchers(self):
        for file in (WORKSHOP / "runtime-win64").iterdir():
            if file.is_file():
                for directory in (self.old, self.portable):
                    shutil.copyfile(file, directory / "runtime-win64" / file.name)
        names = ("Start-Mango-37.6.cmd", "Start-Mango-37.6-Offline.cmd")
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
        env = dict(os.environ, MANGO375_NO_PAUSE="1", MANGO376_NO_PAUSE="1")
        env.pop("MANGO35_PYTHON", None)
        def cmd(cwd, *args):
            subprocess.run(["cmd.exe", "/d", "/c", *args], cwd=cwd, check=True,
                           stdin=subprocess.DEVNULL, timeout=90, env=env)
        snapshot = files(self.old)
        cmd(self.bundle, "Update-Mango-37.6.cmd", str(self.old))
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
