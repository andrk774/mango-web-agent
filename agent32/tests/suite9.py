"""Offline contracts for Mango 9. No external mail, credentials or WebDAV."""

import io
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path
from unittest.mock import AsyncMock, patch
from xml.etree import ElementTree as XML

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from fastapi.testclient import TestClient
import app
import integrations
import suite9


class Changes(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        app.DB = Path(cls.tmp.name) / "api.sqlite"
        cls.http = TestClient(app.app).__enter__()
        cls.http.headers["X-Mango"] = "1"

    @classmethod
    def tearDownClass(cls):
        cls.http.__exit__(None, None, None)
        cls.tmp.cleanup()

    def post(self, key, body, code=200):
        response = self.http.post("/agent/api/plugins/" + key, json=body)
        self.assertEqual(response.status_code, code, response.content[:180])
        return response.json()

    def test_dashboard(self):
        info = self.http.get("/agent/api/plugins/dashboard/runtime").json()
        self.assertTrue(info["database"])
        self.assertEqual(info["tabs"], 0)

    def test_builder(self):
        body = {
            "package": "org.mango.test",
            "name": "A&B",
            "text": "Тест <hello> @55%\\\n'OK'",
            "color": "#5c42fa",
            "minimum": 23,
        }
        r = self.http.post("/agent/api/plugins/builder/project", json=body)
        self.assertEqual(200, r.status_code)
        with zipfile.ZipFile(io.BytesIO(r.content)) as z:
            self.assertIsNone(z.testzip())
            for name in z.namelist():
                self.assertTrue(name.startswith("MangoApp/"))
                if name.endswith(".xml"):
                    XML.fromstring(z.read(name))
            self.assertIn(
                b"package org.mango.test;",
                z.read("MangoApp/app/src/main/java/org/mango/test/MainActivity.java"),
            )
            self.assertIn("minSdk 23", z.read("MangoApp/app/build.gradle").decode())
            self.assertIn(b"&lt;hello&gt;", z.read("MangoApp/app/src/main/res/values/strings.xml"))
        self.post("builder/project", dict(body, package="org.class"), 400)
        self.post("builder/project", dict(body, package="org.bad/extra"), 422)
        self.post("builder/project", dict(body, minimum=0), 422)

    def test_routing(self):
        old = app.ai.choice
        data = dict(task="mail", engine="local", model="desk.gguf")
        self.post("ai/route", data, 400)
        with patch("extensions.models", return_value=["desk.gguf"]):
            self.post("ai/route", data)
            self.http.portal.call(integrations.init)
            self.assertEqual(app.ai.route("mail")[1], "desk.gguf")
            self.assertEqual(app.ai.choice, old)
            self.assertEqual(app.ai.route("code")[1], old)
        with patch("engines.check", new_callable=AsyncMock) as check:
            self.post("ai/route", dict(task="code", engine="ollama", model="example:local"))
            check.assert_awaited_once_with("example:local")
        with patch("engines.ask", new_callable=AsyncMock, return_value="line") as ask:
            self.http.portal.call(self.example)
            self.assertEqual(ask.await_args.args[0], "example:local")
        for k in ["mail", "code"]:
            self.post("ai/route", dict(task=k, engine="default"))
        self.assertFalse(app.ai.routes)

    def test_task_override_without_default(self):
        routes = {task: ["ollama", task + ":local"] for task in ("mail", "code", "video")}
        with (
            patch.object(app.ai, "available", False),
            patch.object(app.ai, "routes", routes),
            patch("engines.ask", new_callable=AsyncMock, return_value="ok") as ask,
        ):
            self.assertEqual(self.post("mail/ask", dict(question="q", text="body"))["answer"], "ok")
            self.assertEqual(ask.await_args.args[0], "mail:local")
            info = self.http.get("/agent/api/plugins").json()
            self.assertFalse(info["available"])
            self.assertEqual(info["task_models"]["mail"], dict(engine="Ollama", model="mail:local", available=True))
            self.assertTrue(self.http.get("/agent/api/video/status").json()["ai"])
            result = self.post("developer/complete", dict(file="app.js", prefix="return "))
            self.assertEqual((result["engine"], result["model"]), ("Ollama", "code:local"))
            self.assertEqual(ask.await_args.args[0], "code:local")

    @staticmethod
    async def example():
        return await app.ai.ask("q", "text", 100, code=True)

    def test_eml(self):
        mail = b"From: Example <user@example.org>\r\nSubject: A\r\nContent-Type: text/html\r\n\r\n<img src='external'>"
        r = self.http.post("/agent/api/plugins/mail/eml/read", content=mail)
        self.assertEqual(r.json()["text"], "")
        self.assertEqual(r.json()["sender"], "user@example.org")
        self.assertEqual(
            400, self.http.post("/agent/api/plugins/mail/eml/read", content=b"invalid").status_code
        )
        with (
            patch("workspace6.ready", return_value={"imap": True}),
            patch("suite9.read_inbox", return_value={"text": "ok"}) as fake,
        ):
            self.post("mail/message/wrong", {}, 400)
            self.post("mail/message/37", {})
            fake.assert_called_once_with("37")

    def test_versioned_copy(self):
        doc = self.post("office/export", dict(title="Отчёт", text="hello", fmt="md", store=True))
        selection = {"files": [doc["id"]] * 2}
        with (
            patch("workspace6.ready", return_value={"cloudbox": True}),
            patch("workspace6.remote", new_callable=AsyncMock) as remote,
        ):
            plan = self.post("sync/plan", selection)
            self.assertEqual(len(plan["rows"]), 1)
            payload = {"ticket": plan["ticket"], "approved": True}
            self.post("sync/send", dict(payload, approved=False), 422)
            remote.assert_not_called()
            self.assertEqual(self.post("sync/send", payload)[0]["status"], "Сохранено")
            self.post("sync/send", payload, 400)
            remote.assert_awaited_once_with("cloudbox", doc["sha256"][:16] + "-Отчёт.md", b"hello")
            self.assertEqual(self.post("sync/plan", selection)["rows"], [])
            with patch.object(suite9, "destination", return_value="new"):
                next_plan = self.post("sync/plan", selection)
            self.post("sync/send", dict(payload, ticket=next_plan["ticket"]), 400)
            self.assertEqual(remote.await_count, 1)


if __name__ == "__main__":
    unittest.main()
