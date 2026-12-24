"""Offline regression tests against an isolated SQLite database. No external delivery."""

import email
import io
import json
import os
import subprocess
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path
from unittest.mock import AsyncMock, patch
from xml.etree import ElementTree

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from docx import Document
from fastapi.testclient import TestClient
from openpyxl import load_workbook
from pypdf import PdfReader

import app


class Tools(unittest.TestCase):
    base = "/agent/api/plugins"

    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        app.DB = Path(cls.tmp.name) / "test.sqlite"
        cls.http = TestClient(app.app).__enter__()
        cls.http.headers["X-Mango"] = "1"
        cls.pkg = json.loads((app.ROOT / "examples/example.json").read_text())

    @classmethod
    def tearDownClass(cls):
        cls.http.__exit__(None, None, None)
        cls.tmp.cleanup()

    def call(self, path="", body=None, status=200, method=None, binary=False):
        r = self.http.request(method or ("GET" if body is None else "POST"), self.base + path, json=body)
        self.assertEqual(r.status_code, status, repr(r.content[:220]))
        return r.content if binary else r.json()

    def test_catalog(self):
        items = self.call()["items"]
        self.assertEqual(36, len({i["id"] for i in items if not i.get("action")}))
        self.assertEqual(4, len([i for i in items if i["shortcut"]]))
        self.call("/web/settings", {"enabled": False}, 400)
        self.call("/xxx/settings", {"enabled": True}, 404)

    def test_network8(self):
        info = self.call()
        self.assertEqual(info["release"], "12.0.0-preview.2")
        versions = {i["id"]: i["version"] for i in info["items"]}
        self.assertEqual(versions["routers"], "3.0.0")
        self.assertIn("android", versions)
        path = "/agent/api/plugins/routers/speed"
        self.assertEqual(len(self.http.get(path+"/down").content), 1048576)
        self.assertEqual(self.http.post(path+"/up",content=b"x").status_code,400)
        self.assertEqual(self.http.post(path+"/up",content=bytes(262144)).status_code,200)
        self.call("/routers/settings", {"enabled": False})
        try:
            self.assertEqual(self.http.get(path+"/down").status_code,409)
        finally:
            self.call("/routers/settings", {"enabled": True})

    def test_templates(self):
        self.call("/review", dict(self.pkg, template="{{x.y}}"), 422)
        self.call("/review", dict(self.pkg, id="slides"), 422)
        self.call("/review", dict(self.pkg, other="extra"), 422)
        p = self.call("/review", self.pkg)
        data = dict(package=p["package"], digest=p["digest"], approved=True)
        self.call("/install", dict(data, approved=False), 422)
        self.call("/install", dict(data, package=dict(self.pkg, template="{{other}}")), 409)
        self.call("/install", data)
        self.call("/install", data, 409)
        k = "/" + self.pkg["id"]
        self.call(k + "/settings", {"enabled": False, "pinned": True})
        self.call(k + "/run", dict(values={}), 409)
        v = self.call("/review", dict(self.pkg, version="1.0.10"))
        item = self.call("/install", dict(package=v["package"], digest=v["digest"], approved=True))
        self.assertFalse(item["enabled"])
        self.assertTrue(item["pinned"])
        self.call(k + "/settings", {"enabled": True})
        self.call(k + "/run", dict(values={}), 400)
        out = self.call(k + "/run", dict(values=dict(topic="{{goal}}", goal="Пример", result="Готово")))
        self.assertTrue(out["text"].startswith("# {{goal}}"))
        self.call(k, method="DELETE")
        self.call(k + "/run", dict(values={}), 404)

    def test_revisions(self):
        path = "/pages/drafts"
        d = dict(title="Тест", space="A", text="Один")
        item = self.call(path, d)
        key = path + "/" + item["id"]
        self.call(path, dict(d, id=item["id"]), 409)
        for i in range(2, 8):
            item = self.call(path, dict(d, id=item["id"], revision=i - 1, text=str(i)))
        self.assertEqual([6, 5, 4, 3], [v["revision"] for v in self.call(key)["history"]])
        exported = self.call("/pages/workspace", {"space": "A"}, binary=True)
        with zipfile.ZipFile(io.BytesIO(exported)) as z:
            self.assertEqual(b"7", z.read(z.namelist()[0]))
        self.call(key + "?revision=4", status=409, method="DELETE")
        self.call("/office/drafts/" + item["id"], status=404)
        self.call("/pages/settings", {"enabled": False})
        self.call(key, status=409)
        self.call("/pages/export", dict(d, fmt="md"), 422)
        self.call("/pages/settings", {"enabled": True})
        self.assertEqual("7", self.call(key)["text"])
        self.call(key + "?revision=7", method="DELETE")
        self.call(key, status=404)

    def test_documents(self):
        for fmt in ["odt", "pdf", "docx", "md"]:
            raw = self.call(
                "/office/export", dict(title="Тест", text="Строка <&>", fmt=fmt), binary=True
            )
            stream = io.BytesIO(raw)
            if fmt == "docx":
                self.assertIn("Строка", Document(stream).paragraphs[-1].text)
            elif fmt == "pdf":
                self.assertIn("Строка", PdfReader(stream).pages[0].extract_text())
            elif fmt == "odt":
                tree = ElementTree.fromstring(zipfile.ZipFile(stream).read("content.xml"))
                self.assertIn("Строка <&>", "".join(tree.itertext()))
            else:
                self.assertEqual("Строка <&>", raw.decode())

    def test_sheet(self):
        data = dict(title="Таблица", text='Текст,Два,Три\n"Раз, два",,-10.5\n=TEST,5,+test', fmt="xlsx")
        raw = self.call("/sheets/export", data, binary=True)
        w = load_workbook(io.BytesIO(raw)).active
        self.assertEqual(("Раз, два", None, -10.5), list(w.values)[1])
        self.assertEqual("'=TEST", w["A3"].value)
        self.assertEqual("'+test", w["C3"].value)
        f = self.call("/sheets/export", dict(data, store=True))
        saved = self.call("/sheets/import", {"file": f["id"]})
        self.assertIn('"Раз, два",,-10.5', saved["text"])
        self.call("/sheets/export", dict(data, text='"bad'), 400)

    def test_pdf(self):
        ids = []
        for s in ["Первый", "Второй"]:
            ids.append(
                self.call("/office/export", dict(title=s, text="Содержание", fmt="pdf", store=True))[
                    "id"
                ]
            )
        parts = [dict(file=ids[1]), dict(file=ids[0], pages="1,1")]
        out = PdfReader(io.BytesIO(self.call("/pdf/assemble", dict(parts=parts), binary=True)))
        self.assertEqual(3, len(out.pages))
        self.assertIn("Второй", out.pages[0].extract_text())
        self.assertIn("Первый", out.pages[2].extract_text())
        for pages in ["2", "1-0", "0", "1-201", "x"]:
            self.call("/pdf/assemble", dict(parts=[dict(file=ids[0], pages=pages)]), 400)

    def test_mail(self):
        data = dict(title="Пример", to="example@example.org", text="Текст")
        self.call("/mail/eml", dict(data, title="Ошибка\n"), 400)
        self.call("/mail/eml", dict(data, to="a@b"), 400)
        msg = email.message_from_bytes(
            self.call("/mail/eml", data, binary=True), policy=email.policy.default
        )
        self.assertEqual("Пример", msg["Subject"])
        self.assertEqual("Текст", msg.get_content().strip())
        with patch.dict(os.environ, {}, clear=True):
            self.call("/mail/preview", data, 400)
            self.call("/mail/inbox", {}, 400)
            self.call("/finance/import", {}, 400)
        with patch("workspace6.ready", return_value={"smtp": True}), patch("workspace6.send") as send:
            ticket = self.call("/mail/preview", data)["ticket"]
            send.assert_not_called()
            self.call("/mail/confirm", dict(ticket=ticket, approved=False), 422)
            self.call("/mail/confirm", dict(ticket=ticket, approved=True))
            self.call("/mail/confirm", dict(ticket=ticket, approved=True), 400)
            send.assert_called_once_with(data["to"], data["title"], data["text"])
            t = self.call("/mail/preview", data)["ticket"]
            with patch("app.now", return_value=99999999999):
                self.call("/mail/confirm", dict(ticket=t, approved=True), 400)
            self.assertEqual(1, send.call_count)

    def test_drive(self):
        with (
            patch("workspace6.ready", return_value={"cloudbox": True}),
            patch("workspace6.remote", new_callable=AsyncMock, return_value={"created": True}) as mock,
        ):
            f = self.call("/office/export", dict(title="Отчёт", text="123", fmt="md", store=True))
            t = self.call("/drive/preview", dict(file=f["id"]))
            self.assertEqual(f["sha256"], t["sha256"])
            mock.assert_not_called()
            self.call("/drive/confirm", dict(ticket=t["ticket"], approved=True))
            mock.assert_awaited_once_with("cloudbox", "Отчёт.md", b"123")

    def test_git(self):
        with tempfile.TemporaryDirectory() as repo, patch.dict(os.environ, MANGO_GIT_DIR=repo):
            subprocess.run(["git", "init", "-q", repo], check=True)
            subprocess.run(
                [
                    "git",
                    "-C",
                    repo,
                    "-c",
                    "user.name=Tester",
                    "-c",
                    "user.email=test@example.invalid",
                    "commit",
                    "-q",
                    "--allow-empty",
                    "-m",
                    "Sample",
                ],
                check=True,
            )
            self.assertIn("Sample", self.call("/developer/git")["summary"])

    def test_browser_assertion(self):
        result = self.call("/developer/check", dict(expected="Мастерская Mango", mobile=True))
        self.assertTrue(result["passed"])
        self.assertFalse(
            self.call("/developer/check", dict(expected="не существующая надпись"))["passed"]
        )

    def test_transports(self):
        from unittest.mock import MagicMock

        import workspace6 as work

        env = dict(
            MANGO_MAIL_USER="mango@example.invalid",
            MANGO_MAIL_PASSWORD="fake",
            MANGO_SMTP_HOST="smtp.example.invalid",
            MANGO_IMAP_HOST="imap.example.invalid",
        )
        with (
            patch.dict(os.environ, env),
            patch("workspace6.smtplib.SMTP_SSL") as smtp,
            patch("workspace6.imaplib.IMAP4_SSL") as imap,
        ):
            work.send("report@example.invalid", "Отчёт", "Обзор")
            message = smtp.return_value.__enter__.return_value.send_message.call_args.args[0]
            self.assertEqual("report@example.invalid", message["To"])
            reader = imap.return_value.__enter__.return_value
            reader.select.return_value = ("OK", [b"1"])
            reader.fetch.return_value = (
                "OK",
                [(b"1", b"From: user@example.invalid\r\nSubject: Test\r\n")],
            )
            self.assertEqual("Test", work.inbox()[0]["subject"])
            reader.select.assert_called_once_with("INBOX", readonly=True)
            self.assertIn("PEEK", reader.fetch.call_args.args[1])
        env = dict(
            MANGO_CLOUDBOX_DAV="https://example.invalid/dav/",
            MANGO_CLOUDBOX_USER="user",
            MANGO_CLOUDBOX_PASSWORD="fake",
            MANGO_FIREFLY_URL="https://example.invalid",
            MANGO_FIREFLY_TOKEN="fake",
        )
        import asyncio

        async def chunks(_):
            yield json.dumps(
                dict(
                    data=[
                        dict(
                            attributes=dict(
                                transactions=[
                                    dict(
                                        type="withdrawal",
                                        amount="23.00",
                                        currency_code="EUR",
                                        date="2025-05-01",
                                    ),
                                    dict(type="transfer"),
                                ]
                            )
                        )
                    ]
                )
            ).encode()

        with patch.dict(os.environ, env), patch("workspace6.aiohttp.ClientSession") as session:
            c = MagicMock()
            session.return_value.__aenter__.return_value = c
            c.put.return_value.__aenter__.return_value.status = 201
            result = asyncio.run(work.remote("cloudbox", "file.txt", b"text"))
            self.assertTrue(result["created"])
            self.assertFalse(c.put.call_args.kwargs["allow_redirects"])
            self.assertEqual("*", c.put.call_args.kwargs["headers"]["If-None-Match"])
            resp = c.get.return_value.__aenter__.return_value
            resp.status = 200
            resp.content.iter_chunked = chunks
            self.assertEqual(
                [
                    dict(
                        amount="23.00",
                        currency="EUR",
                        kind="withdrawal",
                        category="Прочее",
                        date="2025-05-01",
                    )
                ],
                asyncio.run(work.remote("firefly")),
            )

    def test_ai(self):
        with (
            patch.object(app.ai, "available", True),
            patch.object(app.ai, "ask", AsyncMock(return_value="Ответ")),
        ):
            body = dict(question="Что?", text="Тест")
            self.call("/ai/settings", {"enabled": False})
            self.call("/developer/ask", body, 409)
            self.call("/ai/settings", {"enabled": True})
            self.assertEqual(1, self.call("/ai/ask", body)["usage"]["calls"])
            self.call("/templates/ask", body, 400)


if __name__ == "__main__":
    unittest.main()
