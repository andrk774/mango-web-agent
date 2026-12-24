"""Test two workers, single cancellation, recovery and read-only module checks."""

import asyncio
import os
from pathlib import Path
import secrets
import sys
import tempfile
from time import sleep
from unittest.mock import patch
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import control102

if __name__ == "__main__":
    assert "app" not in sys.modules
    assert "diagnostics6.css" in control102.dependencies()["diagnostics"]
    assert not control102.inspect()

import app
import brain10


def check():
    assert brain10.validate('{"key":1,"key":2}', "json", 0)
    assert brain10.validate("return 3", "python", 0)
    assert brain10.validate('{"key":1}', "json", 0) == ""
    assert not control102.inspect()
    staged = []

    async def simulate(task, question, context, code=False):
        staged.append(question)
        while len(staged) < 2 or "Первый" in question:
            await asyncio.sleep(0.025)
        return "Ответ", "mock", False

    with (
        tempfile.TemporaryDirectory() as d,
        patch.object(app, "DB", Path(d) / "tmp.sqlite"),
        TestClient(app.app, headers={"X-Mango": "1"}) as c,
    ):
        base = "/agent/api/"
        jobs = base + "brain/jobs"

        def create(q):
            r = c.post(jobs, json=dict(question=q, nonce=secrets.token_hex(16)))
            assert r.status_code == 200, r.text[:80]
            return jobs + "/" + r.json()["id"]

        def wait(path, state, n=100):
            for _ in range(n):
                current = c.get(path).json()
                if current["state"] == state:
                    return current
                if current["state"] == "error":
                    raise AssertionError(current["stage"])
                sleep(0.05)
            raise AssertionError(current["state"])

        with patch.object(brain10, "generate", simulate):
            p = create("Первый")
            q = create("Второй")
            wait(q, "done")
            assert len(staged) == 2
            wait(p, "running")
            c.post(p + "/stop")
            wait(p, "stopped")
            wait(q, "done")
        print("Independent agents, cancellation and validation verified", flush=True)
        sync = base + "plugins/control/sync"
        for field in ["cookies", "token", "profile"]:
            assert (
                c.post(
                    sync,
                    json=dict(
                        version=0,
                        data=dict(
                            compact=True, projects=[], history=[], **{field: "fixture"}
                        ),
                    ),
                ).status_code
                == 422
            )
        assert c.get(sync).json()["version"] == 0
        assert len(c.get(base + "plugins/control/health").json()["items"]) == 36
        if os.getenv("MANGO_TEST_MODEL"):
            p = create("Ответь одним словом. Какой цвет у травы летом?")
            q = create("Ответь одним числом. Сколько будет два плюс три?")
            peak = 0
            dual = False
            for _ in range(600):
                live = c.get(base + "plugins/control/jobs").json()
                peak = max(peak, live["running"])
                dual = dual or bool(app.ai.model and brain10.daily94.second.model)
                if not live["running"] and not live["waiting"]:
                    break
                sleep(0.25)
            for path in [p, q]:
                assert wait(path, "done")["answer"].strip()
            assert peak == 2 and dual
            print("Two real local answers returned, peak running", peak, flush=True)


if __name__ == "__main__":
    check()
