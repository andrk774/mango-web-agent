"""Offline API verification with a disposable database, including interrupted processing."""

import asyncio
from pathlib import Path
import sys
import tempfile
import time
from unittest.mock import patch
from fastapi.testclient import TestClient
from lxml import html

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import app
import shelf95

base = "/agent/api/shelf"
headers = {"X-Mango": "1"}


def test():
    async def slow_page(url):
        await asyncio.sleep(0.8)
        return dict(title="Background", text="late response")

    def post(path, body):
        r = c.post(base + path, json=body)
        assert r.status_code == 200, r.text[:240]
        return r.json()

    def listing(**kwargs):
        r = c.get(base, params=kwargs)
        assert r.status_code == 200, r.text[:240]
        return r.json()

    with (
        tempfile.TemporaryDirectory() as tmp,
        patch.object(shelf95, "page", slow_page),
        patch.object(app.ext, "discover") as search,
    ):
        app.DB = Path(tmp) / "tmp.sqlite"
        with TestClient(app.app, headers=headers) as c:
            result = post(
                "/batch",
                dict(
                    lines=[
                        "Raspberry Pi",
                        "Orange Pi",
                        " raspberry pi ",
                        "http://localhost/",
                        "HTTPS://example.org/?utm_source=abc",
                        "https://example.org/",
                    ],
                    tags="Дом, IoT, дом",
                ),
            )
            assert [x["state"] for x in result["results"]] == [
                "new",
                "new",
                "duplicate",
                "error",
                "new",
                "duplicate",
            ], result
            pi, orange, _, _, link, _ = result["results"]
            assert (
                c.post(base + "/batch", json={"lines": ["spam"] * 31}).status_code
                == 422
            )
            for _ in range(25):
                if c.get(base + "/" + link["id"]).json()["item"]["status"] == "running":
                    break
                time.sleep(0.025)
            post("/" + link["id"] + "/move", {"action": "trash"})
            assert listing()["total"] == 2
            assert {t["name"].casefold(): t["count"] for t in listing()["tags"]} == {
                "дом": 2,
                "iot": 2,
            }
            post(
                "/" + pi["id"] + "/edit",
                dict(
                    title="Raspberry Pi",
                    note="Плата для домашнего сервера. <img src=x onerror=x>",
                    tags="IoT, Дом",
                ),
            )
            post(
                "/" + orange["id"] + "/edit",
                dict(
                    title="Orange Pi",
                    note="Подключение датчика температуры",
                    tags="дом, Платы",
                ),
            )
            post("/" + pi["id"] + "/move", {"action": "later"})
            post("/" + orange["id"] + "/move", {"action": "read"})
            assert listing(tag="ДОМ", sort="title")["items"][0]["title"] == "Orange Pi"
            assert listing(view="read", tag="IoT")["total"] == 0
            assert listing(view="later", q="домашнего сервера")["total"] == 1
            found = post(
                "/matches", dict(question="Что выбрать для домашнего сервера?")
            )
            assert found["matches"][0]["id"] == pi["id"]
            assert (
                len(
                    post("/matches", dict(question="Raspberry Pi или Orange Pi?"))[
                        "matches"
                    ]
                )
                == 2
            )
            assert (
                post("/matches", dict(question="датчика", filters={"view": "later"}))[
                    "matches"
                ]
                == []
            )
            assert not post("/matches", dict(question="стратосфера"))["matches"]
            assert c.post(
                base + "/matches",
                json={"question": "test", "filters": {"view": "trash"}},
            ).is_error
            assert c.get(base + "/offline/export?view=trash").is_error
            assert c.get(base + "?sort=unknown").is_error
            more = post("/batch", dict(lines=["Заметка " + str(n) for n in range(27)]))
            assert len(more["results"]) == 27
            assert len(listing(offset=24)["items"]) == 5
            r = c.get(base + "/offline/export")
            assert "attachment" in r.headers["content-disposition"]
            doc = html.fromstring(r.content)
            assert len(doc.xpath("//article")) == 29
            assert not doc.xpath("//script|//img")
            assert "example.org" not in doc.text_content()
            assert (
                len(
                    html.fromstring(
                        c.get(base + "/offline/export?view=later").content
                    ).xpath("//article")
                )
                == 1
            )
            post("", dict(title="Banana Pi", online=False))
            query = post("/matches", dict(question="Сравни Raspberry Pi и Orange Pi"))
            assert {x["title"] for x in query["matches"]} == {
                "Raspberry Pi",
                "Orange Pi",
            }
            assert not search.called
            time.sleep(0.91)
            assert listing(view="trash")["items"][0]["status"] == "partial"
            assert not c.get(base + "/" + link["id"]).json()["text"]
        with TestClient(app.app, headers=headers) as c:
            assert listing(view="later")["total"] == 1
            assert listing(view="trash")["total"] == 1
            assert (
                post("/batch", dict(lines=["https://example.org"]))["results"][0][
                    "state"
                ]
                == "trash"
            )
            post("/" + link["id"] + "/move", dict(action="restore"))
            assert listing()["total"] == 31
            assert listing(view="trash")["total"] == 0
            assert listing()["pending"] == 0
        print("OK import, metadata, ranking, queue, trash, filtered export and restart")


if __name__ == "__main__":
    test()
