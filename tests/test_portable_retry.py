"""Offline release checks. No Windows binaries or project data required."""
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch
from zipfile import ZipFile

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "workshop-37.1"))
from tools.update375 import portable


def git_archive(*args, stdout, **kwargs):
    with ZipFile(stdout, "w") as tree:
        tree.writestr("app/first.txt", b"first")
        tree.writestr("app/last.txt", b"last")


def update(root, output):
    with ZipFile(output, "x") as archive:
        archive.write(root / "app/last.txt", "last.txt")


class PortableRetry(unittest.TestCase):
    def test_retry_after_partial_build(self):
        with tempfile.TemporaryDirectory() as directory, \
             patch.object(subprocess, "run", git_archive), \
             patch.object(portable, "build", update):
            out = Path(directory)
            name = f"Mango-{portable.VERSION}"
            original = portable.check_path

            def interrupt(path):
                if path == "app/last.txt":
                    raise KeyboardInterrupt()
                original(path)

            with patch.object(portable, "check_path", interrupt):
                with self.assertRaises(KeyboardInterrupt):
                    portable.release(out)
            self.assertEqual(list(out.iterdir()), [])

            def failed_update(root, output):
                update(root, output)
                raise OSError("disk full")

            with patch.object(portable, "build", failed_update):
                with self.assertRaises(OSError):
                    portable.release(out)
            self.assertEqual(list(out.iterdir()), [])

            portable.release(out)
            with ZipFile(out / f"{name}-Windows-x64.zip") as release:
                self.assertEqual(release.read(f"{name}/app/last.txt"), b"last")
            with ZipFile(out / f"{name}-Update.zip") as bundle:
                self.assertEqual(bundle.read("last.txt"), b"last")
            self.assertEqual((out / name / "app/first.txt").read_bytes(), b"first")

    def test_never_overwrite_existing_archive(self):
        with tempfile.TemporaryDirectory() as directory, \
             patch.object(subprocess, "run", git_archive), \
             patch.object(portable, "build", update):
            out = Path(directory)
            saved = out / f"Mango-{portable.VERSION}-Windows-x64.zip"
            saved.write_bytes(b"previous")
            with self.assertRaises(FileExistsError):
                portable.release(out)
            self.assertEqual(list(out.iterdir()), [saved])
            self.assertEqual(saved.read_bytes(), b"previous")


if __name__ == "__main__":
    unittest.main()
