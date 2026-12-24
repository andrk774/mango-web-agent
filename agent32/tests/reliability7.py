"""Regression checks run on their own temporary database."""

import asyncio
import io
import json
import sys
import tempfile
import time
import unittest
import zipfile
from pathlib import Path
from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient
from openpyxl import load_workbook

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import app as a
import recent6
from net import Problem


class Reliability(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.enterContext(patch.object(a, "DB", Path(folder.name) / "test.db"))
        self.c = self.enterContext(TestClient(a.app))
        self.c.headers.update({"X-Mango": "1"})
        self.root = "/agent/api/"

    def api(self, path, body=None):
        r = self.c.request("GET" if body is None else "POST", self.root + path, json=body)
        r.raise_for_status()
        return r.json()

    def wait(self, j):
        for _ in range(200):
            job = self.api("jobs/" + j["id"])
            if job["state"] not in ("queued", "running"):
                return job
            time.sleep(0.02)
        self.fail("job did not finish")

    def test_replacement(self):
        urls = [f"https://example.org/post{i}" for i in range(3)]
        bad = set()

        async def source(url, c):
            if url in bad:
                raise Problem("Unavailable")
            return dict(url=url, title=url[-5:], description="", text="", published="", heading="", fields={})

        with patch("atlas.fetch", source):
            spec = dict(name="QA", columns=[dict(name="Key", selector="@title", is_primary_key=True)])
            first = self.wait(self.api("datasets", dict(spec=spec, urls=urls, target_rows=3)))
            base = "datasets/" + first["config"]["dataset_id"]
            count = lambda: self.api(base + "/rows")["total"]
            self.assertEqual(count(), 3)

            def reset():
                return self.wait(self.api(base + "/populate", dict(target_rows=3, reset=True)))

            bad.update(urls)
            self.assertEqual(reset()["state"], "error")
            self.assertEqual(count(), 3)
            bad.remove(urls[0])
            trial = reset()
            self.assertEqual(trial["result"]["preview"]["removed"], 2)
            self.assertEqual(count(), 3)

            def decide(action, token):
                return self.api(base + "/decision", dict(action=action, token=token))

            decide("reject", trial["id"])
            self.assertEqual(count(), 3)
            trial2 = reset()
            response = self.c.post(
                self.root + base + "/decision", json=dict(action="accept", token=trial["id"])
            )
            self.assertEqual(response.status_code, 400)
            d = decide("accept", trial2["id"])
            self.assertEqual(count(), 1)
            decide("rollback", d["rollback"]["token"])
            self.assertEqual(count(), 3)
            bad.clear()
            self.wait(self.api(base + "/populate", dict(target_rows=2, reset=True, preview=True)))
            self.assertEqual(self.api(base)["status"], "review")
            self.assertEqual(count(), 3)

    def test_differences(self):
        def check():
            a.save("monitor", dict(id="test", active=False))
            for old, new in [("a\n" * 1200 + "x", "a\n" * 1200 + "y"), ("x", "x\n")]:
                a.diff_monitor("test", dict(docs=[dict(text=old)]))
                result = dict(docs=[dict(text=new)])
                a.diff_monitor("test", result)
                self.assertIn("1201" if len(old) > 1 else "строке 1", result["difference"])

        self.c.portal.call(check)

    def test_storage(self):
        with patch("extensions.shutil.disk_usage") as disk:
            disk.return_value.free = 250 * 1024**2
            r = self.c.post(self.root + "files", files={"file": ("test.txt", b"mango")})
            self.assertEqual(r.status_code, 400)
            self.assertIn("256", r.json()["detail"])
            self.assertEqual(self.api("health-panel")["files"], 0)

    def test_trial_restore(self):
        file = self.c.post(self.root + "files", files={"file": ("test.txt", b"OK")}).json()

        def seed():
            a.save("job", dict(id="test", state="done", created=a.now()), {"text": "done"})
            a.db.execute("INSERT INTO captures VALUES(?,?,?,?,?)", ("test", 1, "{}", b"image", "<p>QA</p>"))

        self.c.portal.call(seed)
        for option in ("true", "false"):
            r = self.c.get(self.root + "backup?captures=" + option)
            r.raise_for_status()
            with zipfile.ZipFile(io.BytesIO(r.content)) as z:
                index = json.loads(z.read("inventory.json"))
                self.assertEqual(index["omittedSteps"], int(option == "false"))
                self.assertEqual(z.read("files/" + file["id"] + "/test.txt"), b"OK")
                self.assertEqual("captures/test/1.jpg" in z.namelist(), option == "true")
                if option == "true":
                    self.assertEqual(z.read("captures/test/1.jpg"), b"image")

    def test_decimal(self):
        literal = "999999999999.123456"
        for fmt in ["csv", "xlsx"]:
            r = self.c.post(
                self.root + "plugins/sheets/export", json=dict(fmt=fmt, title="T", text="value\n" + literal)
            )
            raw = r.content
            self.assertEqual(
                raw.decode("utf-8-sig").splitlines()[1]
                if fmt == "csv"
                else load_workbook(io.BytesIO(raw)).active["A2"].value,
                literal,
            )

    def test_retries_only_transient(self):
        calls = []

        async def fake(net, key, *args):
            calls.append(key)
            if key == "hn" and calls.count(key) == 1:
                raise TimeoutError()
            if key == "reddit":
                raise Problem("HTTP 403")
            return []

        with patch("recent6._source", fake):
            r = asyncio.run(recent6.report(None, recent6.Topic(topic="Mango")))
        self.assertEqual(sorted(calls), ["github", "hn", "hn", "reddit"])
        self.assertEqual(r["total"], 0)

    def test_code_context(self):
        mock = AsyncMock(return_value="```python\nreturn a + b\n```")
        with patch.object(a.ai, "ask", mock):
            result = self.api(
                "plugins/developer/complete",
                dict(
                    file="a.py",
                    prefix="def add(a,b):\n    return a + ",
                    suffix="\npass",
                    related="helper.py\nvalue=3",
                ),
            )
        self.assertEqual(result["suggestion"], "b")
        self.assertIn("helper.py", mock.call_args.args[1])
        self.assertIn("<CURSOR>\npass", mock.call_args.args[1])
        self.assertTrue(mock.call_args.kwargs["code"])


if __name__ == "__main__":
    unittest.main()
