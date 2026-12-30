"""Exercise Mango MCP as an unprivileged subprocess with synthetic exports only."""
import json
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest

SCRIPT = Path(__file__).resolve().parents[1] / 'local_mcp323.py'
CMD = [sys.executable, '-B', '-I', '-X', 'utf8', str(SCRIPT)]


def msg(method, ident=None, params=None):
    frame = dict(jsonrpc='2.0', method=method)
    if ident is not None:
        frame['id'] = ident
    if params is not None:
        frame['params'] = params
    return json.dumps(frame, ensure_ascii=False).encode() + b'\n'


def call(name, ident, **args):
    return msg('tools/call', ident, {'name': name, 'arguments': args})


INIT = msg('initialize', 1, {'protocolVersion': '2025-06-18', 'clientInfo':
    {'name':'Mango QA','version':'1'}, 'capabilities':{}}) + msg('notifications/initialized')


def results(frame):
    return json.loads(frame['result']['content'][0]['text'])


class TestLocalServer(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.file = Path(temp.name) / 'Инструменты.json'
        self.sample = {
            'format': 'mango-suite-323',
            'docs': {'items': [
                {'title':'Образец', 'version':'1', 'body':'Первая версия'},
                {'title':'Образец', 'version':'2', 'body':'п'*2000+'Скидка на товар'+'я'*2000}]},
            'browser': {'items': [{'title':'Страница','body':
                '<head><title>SECRET</title></head><article>Откройте <b>обзор</b>.'
                '<script>SECRET</script><style>SECRET</style><nav>SECRET</nav><p hidden>SECRET</p>'
                '<img src="https://invalid.example/SECRET"></article>'}]},
            'tables': {'items': [{'title':'Цены','columns':['Товар','Цена'],'rows':[['SECRET','9000']]}]},
            'projects': {'items': [{'title':'Сайт','body':'<h1>Обзор</h1><img id="x"><button id="x">SECRET</button>'
                '<script>SECRET</script><a></a>','versions':[{'title':'SECRET'}]}]},
            'sales': {'ads':[{'title':'SECRET'}]},
            'studio': {'preset':{'image':'SECRET'}}
        }
        self.write()

    def write(self):
        self.file.write_text(json.dumps(self.sample, ensure_ascii=False),encoding='utf-8')

    def run_cmd(self, *args, raw=b'', ok=True):
        result = subprocess.run([*CMD,'--snapshot',str(self.file),*args],input=raw,
                                stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=15)
        self.assertEqual(result.returncode == 0,ok,result.stderr)
        self.assertNotIn(b'SECRET',result.stdout+result.stderr)
        if not ok:
            self.assertEqual(result.stdout,b'')
            return []
        self.assertFalse(result.stderr)
        self.assertTrue(all(len(line)<=65536 for line in result.stdout.splitlines()))
        return [json.loads(line) for line in result.stdout.splitlines()]

    def test_default(self):
        data = msg('tools/list',0)+INIT+msg('ping','a')+msg('notifications/cancelled')
        data += msg('tools/list',2)+call('search_docs',3,query='скИДка',version='2')
        data += call('table_schema',4)+call('sales',5)+msg('files/read',6)
        out = self.run_cmd(raw=data)
        self.assertEqual([r['id'] for r in out],[0,1,'a',2,3,4,5,6])
        self.assertIn('error',out[0])
        self.assertEqual(out[1]['result']['protocolVersion'],'2025-06-18')
        self.assertEqual(out[2]['result'],{})
        self.assertEqual([t['name'] for t in out[3]['result']['tools']],['search_docs'])
        row = results(out[4])['items'][0]
        self.assertEqual(row['version'],'2')
        self.assertIn('Скидка',row['excerpt'])
        self.assertEqual(len(row['excerpt']),800)
        self.assertEqual(row['nextOffset'],row['offset']+800)
        for frame in out[5:]:
            self.assertIn('error',frame)

    def test_share(self):
        out = self.run_cmd('--share','tables','browser','projects',
            raw=INIT+msg('tools/list',2)+call('read_pages',3,query='обзор')+
                call('table_schema',4,query='Товар')+call('inspect_projects',5)+call('search_docs',6))
        self.assertEqual(len(out[1]['result']['tools']),3)
        self.assertIn('Откройте обзор',results(out[2])['items'][0]['excerpt'])
        self.assertEqual(results(out[3])['items'],[dict(title='Цены',rowCount=1,columns=['Товар','Цена'])])
        info = results(out[4])['items'][0]
        self.assertEqual(info['previousRevisions'],1)
        for key in ('h1','scripts','buttons','missingAlt','duplicateIds','emptyLinks'):
            self.assertEqual(info['markup'][key],1)
        self.assertIn('error',out[5])

    def test_bad_arguments_and_recovery(self):
        raw = INIT
        for i, args in enumerate([dict(path='/outside'),dict(query='b'*161),dict(offset=-1),dict(limit=True),
                                  dict(limit=11),dict(version='x'*81),dict(url='http://invalid.example/')]):
            raw += call('search_docs',10+i,**args)
        raw += b'bad json\n[]\n'+b'x'*23000+b'\n'+b'{"method":0,"method":1}\n'
        raw += msg('ping',77)
        out = self.run_cmd(raw=raw)
        self.assertEqual(len(out),13)
        self.assertTrue(all('error' in frame for frame in out[1:-1]))
        self.assertEqual(out[-1]['id'],77)

    def test_cli(self):
        before = self.file.read_bytes()
        out, = self.run_cmd('--call','search_docs','--query','обРАзец','--version','2','--offset','2000')
        self.assertTrue(out['items'][0]['excerpt'].startswith('Скидка'))
        self.run_cmd('--call','table_schema',ok=False)
        self.run_cmd('--share','sales',ok=False)
        self.run_cmd('--share','docs','--call','search_docs','--limit','100',ok=False)
        self.assertEqual(self.file.read_bytes(),before)
        no_path = subprocess.run(CMD,input=b'',capture_output=True,timeout=15)
        self.assertNotEqual(no_path.returncode,0)

    def test_reject_bad_backup(self):
        self.file.write_bytes(b'not JSON')
        self.run_cmd(ok=False)
        self.sample['format']='another-app'
        self.write()
        self.run_cmd(ok=False)
        with self.file.open('wb') as f:
            f.truncate(8*1024*1024+1)
        self.run_cmd(ok=False)

    def test_size(self):
        self.sample['docs']['items']=[{'title':'Товар', 'version':'3', 'body':'🔎'*2000} for _ in range(20)]
        self.write()
        out = self.run_cmd(raw=INIT+call('search_docs',2,limit=10))
        reply = out[1]['result']['content'][0]['text']
        self.assertLessEqual(len(reply.encode()),24000)
        self.assertTrue(json.loads(reply)['truncated'])


if __name__ == '__main__':
    unittest.main()
