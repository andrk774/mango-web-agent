"""Mango 9.1 HTTP contracts, offline asset integrity and copy verification."""

import io, sys, tempfile, unittest, zipfile
from pathlib import Path
from unittest.mock import patch, AsyncMock

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from fastapi.testclient import TestClient
import app, android91, localbox91, suite9


class Mobile(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        app.DB = Path(temp.name) / "mango.sqlite"
        self.http = self.enterContext(TestClient(app.app))
        self.http.headers["X-Mango"] = "1"
        self.base = "/agent/api/plugins/"

    def test_apk(self):
        response = self.http.get("/agent/Mango-Offline-debug.apk")
        self.assertEqual(response.status_code, 200)
        with zipfile.ZipFile(io.BytesIO(response.content)) as apk:
            self.assertIsNone(apk.testzip())
            self.assertEqual(apk.read("assets/index.html").decode(), android91.offline_html())
            self.assertTrue(apk.read("classes.dex").startswith(b"dex\n"))
            self.assertFalse(any(f.endswith((".jks", ".p12")) for f in apk.namelist()))

    def test_builder(self):
        url = self.base + "builder/apk"
        data = dict(package="org.mango.sample", text="OK", name="Test", color="#abcd12")
        with patch("android91.build", new_callable=AsyncMock, return_value=b"example") as build:
            self.assertEqual(self.http.post(url, json=dict(data, command="help")).status_code, 422)
            self.assertEqual(self.http.post(url, json=dict(data, package="bad.java/class")).status_code, 422)
            self.assertEqual(self.http.post(url, json=dict(data, package="org.class")).status_code, 400)
            self.assertEqual(self.http.post(url, json=dict(data, text="  ")).status_code, 400)
            build.assert_not_called()
            r = self.http.post(url, json=data)
            self.assertEqual(r.status_code, 200)
            self.assertEqual(r.headers["X-Mango-APK-SHA256"], suite9.hashlib.sha256(r.content).hexdigest())
            build.assert_awaited_once()

    def test_copy_integrity(self):
        folder = app.DB.parent / "box91"
        folder.mkdir(mode=0o700)
        (folder / "enabled").write_text("test")
        with (
            patch.object(localbox91, "box", localbox91.LocalBox(folder)),
            patch.dict(suite9.os.environ, MANGO_CLOUDBOX_DAV=""),
            patch("workspace6.remote", new_callable=AsyncMock) as fetch,
        ):
            f = self.http.post(
                self.base + "office/export", json=dict(title="Doc", text="hello", fmt="md", store=True)
            ).json()
            item = self.http.post(self.base + "sync/plan", json={"files": [f["id"]]}).json()
            self.http.post(
                self.base + "sync/send", json={"ticket": item["ticket"], "approved": True}
            ).raise_for_status()
            index = self.base + "sync/copies"
            row = self.http.get(index).json()[0]
            fetch.return_value = b"wrong"
            self.assertEqual(self.http.get(index + "/" + row["id"]).status_code, 400)
            fetch.return_value = b"hello"
            self.assertEqual(self.http.get(index + "/" + row["id"]).content, b"hello")
            (folder / "enabled").write_text("other")
            self.assertEqual(self.http.get(index).json(), [])
            self.assertEqual(self.http.get(index + "/" + row["id"]).status_code, 400)


if __name__ == "__main__":
    unittest.main()
