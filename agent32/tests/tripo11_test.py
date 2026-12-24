"""Contract tests use simulated provider replies. No network access or credits."""
import io
import os
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import AsyncMock, MagicMock, patch

from fastapi.testclient import TestClient
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import app
import tripo11 as t


class Tripo(unittest.TestCase):
    prefix = "/agent/api/plugins/tripo"

    @classmethod
    def setUpClass(cls):
        cls.temp = tempfile.TemporaryDirectory()
        app.DB = Path(cls.temp.name) / "test.sqlite"
        cls.client = TestClient(app.app).__enter__()
        cls.client.headers["X-Mango"] = "1"

    @classmethod
    def tearDownClass(cls):
        cls.client.__exit__(None, None, None)
        cls.temp.cleanup()

    def setUp(self):
        mock = patch.dict(os.environ, TRIPO_API_KEY="example-not-real")
        mock.start()
        self.addCleanup(mock.stop)

    def test_no_key(self):
        with patch.dict(os.environ, TRIPO_API_KEY=""):
            self.assertFalse(self.client.get(self.prefix+"/config").json()["configured"])
            self.assertEqual(self.client.post(self.prefix+"/generate",data={"prompt":"tree","confirm":"yes"}).status_code,503)

    def test_check_and_permissions(self):
        with patch.object(t,'call',AsyncMock(return_value={"balance":42})) as call:
            self.assertEqual(self.client.get(self.prefix+"/check").json(),{"connected":True})
            call.assert_awaited_once_with("GET","/account/balance")
        self.client.post(self.prefix+"/settings",json={"enabled":False})
        try:
            self.assertEqual(self.client.get(self.prefix+"/config").status_code,409)
        finally:
            self.client.post(self.prefix+"/settings",json={"enabled":True})

    def test_generate(self):
        url = self.prefix+"/generate"
        with patch.object(t,'call',AsyncMock(return_value={"task_id":"task-one"})) as call:
            for form in [{"prompt":"test"},{"confirm":"yes"},{"confirm":"yes","prompt":"a"*501}]:
                self.assertEqual(self.client.post(url,data=form).status_code,400)
            self.assertEqual(self.client.post(url,data={"confirm":"yes"},files={"file":("bad.png",b"bad")}).status_code,400)
            call.assert_not_awaited()
            result=self.client.post(url,data={"prompt":" tree ","confirm":"yes"})
            self.assertEqual(result.json(),{"task_id":"task-one"})
            call.assert_awaited_once_with("POST","/generation/text-to-model",json={"prompt":"tree","model":t.MODEL})

    def test_no_repeated_submission_on_timeout(self):
        with patch.object(app.net.http, "request") as request:
            request.return_value.__aenter__.side_effect=TimeoutError()
            r=self.client.post(self.prefix+"/generate",data={"prompt":"tree","confirm":"yes"})
            self.assertEqual(r.status_code,502)
            request.assert_called_once()

    def test_image(self):
        img=io.BytesIO()
        Image.new('RGBA',(320,320)).save(img,'PNG')
        with patch.object(t,'call',AsyncMock(side_effect=[{"file_token":"file_test"},{"task_id":"task-two"}])) as call:
            r=self.client.post(self.prefix+"/generate",data={"confirm":"yes"},files={"file":("ref.png",img.getvalue())})
            self.assertEqual(r.json(),{"task_id":"task-two"})
            self.assertEqual(call.await_args_list[0].args,("POST","/files"))
            call.assert_awaited_with("POST","/generation/image-to-model",json={"input":"file_test","model":t.MODEL})

    def test_only_download_complete_glb(self):
        url=self.prefix+"/tasks/item"
        task={"status":"running","progress":32,"task_id":"item","output":{"model_url":"https://cdn.tripo3d.ai/model.glb?signature=test"}}
        with patch.object(t,'call',AsyncMock(return_value=task)):
            self.assertEqual(self.client.get(url).json(),dict(status="running",progress=32,ready=False))
            self.assertEqual(self.client.get(url+"/model").status_code,409)
            task["status"]="success"
            self.assertEqual(self.client.get(url).json(),dict(status="success",progress=100,ready=True))
            model=(app.ROOT/"examples/Mango-Crystal.glb").read_bytes()
            with patch.object(t,'fetch_glb',AsyncMock(return_value=model)):
                self.assertEqual(self.client.get(url+"/model").content,model)
            task['output']['model_url']='http://localhost'
            self.assertEqual(self.client.get(url+"/model").status_code,502)
            task['task_id']='different'
            self.assertEqual(self.client.get(url).status_code,502)

    def test_result_file(self):
        model=(app.ROOT/"examples/Mango-Crystal.glb").read_bytes()
        task={"status":"success","task_id":"test","output":{"model_url":"https://cdn.tripo3d.ai/model.glb?sig=example"}}
        path=self.prefix+"/tasks/test/model"
        async def chunks(data):
            yield data[:10]
            yield data[10:]
        with patch.object(t,"call",AsyncMock(return_value=task)), patch.object(t,"check_dns",new_callable=AsyncMock) as lookup, patch.object(app.net.http,"get") as get:
            response=get.return_value.__aenter__.return_value
            response.content=MagicMock()
            response.status=200
            response.content.iter_chunked.side_effect=lambda size:chunks(model)
            res=self.client.get(path)
            self.assertEqual(res.content,model)
            lookup.assert_awaited_once_with("cdn.tripo3d.ai")
            self.assertNotIn("headers",get.call_args.kwargs)
            self.assertFalse(get.call_args.kwargs["allow_redirects"])
            self.assertEqual(str(get.call_args.args[0]),task["output"]["model_url"])
            with patch.object(t,"MAX_GLB",32):
                self.assertEqual(self.client.get(path).status_code,413)
            response.content.iter_chunked.side_effect=lambda size:chunks(model[:-2])
            self.assertEqual(self.client.get(path).status_code,502)
            response.status=302
            self.assertEqual(self.client.get(path).status_code,502)

    def test_failure_is_sanitized(self):
        with patch.object(app.net.http,'request') as method:
            method.return_value.__aenter__.return_value.status=401
            r=self.client.get(self.prefix+"/check")
            self.assertEqual(r.status_code,502)
            self.assertNotIn('example-not-real',r.text)
            self.assertFalse(method.call_args.kwargs['allow_redirects'])
            self.assertEqual(method.call_args.args[1],t.BASE+'/account/balance')

if __name__=="__main__":unittest.main()
