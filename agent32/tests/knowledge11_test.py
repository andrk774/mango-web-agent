"""End-to-end data path with a disposable profile, no Telegram or model connection."""

import io
from pathlib import Path
import tempfile
import unittest
from unittest.mock import AsyncMock, patch
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from pypdf import PdfReader
from docx import Document
import app, shelf95, shelf96
from channel93 import Study
from fastapi import HTTPException
from net import Problem


def post(n, text, links=()):
    return dict(id=n, text=text, links=links, date="12.03.2026")


def batch(rows):
    return dict(
        ids=[r["id"] for r in rows], edge=True, start=True, newest=True, rows=rows
    )


ROWS = [
    post(
        1,
        "Датчик температуры https://github.com/EXample/Thermo/tree/main?utm_source=tg",
    ),
    post(2, "Датчик температуры https://github.com/example/thermo"),
    post(3, "#Реклама Купите сегодня https://ads.example.org/item"),
    post(
        4,
        "Термостат для дома",
        [
            "https://example.org/intro?utm_source=x",
            "javascript:x",
            "https://a:b@domain.org/",
            "https://t.me/+Private",
            "https://site.net/a?token=123",
        ],
    ),
    post(
        5,
        "Материал о том, как работает реклама в браузере. Скрытая метка: PRIVATE_TEXT",
    ),
]


async def infer(prompt, samples):
    if isinstance(samples, list):
        return "Конспект группы", list(map(lambda x: len(x[1]), samples))
    assert "#Реклама" not in samples
    return "Обзор датчиков" if "Кратко" in prompt else "Личный ответ"


class Knowledge(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.original = app.DB
        app.DB = Path(self.tmp.name) / "isolated.sqlite"
        app.init_db()

    def tearDown(self):
        app.db.close()
        app.DB = self.original
        self.tmp.cleanup()

    async def study(self, save=True, rows=ROWS):
        s = Study("-1005123456789", infer, "Пример")
        s.read = AsyncMock(return_value={})
        await s.perform(
            None,
            "studyBegin",
            dict(
                ticket=s.ticket,
                consent=True,
                peer=s.peer,
                title=s.title,
                saveKnowledge=save,
                filterFeed=True,
            ),
        )
        s.phase = "history"
        s.latest = True
        s.ingest(batch(rows), 1)
        s.ingest(batch(rows), 3)
        if s.task:
            await s.task
        return s

    async def test_private_and_formats(self):
        s = await self.study(False)
        self.assertFalse(app.listing("shelf"))
        self.assertEqual(len(s.posts), 3)
        self.assertEqual(s.progress()["skippedAds"], 1)
        self.assertEqual(s.progress()["duplicates"], 1)
        self.assertEqual(
            {x["url"] for x in s.progress()["links"]},
            {"https://github.com/example/thermo", "https://example.org/intro"},
        )
        for fmt in ("pdf", "docx"):
            from knowledge11 import render

            b = io.BytesIO(render("Термостат", "Важный обзор\n\nПример", fmt))
            text = (
                PdfReader(b).pages[0].extract_text()
                if fmt == "pdf"
                else " ".join(p.text for p in Document(b).paragraphs)
            )
            self.assertIn("Важный обзор", text)
        with self.assertRaises(HTTPException):
            await s.perform(None, "studyShelf", {"ticket": s.ticket})
        self.assertFalse(app.listing("shelf"))

    async def test_shelf_and_retrieval(self):
        s = await self.study()
        (item,) = app.listing("shelf")
        key = item["id"]
        self.assertTrue(item["channel"])
        await s.perform(None, "studyDeep", dict(ticket=s.ticket))
        await s.task
        await s.perform(None, "studyAsk", dict(ticket=s.ticket, question="Другое"))
        await s.task
        s.clear()
        app.db.close()
        app.init_db()
        payload = app.payload("shelf", key)
        self.assertIn("Обзор датчиков", payload["text"])
        self.assertIn("Конспект группы", payload["text"])
        for word in [
            "PRIVATE_TEXT",
            "Личный ответ",
            "ads.example",
            "Private",
            "token=",
            "-1005123456789",
        ]:
            self.assertNotIn(word, str(payload))
        item = app.get("shelf", key)
        item.update(note="Мой текст", pinned=True, title="Моё название")
        app.save("shelf", item)
        a = await self.study(rows=[*ROWS, post(6, "https://example.org/next")])
        self.assertEqual(a.progress()["knowledge"]["added"], 1)
        (item,) = app.listing("shelf")
        self.assertEqual(
            (item["id"], item["note"], item["pinned"], item["title"]),
            (key, "Мой текст", True, "Моё название"),
        )
        self.assertIn("Конспект группы", app.payload("shelf", key)["text"])
        self.assertTrue(
            shelf96.retrieve(app.DB, shelf96.Question(question="thermo"))["matches"]
        )
        await shelf95.move(key, shelf96.Move(action="trash"))
        self.assertFalse(
            shelf96.retrieve(app.DB, shelf96.Question(question="thermo"))["matches"]
        )
        another = await self.study()
        self.assertIn("корзин", another.progress()["knowledge"]["error"])
        self.assertEqual(len(app.listing("shelf")), 1)

    async def test_follow(self):
        s = await self.study()
        incoming = post(6, "Проект https://github.com/Example/Garden")
        s.read = AsyncMock(
            side_effect=[dict(edge=True, newest=True), batch([ROWS[-1], incoming])]
        )
        data = await s.perform(None, "studyWatch", dict(ticket=s.ticket, enable=True))
        for _ in range(3):
            if data["watch"]["new"]:
                break
            data = await s.perform(None, "studyStatus", dict(ticket=s.ticket))
        self.assertEqual(data["watch"]["new"], 1)
        self.assertIn(
            "garden", str(app.payload("shelf", app.listing("shelf")[0]["id"]))
        )
        await s.task
        s.read = AsyncMock(side_effect=HTTPException(409, "Нет доступа"))
        data = await s.perform(None, "studyRefresh", dict(ticket=s.ticket))
        self.assertFalse(data["watch"]["active"])
        self.assertTrue(s.posts)
        self.assertEqual(len(app.listing("shelf")), 1)

    async def test_space_error_preserves_study(self):
        with patch("shelf95.lookup", side_effect=Problem("Недостаточно места")):
            s = await self.study()
            self.assertIn("места", s.progress()["knowledge"]["error"])
            self.assertTrue(s.posts)
            self.assertFalse(app.listing("shelf"))


if __name__ == "__main__":
    unittest.main()
