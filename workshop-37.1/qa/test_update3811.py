"""Offline update regressions with synthetic program data. Run with python -B qa/test_update3811.py."""
from io import BytesIO
import json
from pathlib import Path
import runpy
import sys
import tempfile
import unittest
from types import SimpleNamespace
from unittest.mock import patch
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from tools.update3811 import apply, portable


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
        self.old = self.folder / "Моя установка 38.1"
        self.new = self.folder / "Mango-38.1.1"
        self.bundle = self.folder / portable.PREFIX
        program = {name: name.encode() for name in sorted(apply.REQUIRED | apply.SEEDS) if name != apply.INDEX}
        verifier = ROOT / portable.VERIFIER
        pin = runpy.run_path(str(verifier))["INDEX_PIN"].encode("ascii")
        program[portable.VERIFIER] = verifier.read_bytes().replace(pin, b"@MANGO3811-INDEX@")
        for name in portable.INSTALLER:
            program["tools/update3811/" + name] = (portable.HERE / name).read_bytes()
        self.replace("ENGINE", {name: portable.sha(program[name]) for name in apply.ENGINE})
        base = {name: portable.sha(data) for name, data in program.items()
                if not name.startswith("tools/update3811/") and "381" not in name and "38.1.1" not in name}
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

    def test_builder_reuses_only_identical_files_from_all_three_indices(self):
        def archive(path, rows, pin):
            raw = apply.release_index({k: ("old", v) for k, v in rows.items()})
            self.replace(pin, portable.sha(raw))
            if not path:
                return
            out = BytesIO()
            with ZipFile(out, "w") as z:
                z.writestr(path, raw)
            return out.getvalue()

        base = {"same": "a" * 64, "changed": "b" * 64, "reverted": "c" * 64}
        first = dict(base, changed="d" * 64)
        updates = {"changed": base["changed"], "reverted": "e" * 64}
        files = [
            archive("Mango-38.1-Update/payload/" + apply.BASE_INDEX, base, "BASE_HASH"),
            archive(portable.PREFIX + "payload/" + apply.INDEX, first, "ORIGINAL_HASH"),
        ]
        archive("", first | updates, "R2_HASH")
        with patch.object(portable, "git", side_effect=files * 2), patch.object(portable, "R2_CHANGES", updates):
            self.assertEqual(portable.shared_baseline("test"), {"same": "a" * 64})
            updates.clear()
            with self.assertRaisesRegex(ValueError, "списка файлов"):
                portable.shared_baseline("test")

    def prior_revision(self, revision):
        """Keep this fixture small but distinguish its two source release indices."""
        apply.install(self.old, self.bundle)
        index = (self.new / apply.INDEX).read_bytes()
        index += f"{'1' * 64}  qa/{revision}.py\n".encode()
        write(self.new, apply.INDEX, index)
        self.replace(revision, portable.sha(index))
        return self.folder / "Mango-38.1.1-r3"

    def test_original_3811_preserves_model_chain_and_does_not_overwrite(self):
        project = self.folder / "Mango-37.9/demo"
        write(project, "notes.txt", b"my notes")
        write(self.old, apply.LINK, str(project).encode())
        target = self.prior_revision("ORIGINAL_HASH")
        write(self.new, "GPU-Models/second.gguf", b"another local model")
        before = digests(self.folder)
        self.assertEqual(apply.install(self.new, self.bundle), target)
        self.assertEqual((target / apply.LINK).read_text(encoding="utf-8"), str(project))
        self.assertEqual(json.loads((target / apply.MODELS).read_text(encoding="utf-8")),
                         [self.new.name, self.old.name])
        self.assertFalse((target / "GPU-Models/second.gguf").exists())
        unchanged = {k: v for k, v in digests(self.folder).items() if not k.startswith(target.name + "/")}
        self.assertEqual(unchanged, before)
        with self.assertRaises(FileExistsError):
            apply.install(self.new, self.bundle)
        with self.assertRaisesRegex(ValueError, "уже установлена"):
            apply.install(target, self.bundle)

    def test_r2_with_renamed_folder_keeps_project_and_verified_databases(self):
        target = self.prior_revision("R2_HASH")
        renamed = self.new.rename(self.folder / "Установка с другим именем")
        main = self.cvd("main", apply.MINIMUM["main"])
        daily = self.cvd("daily", apply.MINIMUM["daily"] + 1)
        self.replace("MAIN", {"ClamAV/database/" + k: portable.sha(v) for k, v in main.items()})
        for name, value in {**main, **daily}.items():
            write(renamed, "ClamAV/database/" + name, value)
        before = digests(renamed)
        with patch.object(apply, "scanner_accepts", return_value=True) as validator:
            self.assertEqual(apply.install(renamed, self.bundle), target)
            validator.assert_called_once()
        self.assertEqual((target / apply.LINK).read_text(encoding="utf-8"), str(self.old / "demo"))
        self.assertEqual(json.loads((target / apply.MODELS).read_text(encoding="utf-8")), [renamed.name])
        for name, value in {**main, **daily}.items():
            self.assertEqual((target / "ClamAV/database" / name).read_bytes(), value)
        self.assertEqual(before, digests(renamed))

    def test_reject_unknown_or_ambiguous_revision(self):
        target = self.prior_revision("R2_HASH")
        write(self.new, apply.INDEX, b"broken")
        with self.assertRaisesRegex(ValueError, "списка файлов"):
            apply.install(self.new, self.bundle)
        write(self.new, apply.BASE_INDEX, (self.old / apply.BASE_INDEX).read_bytes())
        with self.assertRaisesRegex(ValueError, "версии"):
            apply.install(self.new, self.bundle)
        self.assertFalse(target.exists())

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
            self.assertFalse(list(self.folder.glob(".mango-3811-*")))
            path.write_bytes(original)
            self.assertEqual(self.before, digests(self.old))

    def test_updates_from_linked_project_without_sample(self):
        project = self.folder / "Mango-37.9/demo"
        project.mkdir(parents=True)
        write(self.old, apply.LINK, str(project).encode())
        (self.old / "demo").rename(self.old / "saved")
        before = digests(self.old)
        apply.install(self.old, self.bundle)
        self.assertEqual((self.new / apply.LINK).read_text(encoding="utf-8"), str(project))
        self.assertEqual(before, digests(self.old))

    def test_optional_full_and_sidecar(self):
        main = self.cvd("main", apply.MINIMUM["main"])
        self.replace("MAIN", {"ClamAV/database/" + k: portable.sha(v) for k, v in main.items()})
        write(self.folder, portable.PATCH, (self.folder / "patch.zip").read_bytes())
        write(self.folder, portable.PORTABLE, (self.folder / "full.zip").read_bytes())
        inputs = self.folder / "db"
        for name, value in main.items():
            write(inputs, name, value)
        portable.append_main(self.folder, inputs, True)
        with ZipFile(self.folder / portable.COMBINED) as combined, ZipFile(self.folder / portable.MAIN) as extra:
            with ZipFile(self.folder / portable.PATCH) as patch:
                expected = {n: patch.read(n) for n in patch.namelist()}
            expected.update({n: extra.read(n) for n in extra.namelist()})
            self.assertEqual(expected, {n: combined.read(n) for n in combined.namelist()})
            extra.extractall(self.folder)
        apply.install(self.old, self.bundle)
        for name, value in main.items():
            self.assertEqual((self.new / "ClamAV/database" / name).read_bytes(), value)
        self.assertEqual(self.before, digests(self.old))

    @staticmethod
    def cvd(key, version):
        return {key + ".cvd": f"ClamAV-VDB:date:{version}:10:2:hash:sign:user:1797143192".encode().ljust(512),
                f"{key}-{version}.cvd.sign": b"test signature"}

    def test_old_main_kept_without_sidecar(self):
        main = self.cvd("main", apply.MINIMUM["main"])
        self.replace("MAIN", {"ClamAV/database/" + k: portable.sha(v) for k, v in main.items()})
        for name, value in main.items():
            write(self.old, "ClamAV/database/" + name, value)
        before = digests(self.old)
        apply.install(self.old, self.bundle)
        for name, value in main.items():
            self.assertEqual((self.new / "ClamAV/database" / name).read_bytes(), value)
        self.assertEqual(before, digests(self.old))

    def test_bad_sidecar_aborts_without_installing(self):
        write(self.bundle, "optional/ClamAV/database/main.cvd", b"broken")
        with self.assertRaisesRegex(ValueError, "Контрольная сумма"):
            apply.install(self.old, self.bundle)
        self.assertFalse(self.new.exists())
        self.assertFalse(list(self.folder.glob(".mango-3811-*")))
        self.assertEqual(self.before, digests(self.old))

    def test_database_probe_distinguishes_errors_from_folder_names(self):
        ok = b"C:\\Error logs\\probe\\sample.txt: OK\r\n"
        with patch.object(apply, "os", SimpleNamespace(name="nt", environ={})), \
                patch.object(apply.subprocess, "CREATE_NO_WINDOW", 0, create=True), \
                patch.object(apply.subprocess, "run") as run:
            for code, text, expected in [
                    (0, ok, True), (0, b"sample.txt: OK\n", True), (2, ok, False),
                    (0, b"ERROR: signature check failed\n" + ok, False),
                    (0, b"LibClamAV Error: " + ok, False),
                    (0, b"other-sample.txt: OK\n", False)]:
                with self.subTest(code=code, text=text):
                    run.return_value = SimpleNamespace(returncode=code, stdout=text)
                    self.assertEqual(apply.scanner_accepts(self.new, self.folder), expected)

    def test_prior_database_isolated_and_verified(self):
        revision = apply.MINIMUM["daily"] + 1
        previous = self.cvd("daily", revision)
        for name, value in previous.items():
            write(self.old, "ClamAV/database/" + name, value)
        write(self.old, "ClamAV/database/unrelated.log", b"not shipped")
        before = digests(self.old)

        def accept(stage, scratch):
            self.assertEqual(digests(scratch / "db"), {k: portable.sha(v) for k, v in previous.items()})
            self.assertEqual((stage / "ClamAV/bin/clamscan.exe").read_bytes(), b"ClamAV/bin/clamscan.exe")
            return True

        with patch.object(apply, "scanner_accepts", side_effect=accept) as validator:
            apply.install(self.old, self.bundle)
            validator.assert_called_once()
        db = self.new / "ClamAV/database"
        self.assertFalse((db / "unrelated.log").exists())
        self.assertFalse((db / f"daily-{apply.MINIMUM['daily']}.cvd.sign").exists())
        for name, value in previous.items():
            self.assertEqual((db / name).read_bytes(), value)
        self.assertEqual(before, digests(self.old))

    def test_unverified_newer_database_never_replaces_bundle(self):
        for name, value in self.cvd("daily", apply.MINIMUM["daily"] + 1).items():
            write(self.old, "ClamAV/database/" + name, value)
        before = digests(self.old)
        with patch.object(apply, "scanner_accepts", return_value=False) as validator:
            apply.install(self.old, self.bundle)
            validator.assert_called_once()
        entries = {k: v for k, v in digests(self.new).items() if k.startswith("ClamAV/database/")}
        self.assertEqual(entries, {k: v for k, v in apply.ENGINE.items() if k.startswith("ClamAV/database/")})
        self.assertEqual(before, digests(self.old))

    def test_private_records_excluded(self):
        for name in ("demo/my-project.txt", "app/project373.txt", "GPU-Models/example.gguf",
                     "app/guard376.sqlite3", "app/vault378.sqlite3-shm", "app/desk378-board.json"):
            with self.assertRaises(ValueError):
                apply.check_release(name)


if __name__ == "__main__":
    unittest.main()
