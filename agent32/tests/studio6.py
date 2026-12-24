"""Offline fixtures for Mango diagnostics, topic search and Unity inventories."""

import asyncio
import io
import json
import os
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from fastapi.testclient import TestClient

import ai
import app
import diagnostics6
import mango_assets
import mango_doctor
import mango_unity
import recent6
from net import Problem


class Catalog(unittest.TestCase):
    base = "/agent/api/plugins/"

    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        app.DB = Path(cls.tmp.name) / "test.sqlite"
        cls.client = TestClient(app.app).__enter__()
        cls.client.headers["X-Mango"] = "1"

    @classmethod
    def tearDownClass(cls):
        cls.client.__exit__(None, None, None)
        cls.tmp.cleanup()

    def test_editor(self):
        res = self.client.get("/agent/desk6.html")
        csp = res.headers["Content-Security-Policy"]
        self.assertIn("connect-src 'none'", csp)
        self.assertNotIn("allow-same-origin", csp)
        self.assertNotIn("__MANGO_POLICY__", res.text)
        self.assertEqual(self.client.get("/agent/mango_doctor.py").status_code, 200)
        self.assertEqual(self.client.get("/agent/mango_assets.py").status_code, 200)

    def test_readiness(self):
        url = "/agent/api/ready"
        self.assertEqual(self.client.get(url).json(), {"mango": True})
        with patch.object(app, "db") as unavailable:
            unavailable.execute.side_effect = app.sqlite3.OperationalError("test unavailable")
            self.assertEqual(self.client.get(url).status_code, 503)
        self.assertEqual(self.client.get(url).status_code, 200)

    def test_disabled(self):
        for plugin, path, body in [
            ("diagnostics", "source", {"source": "x=3"}),
            ("recent", "search", {"topic": "Blender"}),
        ]:
            url = self.base + plugin + "/"
            self.client.post(url + "settings", json={"enabled": False}).raise_for_status()
            try:
                self.assertEqual(self.client.post(url + path, json=body).status_code, 409)
            finally:
                self.client.post(url + "settings", json={"enabled": True}).raise_for_status()

    def test_python_no_execution(self):
        text = "\ndef test(x):\n  if x:\n    return f(x)\n  return 0\nraise Exception('ignored')"
        res = self.client.post(self.base + "diagnostics/source", json={"source": text})
        self.assertEqual(res.status_code, 200, res.text[:120])
        result = res.json()["scopes"][1]
        self.assertEqual(result["line"], 2)
        self.assertEqual(result["calls"], [dict(line=4, name="f")])
        self.assertEqual(result["flow"][0]["yes"][0]["line"], 4)
        self.assertNotIn("ignored", res.text)

    def test_python_limits(self):
        for data in ["def", "a\0b", "a=1\n" * 2000, "+" * 120 + "1"]:
            with self.assertRaises(Problem):
                diagnostics6.source_map(data)
        self.assertEqual(
            self.client.post(self.base + "diagnostics/source", json={"source": "x" * 48001}).status_code,
            422,
        )

    def test_validation(self):
        for body in [
            dict(topic="  "),
            dict(topic="OK", days=31),
            dict(topic="OK", sources=["unknown"]),
            dict(topic="ok", sources=["hn", "hn"]),
        ]:
            self.assertEqual(self.client.post(self.base + "recent/search", json=body).status_code, 422)


class Local(unittest.TestCase):
    def test_devices(self):
        with patch("mango_doctor.shutil.which", return_value=None):
            self.assertEqual(mango_doctor.devices()["adb"], "missing")
        with patch("mango_doctor.shutil.which", return_value="/test/adb"), patch(
            "mango_doctor.subprocess.run"
        ) as run:
            run.return_value.stdout = "List of devices attached\n"
            data = mango_doctor.devices()
            self.assertEqual(data["adb"], "ok")
            self.assertEqual(sum(data["android"].values()), 0)
            run.return_value.stdout += (
                "private1 device usb:1-5 model:Private\n"
                "private2 unauthorized usb:2\nemulator-5554 device\n"
                "private3 offline\nprivate4 device transport_id:1\nprivate5 no permissions\n"
            )
            with patch.dict(os.environ, {"ADB_SERVER_SOCKET": "tcp:example.invalid:5555"}):
                data = mango_doctor.devices()
            args, kw = run.call_args
            self.assertEqual(args[0][1:], ["-H", "127.0.0.1", "-P", "5037", "devices", "-l"])
            self.assertNotIn("ADB_SERVER_SOCKET", kw["env"])
            self.assertEqual(data["android"], dict(usb=1, unconfirmed=1, emulator=1,
                                                   unauthorized=1, offline=1, other=1))
            self.assertNotIn("private", json.dumps(data).lower())
            run.return_value.stdout = "unexpected"
            self.assertEqual(mango_doctor.devices()["adb"], "error")
            run.side_effect = OSError()
            self.assertEqual(mango_doctor.devices()["adb"], "error")

    def test_compat(self):
        values = {
            "dotnet": "Microsoft.NETCore.App 8.0.10 [/private/path]",
            "nvidia-smi": "Card, 510.2, 321, 456, 88",
        }
        with patch.object(mango_doctor, "_output", lambda *args, **kw: values.get(args[0], "")):
            data = mango_doctor.snapshot()
        self.assertNotIn("/private", str(data))
        self.assertNotIn("hardware", data)
        self.assertEqual(data["gpus"][0]["util"], 88)
        self.assertEqual(data["runtimes"][0]["version"], "8.0.10")

    def test_offload(self):
        with patch.dict(os.environ, MANGO_GPU_LAYERS="12"):
            for enabled in (True, False):
                with patch("llama_cpp.llama_supports_gpu_offload", return_value=enabled):
                    self.assertEqual(ai.gpu_layers(), 12 if enabled else 0)

    def test_exported_project(self):
        b = mango_unity.prepare(mango_unity.Options(), [])
        with (
            zipfile.ZipFile(io.BytesIO(b.bytes("project"))) as z,
            zipfile.ZipFile(io.BytesIO(b.bytes("zip"))) as orig,
        ):
            for name in orig.namelist():
                self.assertEqual(z.read("ExportedProject/" + name), orig.read(name))
            self.assertIn("dependencies", json.loads(z.read("ExportedProject/Packages/manifest.json")))
            self.assertTrue(all(k.startswith("ExportedProject/") for k in z.namelist()))

    def test_package(self):
        report = mango_assets.inventory(app.ROOT / "examples/Mango-Unity-Demo.unitypackage")
        self.assertEqual(report["counts"], dict(Material=1, Model=1))
        self.assertEqual(report["duplicates"], [])

    def test_project(self):
        with tempfile.TemporaryDirectory() as loc:
            p = Path(loc) / "Assets"
            p.mkdir()
            for name in ("test.anim", "model.obj", "scene.unity"):
                (p / name).write_text("Example")
            for name in ("test.anim", "model.obj"):
                (p / (name + ".meta")).write_text("guid: " + "b" * 32)
            r = mango_assets.inventory(p.parent)
            self.assertEqual(r["missingMeta"], 1)
            self.assertEqual(r["duplicates"], ["b" * 32])
            self.assertEqual(r["counts"]["AnimationClip"], 1)


class Sources(unittest.TestCase):
    def test_rolling_range_ranking_and_failure(self):
        now = 1700000000

        class Feed:
            async def read(self, url, **kw):
                if "hn.algolia.com" in url:
                    data = dict(
                        hits=[
                            dict(objectID=str(i), title="Example", created_at_i=t, points=p)
                            for i, t, p in [
                                (1, now, 1),
                                (2, now - 86400, 5),
                                (3, now - 86401, 50),
                                (4, now + 1, 60),
                                (2, now, 5),
                            ]
                        ]
                    )
                elif "github.com" in url:
                    raise Problem("HTTP 403")
                else:
                    data = dict(items=[])
                return dict(body=json.dumps(data))

        x = asyncio.run(
            recent6.report(
                Feed(), recent6.Topic(topic="Mango", days=1, sources=["hn", "github", "stack"]), now
            )
        )
        self.assertEqual(x["total"], 2)
        self.assertEqual(x["sections"][0]["items"][0]["score"], 5)
        self.assertEqual(x["sections"][1]["error"], "HTTP 403")
        self.assertEqual(x["sections"][2]["error"], "")

    def test_comments_and_markets(self):
        now = 1700000000

        class Feed:
            async def read(self, url, **kw):
                if "reddit.com/search" in url:
                    data = dict(
                        data=dict(
                            children=[
                                dict(
                                    data=dict(
                                        id="abc",
                                        created_utc=now,
                                        title="Example",
                                        score=3,
                                        num_comments=1,
                                    )
                                )
                            ]
                        )
                    )
                elif "reddit.com/comments" in url:
                    data = [
                        {},
                        dict(
                            data=dict(
                                children=[
                                    dict(kind="t1", data=dict(body="Test", score=51, created_utc=now))
                                ]
                            )
                        ),
                    ]
                else:
                    data = dict(
                        events=[
                            dict(
                                slug="demo",
                                markets=[
                                    dict(
                                        slug="demo",
                                        active=True,
                                        createdAt=now,
                                        question="Test",
                                        outcomes='["Yes","No"]',
                                        outcomePrices='["0.3","0.7"]',
                                    )
                                ],
                            )
                        ]
                    )
                return dict(body=json.dumps(data))

        r = asyncio.run(
            recent6.report(Feed(), recent6.Topic(topic="Mango", sources=["reddit", "market"]), now)
        )
        self.assertEqual(r["sections"][0]["items"][0]["quotes"][0]["score"], 51)
        self.assertEqual(r["sections"][1]["items"][0]["text"], "Yes · 30.0%")


if __name__ == "__main__":
    unittest.main()
