"""Regression checks on small temporary program directories, independent of a release archive."""
import hashlib
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "app"))
import integrity3811 as integrity


class InstalledProgram(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        self.files = sorted(integrity.REQUIRED | integrity.LAUNCH |
                            {"ClamAV/bin/clamscan.exe", "winrust/check.exe", "runtime-win64/lib/test.py"})
        rows = []
        for name in self.files + ["demo/index.html", "GPU-Models/README.txt", "ClamAV/database/daily.cvd"]:
            data = name.encode()
            path = self.root / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data)
            rows.append(hashlib.sha256(data).hexdigest() + "  " + name + "\n")
        self.index = self.root / integrity.INDEX
        self.index.write_bytes("".join(rows).encode())
        self.pin = hashlib.sha256("".join(row for row in rows
                                          if not row.endswith("  " + integrity.SELF + "\n")).encode()).hexdigest()

    def test_immutable_files_only(self):
        (self.root / "demo/index.html").write_text("project", encoding="utf-8")
        (self.root / "GPU-Models/README.txt").unlink()
        (self.root / "ClamAV/database/daily.cvd").write_bytes(b"database update")
        status = integrity._verify(self.root, self.pin)
        self.assertTrue(status["available"] and status["ok"])
        self.assertEqual(status["checked"], len(self.files))
        self.assertEqual(status["missing"] + status["changed"], 0)

    def test_missing_and_changed(self):
        (self.root / "app/server.py").unlink()
        (self.root / integrity.SELF).write_bytes(b"changed")
        (self.root / "runtime-win64/python.exe").write_bytes(b"changed")
        status = integrity._verify(self.root, self.pin)
        self.assertFalse(status["ok"])
        self.assertEqual((status["missing"], status["changed"]), (1, 2))
        self.assertNotIn(str(self.root), status["detail"])

    def test_damaged_index_stops_before_file_reads(self):
        self.index.write_bytes(self.index.read_bytes().replace(b"app/server.py", b"app/service.py"))
        for present in (True, False):
            if not present:
                self.index.unlink()
            result = integrity._verify(self.root, self.pin)
            self.assertEqual((result["ok"], result["available"], result["checked"]), (False, True, 0))

    def test_document_module_matches_this_release(self):
        module = self.root / "app/documents381.js"
        module.write_bytes(b"previous document module")
        result = integrity._verify(self.root, self.pin)
        self.assertEqual((result["ok"], result["missing"], result["changed"]), (False, 0, 1))
        module.unlink()
        result = integrity._verify(self.root, self.pin)
        self.assertEqual((result["ok"], result["missing"], result["changed"]), (False, 1, 0))

    def test_unstamped_checkout(self):
        result = integrity._verify(self.root, "@MANGO3811-INDEX@")
        self.assertFalse(result["available"] or result["ok"] or result["checked"])

    def test_skip_linked_folder(self):
        path = self.root / "app"
        moved = path.rename(self.root / "moved")
        try:
            path.symlink_to(moved, target_is_directory=True)
        except (OSError, NotImplementedError):
            self.skipTest("Cannot create a link in this environment")
        result = integrity._verify(self.root, self.pin)
        self.assertEqual(result["changed"], sum(name.startswith("app/") for name in self.files))
        self.assertFalse(result["ok"])


if __name__ == "__main__":
    unittest.main()
