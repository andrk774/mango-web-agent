"""Offline update regressions with synthetic program data. Run with python -B qa/test_update381.py."""
import json
from pathlib import Path
import runpy
import sys
import tempfile
import unittest
from unittest.mock import patch
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from tools.update381 import apply, portable


def write(root, name, body):
    path = root / name
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(body)


def digests(root):
    return {p.relative_to(root).as_posix(): portable.sha(p.read_bytes()) for p in root.rglob("*") if p.is_file()}


class OfflineUpdate(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.folder = Path(tmp.name).resolve()
        self.old = self.folder / "Моя установка 38.0"
        self.new = self.folder / "Mango-38.1"
        self.bundle = self.folder / portable.PREFIX
        program = {name: name.encode() for name in sorted(apply.REQUIRED | apply.SEEDS) if name != apply.INDEX}
        verifier = ROOT / portable.VERIFIER
        pin = runpy.run_path(str(verifier))["INDEX_PIN"].encode("ascii")
        program[portable.VERIFIER] = verifier.read_bytes().replace(pin, b"@MANGO381-INDEX@")
        for name in portable.INSTALLER:
            program["tools/update381/" + name] = (portable.HERE / name).read_bytes()
        self.replace("ENGINE", {name: portable.sha(program[name]) for name in apply.ENGINE})
        base = {name: portable.sha(data) for name, data in program.items()
                if not name.startswith("tools/update381/") and "381" not in name and "38.1" not in name}
        for name in base:
            write(self.old, name, program[name])
        index = apply.release_index({name: ["old", digest] for name, digest in base.items()})
        write(self.old, apply.BASE_INDEX, index)
        self.replace("BASE_HASH", portable.sha(index))
        write(self.old, "demo/index.html", b"my project")
        write(self.old, "demo/.mango35/todo.txt", b"my tasks")
        write(self.old, "GPU-Models/sample.gguf", b"local model")
        write(self.old, "ClamAV/database/daily.cvd", b"local update")
        write(self.old, "app/guard376.sqlite3", b"local profile")
        self.before = digests(self.old)
        with ZipFile(self.folder / "patch.zip", "x") as archive, ZipFile(self.folder / "full.zip", "x") as full:
            self.files, self.bootstrap = portable.package(program.items(), base, archive, full)
        with ZipFile(self.folder / "patch.zip") as archive:
            archive.extractall(self.folder)
        self.replace("MANIFEST_HASH", portable.sha(self.bootstrap["manifest.json"]))

    def replace(self, field, value):
        change = patch.object(apply, field, value)
        change.start()
        self.addCleanup(change.stop)

    def test_manifest_and_installed_output(self):
        self.assertIn(apply.MANIFEST_HASH.encode(), self.bootstrap["apply.py"])
        self.assertEqual(self.files["ClamAV/bin/clamscan.exe"][0], "old")
        self.assertEqual(self.files["ClamAV/database/daily.cvd"][0], "new")
        self.assertEqual(apply.install(self.old, self.bundle), self.new)
        self.assertEqual(self.before, digests(self.old))
        self.assertEqual((self.new / apply.LINK).read_text(encoding="utf-8"), str(self.old / "demo"))
        found = digests(self.new)
        del found[apply.LINK]
        with ZipFile(self.folder / "full.zip") as full:
            expected = {name[len(portable.FOLDER):]: portable.sha(full.read(name)) for name in full.namelist()}
        self.assertEqual(found, expected)
        self.assertTrue(runpy.run_path(str(self.new / portable.VERIFIER))["verify"]()["ok"])
        with self.assertRaises(FileExistsError):
            apply.install(self.old, self.bundle)
        self.assertEqual(digests(self.old), self.before)

    def test_intermediate_project_and_models(self):
        project = self.folder / "Mango-37.7/demo"
        project.mkdir(parents=True)
        write(self.old, apply.LINK, str(project).encode())
        apply.install(self.old, self.bundle)
        self.assertEqual((self.new / apply.LINK).read_text(encoding="utf-8"), str(project))
        self.assertEqual(json.loads((self.new / apply.MODELS).read_text(encoding="utf-8")), [self.old.name])

    def test_manifest_must_match_installer(self):
        write(self.bundle, "manifest.json", self.bootstrap["manifest.json"] + b"\n")
        with self.assertRaisesRegex(ValueError, "описания обновления"):
            apply.install(self.old, self.bundle)
        self.assertFalse(self.new.exists())
        self.assertEqual(self.before, digests(self.old))

    def test_document_module_required_for_update(self):
        name = "app/documents381.js"
        self.assertIn(name, apply.REQUIRED)
        self.assertEqual(self.files[name][0], "new")
        (self.bundle / "payload" / name).unlink()
        with self.assertRaises(FileNotFoundError):
            apply.install(self.old, self.bundle)
        self.assertFalse(self.new.exists())
        self.assertEqual(self.before, digests(self.old))

    def test_unrecognised_base(self):
        write(self.old, apply.BASE_INDEX, b"partial index")
        with self.assertRaisesRegex(ValueError, "списка файлов"):
            apply.install(self.old, self.bundle)
        self.assertFalse(self.new.exists())

    def test_incomplete_file_leaves_no_partial_install(self):
        for path in (self.bundle / "payload" / portable.VERIFIER, self.old / "ClamAV/bin/clamscan.exe"):
            original = path.read_bytes()
            path.write_bytes(original[:-1])
            with self.assertRaisesRegex(ValueError, "Контрольная сумма"):
                apply.install(self.old, self.bundle)
            self.assertFalse(self.new.exists())
            self.assertFalse(list(self.folder.glob(".mango-381-*")))
            path.write_bytes(original)
            self.assertEqual(self.before, digests(self.old))

    def test_private_records_excluded(self):
        for name in ("demo/my-project.txt", "app/project373.txt", "GPU-Models/example.gguf",
                     "app/guard376.sqlite3", "app/vault378.sqlite3-shm", "app/desk378-board.json"):
            with self.assertRaises(ValueError):
                apply.check_release(name)


if __name__ == "__main__":
    unittest.main()
