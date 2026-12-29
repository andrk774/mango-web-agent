"""Offline tests. Only fixture records, deterministic model and no network search."""

import asyncio
import threading
import io
import json
import secrets
import sys
import tempfile
import time
import zipfile
from pathlib import Path
from unittest.mock import patch, AsyncMock
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import app
import brain10
import ai
import engines
import backup7
import examples10


def check_skill_prompts():
    class LocalModel:
        def tokenize(self, value, **kwargs):
            # Fixed-width tokenizer so the test runs on hosts without a GGUF.
            return value.decode()

        def detokenize(self, tokens):
            return tokens.encode()

        def create_chat_completion(self, messages, **kwargs):
            self.last = messages[-1]['content']
            return [dict(choices=[dict(delta=dict(content='ok'))])]

    helper = ai.Assistant()
    helper.model = LocalModel()
    helper.loaded = helper.choice
    question = 'A' * 1800 + ' FINAL QUESTION'
    try:
        helper.respond(question, 'Text', threading.Event(), 460, daily='brain')
        assert helper.model.last.startswith(question) and helper.model.last.endswith('Text')
        try:
            helper.respond('X' * 2400, '', threading.Event(), 460, daily='brain')
        except ai.Problem as e:
            assert 'контекст' in str(e)
        else:
            raise AssertionError('Long prompts must not be silently truncated')

        helper.ollama = 'local-test'
        with patch.object(engines, 'check', new_callable=AsyncMock), patch.object(
            engines, 'call', new_callable=AsyncMock, return_value={'message': {'content':'ok'}}
        ) as call:
            asyncio.run(helper.ask(question, 'Text', daily='brain'))
            assert call.await_args.args[1]['messages'][-1]['content'].startswith(question)
            asyncio.run(helper.ask(question, 'Text'))
            assert 'FINAL QUESTION' not in call.await_args.args[1]['messages'][-1]['content']
    finally:
        helper.pool.shutdown()


def test():
    check_skill_prompts()
    url = "/agent/api/brain"

    def start():
        return TestClient(app.app, headers={"X-Mango": "1"})

    def call(path="", data=None, status=200):
        r = c.post(url + path, json=data) if data is not None else c.get(url + path)
        assert r.status_code == status, (path, r.status_code, r.text[:250])
        return r.json()

    def job(**kw):
        return dict(nonce=secrets.token_hex(16), question="Проект Mango", **kw)

    def wait(key, expect="done"):
        for _ in range(180):
            j = call("/jobs/" + key)
            if j["state"] == expect:
                return j
            time.sleep(0.03)
        raise AssertionError((j["state"], j["stage"], j["progress"]))

    calls = []

    async def generate(task, q, context, code=False):
        calls.append((task, q, context))
        if "json" in q:
            return ("{bad" if "Исправь" not in q else '{"ok":1}'), "mock", False
        if "python" in q:
            return ("print(2)" if "Исправь" not in q else "print(4)"), "mock", False
        return "Mango [1]", "mock", False

    with (
        tempfile.TemporaryDirectory() as tmp,
        patch.object(app, "DB", Path(tmp) / "test.sqlite"),
        patch.object(brain10, "generate", generate),
    ):
        with start() as c:
            assert call()["count"] == 0
            call("/jobs", job(web="example"), 403)
            call("/jobs", job(sources=["notes"]), 403)
            call("/access", {"name": "notes", "enabled": True})
            saved = call("/entry/note", dict(name="Mango", text="Заметка о вариантах"))
            assert call("/notes?q=Mango")[0] == saved
            skill = call("/entry/skill", dict(name="На русском", text="Сравни данные"))
            assert (
                call(
                    "/entry/skill", dict(id=skill["id"], name="Сравнить", text="Сравни")
                )["version"]
                == 2
            )
            assert call("/install/plan", {}) == call("/install/plan", {})
            call("/install/no-such", {}, 400)
            req = job(skill=skill["id"], strategy="team", sources=["notes"])
            key = call("/jobs", req)["id"]
            assert call("/jobs", req)["id"] == key
            result = wait(key)
            assert result["progress"] == 5 and result["refs"][0]["title"] == "Mango"
            assert "Сравни" in calls[0][1] and "Заметка о вариантах" in calls[0][2]
            follow = wait(call("/jobs", job(parent=key))["id"])
            assert "Mango [1]" in follow["follow"]
            fixed = wait(call("/jobs", job(format="json"))["id"])
            assert fixed["total"] == 2 and json.loads(fixed["answer"]) == {"ok": 1}
            fixed = wait(
                call("/jobs", job(format="python", sample="3 5 4", expected="4"))["id"]
            )
            assert fixed["answer"] == "print(4)" and not fixed["warning"]
            for item in brain10.HUB.values():
                if item['category'] != 'Анализ сайтов':
                    continue
                question = 'Я' * 1195 + 'Конец'
                req = dict(job(skill='hub:' + item['id']), question=question)
                wait(call('/jobs', req)['id'])
                assert item['text'] in calls[-1][1] and calls[-1][1].endswith(question)
            scheduled = call("/jobs", job(due=int(time.time()) + 3600))["id"]
            call("/access", dict(name="schedule", enabled=False))
            assert wait(scheduled, "stopped")["progress"] == 0
            call("/access", dict(name="modules", enabled=False))
            call("/module/p-office9", {}, 403)
            call("/access", dict(name="modules", enabled=True))
            assert call("/module/p-office9", {})["id"] == "office9"
            assert call("/module/browser", {})["mode"] == "browser"
            assert "Заметка о вариантах" not in str(call("/log"))
            with zipfile.ZipFile(io.BytesIO(c.get(url + "/practice.zip").content)) as z:
                assert z.testzip() is None and len(z.namelist()) == 4
            with patch.object(brain10, "generate", side_effect=generate) as gen:

                async def pause(*args, **kwargs):
                    if gen.await_count > 1:
                        await asyncio.sleep(10)
                    return await generate(*args, **kwargs)

                gen.side_effect = pause
                pending = call("/jobs", job(strategy="review"))["id"]
                for _ in range(100):
                    if call("/jobs/" + pending)["progress"] == 1:
                        break
                    time.sleep(0.02)
                assert call("/jobs/" + pending)["progress"] == 1
                ref = call("/jobs", job())["id"]
        prev = len(calls)
        with start() as c:
            assert wait(pending)["progress"] == 3
            assert wait(ref)["progress"] == 1 and len(calls) == prev + 3
            assert call("/notes")[0]["id"] == saved["id"]
            assert len(call("/skills")) == 2
            assert "Возобновление" in str(call("/log"))
            with patch.object(
                brain10,
                "search",
                AsyncMock(
                    return_value=[
                        dict(title="web", url="https://example.org/", summary="Data")
                    ]
                ),
            ) as mock:
                call("/access", dict(name="web", enabled=True))
                row = wait(call("/jobs", job(web="exact words"))["id"])
                assert (
                    row["refs"][0]["origin"] == "Интернет"
                    and mock.await_args.args[1].q == "exact words"
                )
            assert c.delete(url + "/entry/note/" + saved["id"]).status_code == 200
            assert not call("/notes")
            backup7.build(app.DB, False)
    assert (
        brain10.domain("Напиши код") == "code"
        and brain10.domain("составь письмо") == "mail"
    )
    assert brain10.validate("ans [3]", "text", 2)
    assert examples10.compare(
        "a,b,c=map(int,input().split())\nprint(sorted([a,b,c])[1])", "3 5 4", "4"
    )[0]
    assert not examples10.compare(
        "a,b,c=map(int,input().split())\nprint(max(a,b,c)-min(a,b,c)/2)", "3 5 4", "4"
    )[0]
    assert examples10.compare("import math\nprint(math.pi)", "", "4")[0] is None
    print(
        "Skills, privacy, storage, replay, revision, model selection, sample checks, access and ZIP verified"
    )


if __name__ == "__main__":
    test()
