"""Isolated Unity archive and API tests. Unity Editor is not required."""

import io
import json
import os
import sys
import tarfile
import tempfile
import unittest
import zipfile
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from fastapi.testclient import TestClient

import app
import mango_unity as unity
from net import Problem


def zip_input(entries):
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w") as archive:
        for name, data in entries:
            archive.writestr(name, data)
    return [("input.zip", buffer.getvalue())]


class Assets(unittest.TestCase):
    def setUp(self):
        self.png = (app.ROOT / "public/icon-192.png").read_bytes()
        self.files = unity.Options(source="files", folder="Example")

    def test_demo(self):
        bundle = unity.prepare(unity.Options(), [])
        data = bundle.bytes("unitypackage")
        self.assertEqual(data, (app.ROOT / "examples/Mango-Unity-Demo.unitypackage").read_bytes())
        with tarfile.open(fileobj=io.BytesIO(data)) as z:
            for path, raw, meta in bundle.members():
                key = unity.guid(path) + "/"
                self.assertEqual(z.extractfile(key + "pathname").read().decode(), path)
                self.assertEqual(z.extractfile(key + "asset.meta").read(), meta)
                if raw is not None:
                    self.assertEqual(z.extractfile(key + "asset").read(), raw)
                else:
                    self.assertNotIn(key + "asset", z.getnames())
            self.assertFalse(any(".cs" in name for name in bundle.files))

    def test_editor(self):
        bundle = unity.editor_bundle()
        self.assertEqual(
            bundle.bytes("unitypackage"),
            (app.ROOT / "examples/Mango-Unity-Editor.unitypackage").read_bytes(),
        )
        self.assertEqual(
            (app.ROOT / "unity/Editor/MangoUnity.cs.meta").read_bytes(),
            unity.meta("Assets/MangoUnity/Editor/MangoUnity.cs", unity.Options()),
        )
        self.assertEqual(
            json.loads((app.ROOT / "unity/Editor/Mango.WebAgent.Editor.asmdef").read_text())[
                "includePlatforms"
            ],
            ["Editor"],
        )

    def test_mesh(self):
        items = [("Assets/Item/" + name, raw) for name, raw in unity.demo()]
        items.append(("Assets/Item/Crystal.obj.meta", b"old"))
        items.append(("README.txt", b"doc"))
        bundle = unity.prepare(self.files, zip_input(items))
        self.assertEqual(bundle.report["ignored"], 2)
        self.assertEqual(8, sum(f.get("triangles", 0) for f in bundle.report["assets"]))
        with zipfile.ZipFile(io.BytesIO(bundle.bytes("zip"))) as z:
            self.assertIn("Assets/MangoImports/Example/Item/Crystal.obj", z.namelist())
            self.assertNotIn("README.txt", z.namelist())

    def test_sprite(self):
        options = unity.Options(source="files", texture="sprite", size=1024)
        bundle = unity.prepare(options, [("sprite.png", self.png)])
        self.assertEqual(192, bundle.report["assets"][0]["width"])
        with zipfile.ZipFile(io.BytesIO(bundle.bytes("zip"))) as z:
            path = bundle.report["assets"][0]["path"]
            self.assertEqual(z.read(path), self.png)
            metadata = z.read(path + ".meta")
            for field in [b"enableMipMap: 0", b"textureType: 8", b"maxTextureSize: 1024", b"wrapU: 1"]:
                self.assertIn(field, metadata)

    def test_profiles_and_scale(self):
        color = unity.meta("Blue.png", self.files)
        normal = unity.meta("Blue.png", unity.Options(texture="normal"))
        self.assertEqual(color.splitlines()[1], normal.splitlines()[1])
        self.assertIn(b"sRGBTexture: 0", normal)
        self.assertIn(b"textureType: 1", normal)
        self.assertIn(b"globalScale: 0.01", unity.meta("A.obj", unity.Options(scale=0.01)))

    def test_dependencies(self):
        objs = unity.demo()
        self.assertRaisesRegex(Problem, "Crystal.mtl", unity.prepare, self.files, objs[:1])
        objs[1] = (objs[1][0], objs[1][1] + b"map_Kd Blue.png\n")
        self.assertRaisesRegex(Problem, "Blue.png", unity.prepare, self.files, objs)
        result = unity.prepare(self.files, objs + [("Blue.png", self.png)])
        self.assertEqual(len(result.files), 3)

    def test_invalid_mesh(self):
        for extra in [
            b"f 0 1 2",
            b"f 1 2 10",
            b"f -99 1 2",
            b"v 0 nan 0",
            b"f 1/1 2/1 3/1",
            b"usemtl Unknown",
            b"\xff",
        ]:
            obj, mtl = unity.demo()
            self.assertRaises(
                Problem, unity.prepare, self.files, [(obj[0], obj[1] + extra + b"\n"), mtl]
            )

    def test_invalid_archive(self):
        for path in ("../x.png", "CON.png", "a/A.cs", "/absolute.png", "nested.zip"):
            self.assertRaises(Problem, unity.prepare, self.files, zip_input([(path, self.png)]))
        self.assertRaises(Problem, unity.prepare, self.files, [("broken.zip", b"broken")])
        self.assertRaises(Problem, unity.prepare, self.files, [("broken.png", b"blank")])
        self.assertRaises(Problem, unity.prepare, self.files, [("a.png", self.png), ("A.png", self.png)])

    def test_samples(self):
        with patch.dict(os.environ, {"MANGO_UNITY_SAMPLES": ""}):
            self.assertEqual(unity.samples(), {})
            self.assertRaises(Problem, unity.prepare, unity.Options(source="forma"), [])


class API(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.old = app.DB
        self.addCleanup(setattr, app, "DB", self.old)
        app.DB = Path(temp.name) / "mango.sqlite"
        self.client = self.enterContext(TestClient(app.app))
        self.client.headers["X-Mango"] = "1"
        self.base = "/agent/api/plugins/unity"

    def test_enabled(self):
        self.assertEqual(self.client.get(self.base + "/sources").status_code, 200)
        self.assertEqual(
            self.client.post(self.base + "/settings", json={"enabled": False}).status_code, 200
        )
        self.assertEqual(self.client.get(self.base + "/sources").status_code, 409)
        self.assertEqual(
            self.client.post(self.base + "/export/report", data={"options": "{}"}).status_code, 409
        )
        self.assertEqual(self.client.get("/agent/Mango-Unity-Editor.unitypackage").status_code, 409)

    def test_upload_no_persistence(self):
        response = self.client.post(
            self.base + "/export/report",
            data={"options": '{"source":"files"}'},
            files=[("files", item) for item in unity.demo()],
        )
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(len(response.json()["assets"]), 2)
        self.assertEqual(self.client.get("/agent/api/studio").json()["files"], [])

    def test_bad_selection(self):
        for data in (
            {"folder": "../Bad"},
            {"source": "drive"},
            {"scale": -1},
            {"source": "files"},
            {"texture": "any"},
        ):
            self.assertEqual(
                self.client.post(
                    self.base + "/export/zip", data={"options": json.dumps(data)}
                ).status_code,
                400,
            )

    def test_download(self):
        result = self.client.post(self.base + "/export/unitypackage", data={"options": "{}"})
        self.assertEqual(result.status_code, 200)
        self.assertIn("Mango-Crystal.unitypackage", result.headers["Content-Disposition"])
        self.assertEqual(
            result.content, (app.ROOT / "examples/Mango-Unity-Demo.unitypackage").read_bytes()
        )


if __name__ == "__main__":
    unittest.main()
