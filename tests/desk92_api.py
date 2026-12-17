"""Java desk request validation & profile portability. No runtime downloads."""

import io, json, sys, tempfile, unittest, zipfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from fastapi.testclient import TestClient
import app


class JavaDesk(unittest.TestCase):
    base = "/agent/api/plugins/javadesk/"

    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        app.DB = Path(cls.tmp.name) / "empty.sqlite"
        cls.client = TestClient(app.app).__enter__()
        cls.client.headers["X-Mango"] = "1"

    @classmethod
    def tearDownClass(cls):
        cls.client.__exit__(None, None, None)
        cls.tmp.cleanup()

    def test_bounds(self):
        for d in [
            dict(op="check", source=""),
            dict(op="run", source="x"),
            dict(op="check", source="x" * 48001),
            dict(op="check", source="x", file="other.java"),
            dict(op="indent", source="x", column=2),
            dict(op="hover", source="x", line=1),
            dict(op="indent", source="\x00"),
        ]:
            self.assertIn(self.client.post(self.base + "edit", json=d).status_code, [400, 422])
        for d in [dict(gap=-1), dict(theme="other"), dict(clock=True, path="extra"), dict(position="right")]:
            self.assertIn(self.client.post(self.base + "profile", json=d).status_code, [400, 422])

    def test_profile(self):
        res = self.client.post(
            self.base + "profile",
            json=dict(theme="catppuccin", gap=22, position="bottom", layout="master", memory=False),
        )
        self.assertEqual(res.status_code, 200)
        with zipfile.ZipFile(io.BytesIO(res.content)) as z:
            self.assertIsNone(z.testzip())

            def read(n):
                return z.read("Mango-Java/" + n).decode()

            for n in ["editor", "desktop", "Main.java", "README.md", "install.py", "plugins.json"]:
                self.assertTrue(read(n))
            self.assertIn("layout = master", read("hyprland.conf"))
            self.assertIn("gaps_in = 22", read("hyprland.conf"))
            self.assertIn("catppuccin", read("init.lua"))
            self.assertEqual(json.loads(read("waybar/config.jsonc"))["modules-right"], ["cpu", "clock"])

    def test_disabled(self):
        self.assertEqual(self.client.post(self.base + "settings", json={"enabled": False}).status_code, 200)
        try:
            self.assertEqual(self.client.get(self.base + "status").status_code, 409)
            for name in ["sample", "profile", "close"]:
                self.assertEqual(self.client.post(self.base + name, json={}).status_code, 409)
        finally:
            self.client.post(self.base + "settings", json={"enabled": True})


if __name__ == "__main__":
    unittest.main()
