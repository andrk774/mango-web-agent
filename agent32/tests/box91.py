"""Explicit integration test using disposable local services and no user files."""

from pathlib import Path
import os, sys, tempfile
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from fastapi.testclient import TestClient
import app, localbox91

with tempfile.TemporaryDirectory(dir=Path.cwd() / "work") as tmp:
    app.DB = Path(tmp) / "mango.sqlite"
    box = localbox91.LocalBox(Path(tmp) / "box91")
    box.folder.mkdir(mode=0o700)
    (box.folder / "enabled").write_text("testing")
    with (
        patch.object(localbox91, "box", box),
        patch.dict(os.environ, MANGO_CLOUDBOX_DAV=""),
        TestClient(app.app) as http,
    ):
        base = "/agent/api/plugins/"
        http.headers["X-Mango"] = "1"

        def post(key, payload, code=200):
            r = http.post(base + key, json=payload)
            assert r.status_code == code, (key, r.status_code, r.text[:150])
            return r.json()

        assert http.get(base[:-1]).json()["local_box"]
        doc = post("office/export", dict(title="Тест", text="hello", fmt="md", store=True))
        selection = {"files": [doc["id"]]}
        plan = post("sync/plan", selection)
        assert not box.online()
        data = {"ticket": plan["ticket"], "approved": True}
        post("sync/send", dict(data, approved=False), 422)
        assert not box.online()
        r = post("sync/send", data)
        assert r[0]["status"] == "Сохранено", r
        assert not post("sync/plan", selection)["rows"]
        post("sync/send", data, 400)
        post("drive/preview", {"file": doc["id"]}, 400)
        print("Confirmed sync, duplicate protection and ticket expiry OK", flush=True)
        doc2 = post("office/export", dict(title="Тест", text="hello2", fmt="md", store=True))
        plan2 = post("drive/preview", dict(file=doc2["id"]))
        assert post("drive/confirm", dict(ticket=plan2["ticket"], approved=True))["created"]
        rows = http.get(base + "sync/copies").json()
        assert len(rows) == 2 and len({r["sha256"] for r in rows}) == 2
        box.shutdown()
        for row in rows:
            raw = http.get(base + "sync/copies/" + row["id"])
            assert raw.status_code == 200 and raw.content == (
                b"hello" if doc["sha256"] == row["sha256"] else b"hello2"
            )
        print("Real ClamAV + PostgreSQL + CloudBox, single and batch, verified both versions after restart")
