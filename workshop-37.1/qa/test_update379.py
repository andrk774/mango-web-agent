"""python -B qa/test_update379.py [--integration UPDATE.zip OLD_DIR_OR_ZIP [PORTABLE_DIR]]
   python -B qa/test_update379.py --chain UPDATE.zip MANGO_372_R2.zip [PORTABLE_DIR]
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
from unittest.mock import patch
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
    env = dict(os.environ, MANGO373_NO_PAUSE="1", MANGO374_NO_PAUSE="1", MANGO375_NO_PAUSE="1", MANGO376_NO_PAUSE="1",
               MANGO377_NO_PAUSE="1", MANGO378_NO_PAUSE="1", MANGO379_NO_PAUSE="1", MANGO36_HOME=str(root / "Профиль Mango"))
    subprocess.run(command, check=True, env=env, cwd=bundle, timeout=180)
    return root / f"Mango-{version}"


def check_guard(folder, profile, mode):
    """Use each trusted release's actual profile path, schema and quarantine actions."""
    probe = """
import base64
from pathlib import Path
import sys
from types import SimpleNamespace as NS
app = Path.cwd() / 'app'
sys.path.insert(0, str(app))
import guard376, hub37
from project import sha
marker = app / 'project373.txt'
project = Path(marker.read_text(encoding='utf-8-sig')) if marker.exists() else app.parent / 'demo'
hub = hub37.Hub(NS(sync=NS(task_epoch=0), p=NS(root=project.resolve())), 'test-owner')
def command(action, **params):
    return guard376.command(hub.root, hub.app.p, dict(action=action, **params))
sample = b'local quarantine sample 37.6'
if sys.argv[1] == 'seed':
    command('put', kind='quarantine', name='sample.txt', hash=sha(sample),
            data=base64.b64encode(sample).decode())
    command('event', entry=dict(level='info', at=12345, title='sample'))
    command('rules', value='sample rule')
state = command('list')
assert len(state['items']) == 1 and state['items'][0]['kind'] == 'quarantine'
assert command('get', id=state['items'][0]['id']) == sample
assert state['rules'] == 'sample rule' and state['history'][0]['title'] == 'sample'
"""
    subprocess.run([sys.executable, "-I", "-B", "-c", probe, mode],
                   cwd=folder, env=dict(os.environ, MANGO36_HOME=str(profile)), check=True, timeout=60)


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
            for version in ("37.3", "37.4", "37.5", "37.5.1", "37.6", "37.7"):
                archive = WORKSHOP / ("dist-" + version.replace(".", "")) / f"Mango-{version}-Update.zip"
                old = apply_zip(root, version, archive, old)
                put(old, f"GPU-Models/test-{version}.gguf", version.encode())
                snapshots[old] = files(old)
        protected = (old / 'app/guard376.py').exists()
        profile = root / "Профиль Mango"
        if protected:
            check_guard(old, profile, "seed")
            snapshots[profile] = files(profile)
            # Never import unknown local engine content into the new installation.
            put(old, "ClamAV/database/daily.cvd", b"local database")
            put(old, "ClamAV/freshclam.conf", b"local settings")
            snapshots[old] = files(old)
        target = apply_zip(root, "37.9", update, old)
        bundle = root / "Mango-37.9-Update"
        manifest = json.loads((bundle / "manifest.json").read_text(encoding="utf-8"))
        expected = {k: v[1] for k, v in manifest["files"].items()}
        if portable and files(Path(portable)) != expected:
            raise AssertionError("Update does not match the clean portable folder")
        if (old / "ClamAV/database/main.cvd").exists():
            # Full 37.7 has an extra pinned pair, outside the compact manifest.
            expected.update({name: digest for name, digest in snapshots[old].items()
                             if name in ("ClamAV/database/main.cvd", "ClamAV/database/main-63.cvd.sign")})
        verify_target(old, target, expected)
        for folder, snapshot in snapshots.items():
            if snapshot != files(folder):
                raise AssertionError(f"Source changed: {folder}")
        if protected:
            check_guard(target, profile, "read")
        if chain:
            assert (target / "app/project373.txt").read_text(encoding="utf-8") == str(original / "demo")
            assert json.loads((target / "app/models375.json").read_text(encoding="utf-8")) == [
                "Mango-37.7", "Mango-37.6", "Mango-37.5.1", "Mango-37.5", "Mango-37.4", "Mango-37.3"]
        print(f"PASS: {source.name}; {len(expected)} files; {len(snapshots) - int(protected)} old installations preserved. Guard checked: {protected}.")


if __name__ == "__main__" and len(sys.argv) > 1 and sys.argv[1] in ("--integration", "--chain"):
    integration(*sys.argv[2:], chain=sys.argv[1] == "--chain")
    sys.exit(0)

sys.path.insert(0, str(WORKSHOP))
from tools.update379.apply import ENGINE, install, REQUIRED
from tools.update379.build import baseline, build
from tools.update379.full import INDEX, MAIN, ROOT, build_full


class UpdateTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        root = self.root = Path(tmp.name).resolve()
        self.old = root / "Старая сборка & Mango 37.8 !"
        self.new = root / "Mango-37.9"
        self.portable = root / "portable"
        for name in ("runtime-win64/python.exe", "runtime-win64/lib", "app/server.py",
                     "demo/index.html", "demo/list.csv", "GPU-Models/README.txt"):
            put(self.old, name, name.encode())
        shutil.copytree(self.old, self.portable)
        self.index = root / "shared.sha256"
        baseline([self.old], self.index)
        for name in ("demo/index.html", "demo/.mango/notes", "GPU-Models/local.bin"):
            put(self.old, name, b"existing user data")
        # Tiny fixtures exercise the same package checks without duplicating the full engine.
        engine = patch.dict(ENGINE, dict.fromkeys(ENGINE, hashlib.sha256(b"v37.9").hexdigest()))
        engine.start()
        self.addCleanup(engine.stop)
        for name in REQUIRED - {"runtime-win64/python.exe"}:
            put(self.portable, name, b"v37.9")
        build(self.portable, root / "update.zip", self.index)
        with ZipFile(root / "update.zip") as archive:
            archive.extractall(root)
        self.bundle = root / "Mango-37.9-Update"

    def external_main(self):
        database = self.root / "external"
        for name in MAIN:
            put(database, Path(name).name, b"external " + name.encode())
        put(database, "local.secrets", b"private config")
        self.pinned = {name: hashlib.sha256(b"external " + name.encode()).hexdigest() for name in MAIN}
        pins = patch.dict(MAIN, self.pinned)
        pins.start()
        self.addCleanup(pins.stop)
        return database

    def prepare_full(self):
        database = self.external_main()
        rows = "".join(f"{digest}  {name}\n" for name, digest in files(self.portable).items())
        put(self.portable, INDEX, rows.encode())
        return database

    def test_full_zip_is_reproducible_and_separate(self):
        database = self.prepare_full()
        original = files(self.portable), files(database), files(self.bundle)
        first = build_full(self.portable, database)
        second = build_full(self.portable, database, self.root / "second.zip")
        self.assertEqual(first.read_bytes(), second.read_bytes())
        with self.assertRaises(FileExistsError):
            build_full(self.portable, database, first)
        with ZipFile(first) as archive:
            self.assertIsNone(archive.testzip())
            manifest = {name: digest for digest, name in
                        (line.split("  ", 1) for line in archive.read(ROOT + INDEX).decode().splitlines())}
            expected = {**original[0], **self.pinned}
            del expected[INDEX]
            self.assertEqual(manifest, expected)
            self.assertEqual(set(archive.namelist()), {ROOT + name for name in expected} | {ROOT + INDEX})
            for name, digest in manifest.items():
                self.assertEqual(hashlib.sha256(archive.read(ROOT + name)).hexdigest(), digest)
        self.assertEqual(original, (files(self.portable), files(database), files(self.bundle)))

    def test_full_zip_rejects_wrong_pair_and_modified_or_private_files(self):
        database = self.prepare_full()
        output = self.root / "bad.zip"
        for path in (database / "main.cvd", database / "main-63.cvd.sign",
                     self.portable / "app/server.py", self.portable / "ClamAV/bin/clamscan.exe"):
            saved = path.read_bytes()
            path.write_bytes(b"wrong")
            with self.assertRaises(ValueError):
                build_full(self.portable, database, output)
            self.assertFalse(output.exists())
            path.write_bytes(saved)
        with self.assertRaises(ValueError):
            build_full(self.portable, database, self.portable / "nested.zip")
        put(self.portable, "local/guard376.sqlite3", b"private")
        with self.assertRaises(ValueError):
            build_full(self.portable, database, output)
        self.assertFalse(output.exists())

    def test_installs_side_by_side_and_rejects_double_update(self):
        snapshot = files(self.old)
        self.assertFalse((self.bundle / "payload/runtime-win64").exists())
        self.assertEqual(install(self.old, self.bundle), self.new)
        verify_target(self.old, self.new, files(self.portable))
        with self.assertRaises(FileExistsError):
            install(self.old, self.bundle)
        self.assertEqual(snapshot, files(self.old))
        verify_target(self.old, self.new, files(self.portable))

    def test_preserves_private_guard_database_and_av_sidecar(self):
        profile = self.root / "Профиль"
        for root, name in ((profile, "desk378-board.json"), (profile, "desk378-wall.json"),
                           (profile, "vault378.sqlite3"), (profile, "vault378.sqlite3-wal"),
                           (profile, "guard376.sqlite3"), (profile, "guard376.sqlite3-wal"),
                           (profile, "guard376.sqlite3-shm"), (profile, "guard376.sqlite"),
                           (self.old, "ClamAV/database/main.cvd"), (self.old, "ClamAV/clamscan.exe"),
                           (self.old, "ClamAV/clamd.conf")):
            put(root, name, b"private state")
        before = files(profile), files(self.old)
        subprocess.run([sys.executable, "-I", "-B", "apply.py"], cwd=self.bundle, check=True,
                       env=dict(os.environ, MANGO36_HOME=str(profile), MANGO379_PREVIOUS=str(self.old)))
        verify_target(self.old, self.new, files(self.portable))
        self.assertEqual(before, (files(profile), files(self.old)))

    def test_update_keeps_full_database_only_as_a_verified_pair(self):
        source = self.external_main()
        for name in MAIN:
            put(self.old, name, (source / Path(name).name).read_bytes())
        put(self.old, "ClamAV/database/local.ndb", b"private")
        put(self.old, "ClamAV/database/daily-30000.cvd.sign", b"user update")
        put(self.old, "ClamAV/database/daily.cvd", b"user update")
        before = files(self.old)
        install(self.old, self.bundle)
        verify_target(self.old, self.new, {**files(self.portable), **self.pinned})
        self.assertEqual(before, files(self.old))

    def test_invalid_or_mixed_main_pair_is_not_transferred(self):
        source = self.external_main()
        for name in MAIN:
            put(self.old, name, (source / Path(name).name).read_bytes())
        put(self.old, "ClamAV/database/main-63.cvd.sign", b"wrong")
        before = files(self.old)
        install(self.old, self.bundle)
        verify_target(self.old, self.new, files(self.portable))
        self.assertEqual(before, files(self.old))

    @unittest.skipIf(os.name == "nt", "Windows symlinks can require elevated permissions")
    def test_linked_main_pair_is_never_imported(self):
        source = self.external_main()
        (self.old / "ClamAV").mkdir()
        (self.old / "ClamAV/database").symlink_to(source)
        install(self.old, self.bundle)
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

    def test_upgrade_377_with_json_model_folders(self):
        original = self.root / "Проект 37.2"
        put(original, "demo/.mango/id", b"original profile")
        folders = ["Защита 37.6", "Фото 37.5.1", "Сцены 37.5", "Расчёты 37.4", "Документы 37.3"]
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
            self.assertFalse(list(self.root.glob(".mango-379-*")))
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
                     "GPU-MODELS/model.txt", "Folder/.ENV", "Backup/passwords.PEM",
                     "profile/Desk378-Board.json", "Profile/desk378-folders.json",
                     "Profile/Desk378-widgets.json", "Profile/desk378-wall.json",
                     "Profile/Vault378.sqlite3", "Profile/Vault378.sqlite3-wal", "Profile/Guard376.sqlite", "Profile/guard376.SQLITE3-shm",
                     "Profile/guard376.sqlite3-wal", "Profile/guard376.sqlite3-journal",
                     "ClamAV/database/main.cvd", "CLAMAV/options.txt", "bin/clamscan.exe",
                     "database/main.CLD", "app/personal.ndb", "backup/mango377.ndb"):
            with self.subTest(name=name):
                path = self.portable / name
                put(self.portable, name, b'private state')
                with self.assertRaises(ValueError):
                    build(self.portable, self.root / "bad.zip", self.index)
                self.assertFalse((self.root / "bad.zip").exists())
                path.unlink()

    def test_new_module_is_mandatory(self):
        for name in ("app/monitor379.js", "app/monitor379.py", "app/pro379.css", "app/pro379.js",
            "app/space379.js", "app/space379.css", "app/space379.py", "app/player373.js",
            "app/desk378.py", "app/widgets378.js", "app/widgets378.css",
                     "app/desk378.js", "app/desk378.css", "app/vault378.js", "app/vault378.css", "app/vault378.py",
                     "app/guard-core376.js", "app/guard376.js", "app/guard376.css", "app/guard376.py", "app/guard-zip376.js",
                     "app/av377.js", "app/mango377.ndb", "app/clamwin377.py", "ClamAV/bin/clamscan.exe",
                     "ClamAV/database/daily.cvd", "ClamAV/database/bytecode.cvd",
                     "ClamAV/database/daily-28210.cvd.sign", "ClamAV/database/bytecode-339.cvd.sign"):
            self.assertIn(name, REQUIRED)
            file = self.portable / name
            contents = file.read_bytes()
            file.unlink()
            with self.assertRaises(ValueError):
                build(self.portable, self.root / "bad.zip", self.index)
            file.write_bytes(contents)

    def test_rejects_replaced_engine_or_locally_modified_daily_database(self):
        for name in ("ClamAV/bin/clamscan.exe", "ClamAV/database/daily.cvd"):
            path = self.portable / name
            original = path.read_bytes()
            path.write_bytes(b"private state")
            with self.assertRaises(ValueError):
                build(self.portable, self.root / "bad.zip", self.index)
            path.write_bytes(original)

    def test_engine_cannot_be_reused_from_previous_installation(self):
        name = "ClamAV/database/daily.cvd"
        put(self.old, name, b"v37.9")
        target = self.bundle / "manifest.json"
        manifest = json.loads(target.read_text(encoding="utf-8"))
        manifest["files"][name][0] = "old"
        target.write_text(json.dumps(manifest), encoding="utf-8")
        with (self.bundle / "shared.sha256").open("a", encoding="utf-8") as index:
            index.write(f"{ENGINE[name]}  {name}\n")
        with self.assertRaises(ValueError):
            install(self.old, self.bundle)
        self.assertFalse(self.new.exists())

    def test_rejects_manifest_with_user_data(self):
        target = self.bundle / "manifest.json"
        original = json.loads(target.read_text(encoding="utf-8"))
        for name in ("demo/index.html", "GPU-Models/model.gguf", "Profile/secret.pem",
                     ".mango-workshop/profile", "app/private.DB", "Documents/notes.txt",
                     "ClamAV/notes.txt", "profile/guard376.sqlite3", "guard376.sqlite3-wal"):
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
        names = ("Start-Mango-37.9.cmd", "Start-Mango-37.9-Offline.cmd")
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
        env = dict(os.environ, MANGO375_NO_PAUSE="1", MANGO376_NO_PAUSE="1", MANGO377_NO_PAUSE="1", MANGO379_NO_PAUSE="1")
        env.pop("MANGO35_PYTHON", None)
        def cmd(cwd, *args):
            subprocess.run(["cmd.exe", "/d", "/c", *args], cwd=cwd, check=True,
                           stdin=subprocess.DEVNULL, timeout=90, env=env)
        snapshot = files(self.old)
        cmd(self.bundle, "Update-Mango-37.9.cmd", str(self.old))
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
