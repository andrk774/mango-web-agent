"""Shelf persistence and search, with isolated storage and deterministic public fixtures."""

import io
import sys
import time
import tempfile
import asyncio
import sqlite3
import json
from pathlib import Path
from unittest.mock import patch, AsyncMock
from fastapi.testclient import TestClient
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import app

base = "/agent/api/shelf"


def test():
    def read(key, done=True):
        for _ in range(200):
            r = c.get(base + "/" + key)
            assert r.status_code == 200, r.text[:230]
            data = r.json()
            if not done or data["item"]["status"] in {"done", "partial"}:
                return data
            time.sleep(0.05)
        raise TimeoutError(key)

    def post(path, body):
        r = c.post(base + path, json=body)
        assert r.status_code == 200, r.text[:230]
        return r.json()

    async def page(url, **kw):
        if "unavailable" in url:
            raise app.Problem("No response")
        if "wait" in url:
            await asyncio.sleep(60)
        return dict(
            url=url,
            headers={"content-type": "text/html"},
            body="<html><head><title>Тема теста</title></head><body><main>Ёжик на картинке<form>skip</form><script>skip</script></main></body></html>".encode(),
        )

    discovery = AsyncMock(
        return_value=[
            dict(
                title="Тема теста",
                url="https://example.org/item",
                summary="Результат из журнала",
            ),
            dict(title="Тема теста", url="https://example.org/item?utm_source=x"),
            dict(title="Тема теста", url="http://localhost/"),
        ]
    )
    with (
        tempfile.TemporaryDirectory() as tmp,
        patch.object(app.net, "read", page),
        patch.object(app.ext, "discover", discovery),
        patch(
            "documents.ocr",
            return_value="Рекомендации\nДомашний сад\nРассада на балконе",
        ),
    ):
        app.DB = Path(tmp) / "empty.sqlite"
        with TestClient(app.app, headers={"X-Mango": "1"}) as c:
            for body in [
                {},
                {"url": "https://photos.google.com/"},
                {"url": "https://example.com/?token=x"},
                {"url": "http://localhost/"},
                {"title": "hello@example.org"},
            ]:
                assert c.post(base, json=body).is_error
            a = post("", dict(url="https://example.com/?utm_campaign=test#abc"))
            key = a["item"]["id"]
            assert post("", dict(url="https://example.com"))["duplicate"]
            data = read(key)
            assert (
                data["item"]["title"] == "Тема теста" and "skip" not in data["text"]
            ), data
            assert len(data["sources"]) == 1 and "Ёжик" in data["sources"][0]["excerpt"]
            assert c.get(base, params={"q": "ежик ЖУРНАЛА"}).json()["total"] == 1
            post(
                "/" + key + "/edit",
                dict(
                    title="Моя тема",
                    note="собственная заметка",
                    tags="проект",
                    pinned=True,
                ),
            )
            assert (
                c.get(
                    base, params=dict(q="ПРОЕКТ заметка", pinned=True, kind="link")
                ).json()["total"]
                == 1
            )
            discovery.return_value = []
            post("/" + key + "/find", {"query": "Поиск"})
            after = read(key)
            assert (
                after["item"]["status"] == "partial"
                and after["sources"] == data["sources"]
            )
            assert after["item"]["title"] == "Моя тема"
            x = post("", {"url": "https://unavailable.org/", "online": False})
            assert read(x["item"]["id"])["item"]["status"] == "partial"
            before = discovery.await_count
            topic = post("", dict(title="Заметка", online=False))["item"]
            assert post("", dict(title="заметка", online=False))["duplicate"]
            assert topic["status"] == "done"
            buf = io.BytesIO()
            Image.new("RGB", (120, 150), "white").save(buf, "PNG")

            def upload(b):
                return c.post(
                    "/agent/api/files",
                    files={"file": ("test.png", b, "image/png")},
                    data={"shelf": "true"},
                )

            assert upload(b"bad").is_error
            photo = upload(buf.getvalue())
            assert photo.status_code == 200, photo.text[:200]
            id = photo.json()["item"]["id"]
            assert upload(buf.getvalue()).json()["duplicate"]
            assert read(id)["item"]["title"] == "Домашний сад"
            assert c.get(base, params={"q": "БАЛКОНЕ"}).json()["total"] == 1
            assert discovery.await_count == before
            assert c.post(base + "/" + id + "/find", json={}).is_error
            post("/" + id + "/find", dict(query="Огород"))
            assert read(id)["item"]["status"] == "partial"
            assert (
                discovery.await_count == before + 1
                and discovery.call_args.args[0].q == "Огород"
            )
            assert (
                c.get(base + "/" + id + "/image?preview=true").headers["content-type"]
                == "image/jpeg"
            )
            import backup7
            import zipfile

            with zipfile.ZipFile(io.BytesIO(backup7.build(app.DB, False))) as z:
                media = read(id)["item"]["media"]
                assert "image" in json.loads(z.read("records/" + media + ".json"))
            other = post("", dict(url="https://wait.example.org/", online=False))[
                "item"
            ]["id"]
            time.sleep(0.22)
            assert read(other, False)["item"]["status"] == "running"
        with sqlite3.connect(app.DB) as db:
            db.execute(
                "update items set body=json_set(body,'$.url','https://ready.example.org/') where id=?",
                (other,),
            )
        with TestClient(app.app, headers={"X-Mango": "1"}) as c:
            assert read(other)["item"]["status"] == "done"
            assert read(key)["item"]["note"] == "собственная заметка"
            assert c.get(base + "/" + id + "/image").content == buf.getvalue()
            assert c.delete(base + "/" + id).is_success
            assert c.get(base + "/" + id + "/image").status_code == 404
            assert c.get(base).json()["used"] == 0
            for n in range(26):
                post("", dict(title="Материал " + str(n), online=False))
            assert (
                len(c.get(base, params={"q": "Материал", "offset": 24}).json()["items"])
                == 2
            )
            assert c.get(base).json()["items"][0]["id"] == key
        with sqlite3.connect(app.DB) as db:
            assert not db.execute(
                "select 1 from items where kind='shelfmedia'"
            ).fetchone()
    print("OK shelf, duplicates, images, filters, cleanup and restart")


if __name__ == "__main__":
    test()
