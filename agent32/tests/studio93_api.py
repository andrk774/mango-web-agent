"""Offline fixtures for Mango 9.3."""

import io, os, asyncio, subprocess, json, sys, zipfile, tempfile, unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from fastapi.testclient import TestClient
import app, studio93 as m, recent6


class Fixture:
    async def read(self, url, **kwargs):
        if "arxiv" in url:
            return {
                "body": b'<feed xmlns="http://www.w3.org/2005/Atom"><entry><id>http://arxiv.org/abs/0000.00001</id><published>2026-02-02T00:00:00Z</published><title>Learning</title></entry></feed>'
            }
        if "openalex" in url:
            return {
                "body": json.dumps(
                    {
                        "results": [
                            dict(publication_date="2026-02-02", id="https://openalex.org/W1", title="Article")
                        ]
                    }
                )
            }
        return {
            "body": json.dumps(
                [dict(published_at="2026-02-02T00:00:00Z", url="https://dev.to/a/1", title="Example")]
            )
        }


class Test93(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temp = tempfile.TemporaryDirectory()
        app.DB = Path(cls.temp.name) / "local.sqlite"
        cls.http = TestClient(app.app).__enter__()
        cls.http.headers["X-Mango"] = "1"

    @classmethod
    def tearDownClass(cls):
        cls.http.__exit__(None, None, None)
        cls.temp.cleanup()

    def test_formats(self):
        d = asyncio.run(
            recent6.report(
                Fixture(), recent6.Topic(topic="python", sources=["dev", "arxiv", "openalex"]), now=1770163200
            )
        )
        self.assertEqual(d["total"], 3, d)
        self.assertTrue(all(s["items"][0]["url"].startswith("https:") for s in d["sections"]))

    def test_intervals(self):
        self.assertEqual(m.plan([[1, 2], [3, 4]], 5), [[0, 1], [2, 3], [4, 5]])
        for cuts in (
            [[4, 1]],
            [[0, 6]],
            [[0, 5]],
            [[1, 2], [1.5, 4]],
            [[None, 2]],
            [[True, 4]],
            [[0, float("nan")]],
        ):
            with self.assertRaises(m.Problem):
                m.plan(cuts, 5)

    def test_video(self):
        src = Path(self.temp.name) / "sound.mp4"
        subprocess.run(
            [
                "ffmpeg",
                "-v",
                "error",
                "-f",
                "lavfi",
                "-i",
                "testsrc2=size=240x160:rate=25:duration=4",
                "-f",
                "lavfi",
                "-i",
                "sine=440:d=4,volume=enable='between(t,1,2.5)':volume=0",
                "-threads",
                "2",
                "-c:v",
                "libx264",
                "-c:a",
                "aac",
                str(src),
            ],
            check=True,
        )

        def req(kind, cutpoints):
            return self.http.post(
                "/agent/api/video/cut",
                files={"file": ("source.mp4", src.read_bytes())},
                data={"action": kind, "intervals": json.dumps(cutpoints)},
            )

        detected = req("analyze", []).json()
        self.assertEqual(len(detected["cuts"]), 1)
        self.assertAlmostEqual(detected["cuts"][0][0], 1.12, delta=0.05)
        self.assertEqual(req("mp4", [[0, 6]]).status_code, 400)
        result = req("mp4", [[0.25, 0.8], [1.1, 2.4], [3, 3.5]])
        self.assertEqual(result.status_code, 200)
        out = src.with_name("out.mp4")
        out.write_bytes(result.content)
        meta = m.media.probe(out)[1]
        self.assertTrue(meta["audio"])
        self.assertAlmostEqual(meta["duration"], 1.65, delta=0.15)
        with zipfile.ZipFile(io.BytesIO(req("project", [[1, 2]]).content)) as z:
            self.assertEqual(src.read_bytes(), z.read("Mango/source.mp4"))
            self.assertIn(b'data-duration="3.000"', z.read("Mango/index.html"))

    def test_shapes(self):
        sample = dict(shape="vase", size=2, depth=1.2, metal=0.4, rough=0.5, sides=16, color="#9376a2")
        for bad in [dict(shape="other"), dict(path="x"), dict(size=0), dict(color="#FFFF"), dict(sides=999)]:
            self.assertIn(
                self.http.post("/agent/api/plugins/sculpt/build", json={**sample, **bad}).status_code,
                [400, 422],
            )
        if not os.getenv("MANGO93_NO_SCULTA"):
            for name in m.Shape.model_fields["shape"].annotation.__args__:
                model = m.build(m.Shape(**{**sample, "shape": name}))
                self.assertGreater(model["triangles"], 0)
                self.assertGreater(min(model["size"]), 0)
                self.assertEqual(model["forma"]["format"], "forma/2")

    def test_widget(self):
        with zipfile.ZipFile(io.BytesIO(self.http.get("/agent/Mango-Widgets-debug.apk").content)) as z:
            self.assertIn("res/xml/widgets.xml", z.namelist())
            self.assertIsNone(z.testzip())
        self.http.post("/agent/api/plugins/widgets/settings", json=dict(enabled=False))
        self.assertEqual(self.http.get("/agent/Mango-Widgets-debug.apk").status_code, 409)


if __name__ == "__main__":
    unittest.main()
