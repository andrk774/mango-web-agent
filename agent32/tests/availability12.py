"""Isolated regression tests. No internet, real profiles or credentials."""
import asyncio
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import AsyncMock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from fastapi.testclient import TestClient
import app
import availability12 as av
from net import Problem


class Availability(unittest.TestCase):
    def test_missing_downtime_restarts_and_clock(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "test.sqlite"
            first = av.Journal(path, None)
            end = 7500
            self.assertEqual(first.summary(end*60)["missing"], 1440)
            first.record(end-1440, True)
            first.record(end-1439, True)
            first.record(end-141, False)
            first.record(end-141, True)
            second = av.Journal(path, None)
            second.record(end, True)
            saved = second.summary(end*60)
            self.assertEqual((saved["ok"], saved["failed"], saved["missing"]), (2, 1, 1437))
            self.assertEqual(saved["hours"][0]["ok"], 1)
            self.assertEqual(saved["hours"][-3]["failed"], 1)
            self.assertEqual(saved["last"], end*60)
            self.assertFalse(path.exists())
            second.record(end-60, True)
            self.assertEqual(second.summary(end*60)["last"], (end-60)*60)
            self.assertEqual(second.summary((end+1440)*60)["missing"], 1440)

    def test_explicit_request(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(app, "DB", Path(tmp)/"db.sqlite"), \
                patch.object(app.net, "read", AsyncMock(side_effect=TimeoutError)) as read, \
                TestClient(app.app, headers={"X-Mango":"1"}) as c:
            base = "/agent/api/plugins/control/"
            status = c.get(base+"availability").json()
            self.assertIsNone(status["journal"])
            self.assertEqual(status["backup"], "off")
            for body in ({}, {"confirm":False}, {"confirm":1}, {"confirm":True,"url":"https://example.org/"}):
                self.assertGreaterEqual(c.post(base+"connections",json=body).status_code,400)
            self.assertEqual(read.await_count,0)
            result=c.post(base+"connections",json={"confirm":True}).json()
            self.assertTrue(all(item["state"]=="network" for item in result["services"]))
            self.assertEqual(read.await_count,len(av.SERVICES))
            self.assertEqual(result,c.post(base+"connections",json={"confirm":True}).json())
            self.assertEqual(c.post(base+"youtube-site",json={}).json(),
                             next(row for row in result["services"] if row["key"]=="youtube"))
            self.assertEqual(read.await_count,len(av.SERVICES))


class Checks(unittest.IsolatedAsyncioTestCase):
    async def test_youtube_home_only(self):
        class Net:
            allowed = []
            reader = AsyncMock()
        net = Net()
        checks = av.Checks()
        net.reader.read.side_effect = Problem("Сетевой прокси (HTTP 403)")
        first, second = await asyncio.gather(checks.youtube_site(net), checks.youtube_site(net))
        self.assertEqual(first, second)
        self.assertEqual((first["state"], first["code"]), ("proxy", 403))
        self.assertEqual(net.reader.read.await_count, 1)
        self.assertEqual(net.reader.read.await_args.args, ("https://www.youtube.com/",))
        net.reader = AsyncMock()
        net.reader.read.return_value = dict(status=200, body=b"<html>youtube</html>")
        self.assertEqual((await checks.youtube_site(net))["state"], "ok")
        net.allowed = ["example.com"]
        net.reader.read.side_effect = Problem("HTTP 403")
        self.assertEqual((await checks.youtube_site(net))["state"], "http")
        self.assertEqual(net.reader.read.await_count, 2)

    async def test_no_personal_data(self):
        async def read(url, *, limit, origin_host):
            self.assertTrue(url.startswith("https://"+origin_host+"/"))
            if origin_host=="www.youtube.com":
                raise Problem("Сетевой прокси (HTTP 403) PRIVATE")
            if origin_host=="accounts.google.com":
                return dict(status=200,body=b'{"issuer":"https://accounts.google.com"}')
            if origin_host=="www.google.com":
                return dict(status=200,body=b"<html>photos PRIVATE</html>")
            if origin_host=="www.googleapis.com":
                return dict(status=200, body=b'{"name":"youtube","version":"v3"}')
            if origin_host=="api.github.com":
                return dict(status=200,body=b"<html>PRIVATE</html>")
            raise Problem("PRIVATE HTTP 403")

        class Net:
            allowed = []
            reader = AsyncMock()
        net=Net()
        net.reader.read.side_effect=read
        checks=av.Checks()
        x,y=await asyncio.gather(checks.run(net),checks.run(net))
        self.assertEqual(x,y)
        self.assertEqual(net.reader.read.await_count,len(av.SERVICES))
        self.assertNotIn("PRIVATE",json.dumps(x))
        status={p['key']:p['state'] for p in x['services']}
        self.assertEqual(status['youtube'],'proxy')
        self.assertEqual(status['youtube_api'],'ok')
        self.assertEqual(status['google'],'ok')
        self.assertEqual(status['github'],'unexpected')
        self.assertEqual(status['photos'],'ok')
        self.assertEqual(status['bluesky'],'http')
        net.allowed.append("example.org")
        await checks.run(net)
        self.assertEqual(net.reader.read.await_count,len(av.SERVICES)*2)


if __name__=="__main__":
    unittest.main()
