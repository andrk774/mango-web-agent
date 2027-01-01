"""Executed by each installation's Windows Python inside the disposable test folder."""
import base64
import http.client
import io
import json
import os
from pathlib import Path
import sys
import threading
from zipfile import ZIP_DEFLATED, ZipFile


def validate_av(request):
    state = request('/api/avstatus', b'{}')
    assert state['ready'] and state['full'] and state['version'] == '1.5.5', state
    assert {'main 63', 'daily 28227', 'bytecode 339'} <= set(state['databases']), state
    print('PASS ClamAV inventory', state['databases'], 'stale =', state['stale'], flush=True)
    plain = request('/api/avscan', b'Mango plain harmless note.')
    assert plain['level'] == 'info', plain
    control = io.BytesIO()
    with ZipFile(control, 'w', ZIP_DEFLATED) as archive:
        marker = b'-'.join([b'MANGO', b'CLAMAV', b'SELFTEST', b'377', b'F64EDD8F'])
        archive.writestr('sample.bin', b'\x00\x1a\r\n' + marker)
    result = request('/api/avscan', control.getvalue())
    assert result['level'] == 'high' and 'Mango.Test.Offline-377' in result['reasons'][0], result
    assert request('/api/avscan', b'')['level'] == 'unknown'
    print('PASS ClamAV ordinary file, compressed harmless test marker and empty file', flush=True)


def validate_profile(request, seed):
    from project import dump, sha

    def send(op, **fields):
        return request('/api/hub', dump(dict(op=op, **fields)))

    state = send('init')

    def perform(module, action, **data):
        return send(module, request=dict(action=action, **data), user=state['user'], epoch=state['epoch'])

    def guard(action, **fields):
        return perform('guard376', action, **fields)

    def vault(action, **fields):
        return perform('vault378', action, **fields)

    def encoded(data):
        return base64.b64encode(data).decode('ascii')

    def fixed(n):
        return encoded(bytes([n % 256]) * n)

    data = b'Mango test attachment'
    boards = {'board': {'notes': ['Звонок в 8:00']}, 'widgets': {'weather': False},
              'metrics379': {'enabled': False}}
    key = '11' * 16
    if seed:
        guard('access380', key='web', expected=True, enabled=False, approved=True)
        guard('rules', value='one.example')
        guard('rules', value='two.example')
        guard('event', entry={'title': 'Событие 38.1', 'level': 'info', 'at': 125})
        for kind in ('quarantine', 'backup'):
            guard('put', kind=kind, name=kind + '.txt', hash=sha(data), data=encoded(data))
        for k, v in boards.items():
            perform('desk378', 'put', key=k, data=v, rev=0)
        vault('create', header=fixed(76), proof=fixed(32))
        vault('put', proof=fixed(32), id=key, meta=fixed(106), data=fixed(340))

    if sys.argv[1] == 'add':
        guard('event', entry={'title': 'Событие 38.1.1', 'level': 'info', 'at': 135})
        return
    check = guard('list')
    assert check['rules'] == 'two.example' and check['previous'] == 'one.example'
    titles = [item['title'] for item in check['history']]
    assert 'Событие 38.1' in titles
    if sys.argv[1] == 'read-r3':
        assert titles.count('Событие 38.1.1') == 1
    assert sorted(i['kind'] for i in check['items']) == ['backup', 'quarantine']
    for item in check['items']:
        assert guard('get', id=item['id']) == data
    for k, v in boards.items():
        assert perform('desk378', 'get', key=k) == {'rev': 1, 'data': v}
    assert vault('header') == {'header': fixed(76)}
    assert vault('get', proof=fixed(32), id=key) == {'data': fixed(340)}
    print('PASS quarantine, backup, rules, history, desk, widgets, DPAPI vault record', flush=True)
    if not seed:
        security = guard('securityStatus')
        assert security['version'] == '38.1.1'
        assert security['policy'] == dict(web=False, model=True)
        assert security['checks'] and all(c['ok'] for c in security['checks']), security
        print('PASS security policy and integrity', security['checks'], flush=True)
        validate_av(request)


def main():
    folder = Path(__file__).resolve().parent
    seed = sys.argv[1] in ('seed', 'seed-r2')
    r3 = sys.argv[1] == 'read-r3'
    root = folder / ('Mango-38.1.1-r3' if r3 else 'Mango-38.1' if sys.argv[1] == 'seed' else 'Mango-38.1.1')
    profile = folder / 'testprofile'
    if seed:
        profile.mkdir()
    os.environ['MANGO36_HOME'] = str(profile)
    os.environ['MANGO_DEVICE_ONLY'] = '1'
    project = Path((root / 'app/project373.txt').read_text(encoding='utf-8'))
    assert project == folder / 'Mango-37.9/demo'
    assert (project / 'заметки.txt').read_text(encoding='utf-8') == 'Мои данные 38.1'
    if not seed:
        models = ['Mango-38.1', 'Mango-38.0']
        if r3:
            models.insert(0, 'Mango-38.1.1')
            assert (folder / models[0] / 'GPU-Models/added-in-3811.gguf').is_file()
            assert b'38.1.1 r3' in (root / 'app/hub37.html').read_bytes()
        assert json.loads((root / 'app/models375.json').read_bytes()) == models
        assert not (root / 'GPU-Models/local.gguf').exists()

    sys.path.insert(0, str(root / 'app'))
    import server
    app = server.Workshop(server.Project(project))
    assert app.offline
    host = server.serve(app, 0)
    thread = threading.Thread(target=host.serve_forever, daemon=True)
    thread.start()

    def request(path, data=None):
        con = http.client.HTTPConnection('127.0.0.1', host.server_port, timeout=300)
        mime = 'application/octet-stream' if path.startswith('/api/av') else 'application/json'
        headers = {'Host': host.host, 'Origin': 'http://' + host.host,
                   'Content-Type': mime, 'X-Workshop': app.key}
        try:
            con.request('GET' if data is None else 'POST', path, body=data, headers=headers)
            resp = con.getresponse()
            raw = resp.read()
            assert resp.status == 200, (path, resp.status, raw[:140])
            if data is not None and resp.getheader('Content-Type', '').startswith('application/json'):
                return json.loads(raw)
            return raw
        finally:
            con.close()

    try:
        for name in ['hub37.html', 'documents381.js']:
            assert request('/' + name) == (root / 'app' / name).read_bytes()
        print('PASS', root.name, 'project, model paths and local interface', flush=True)
        validate_profile(request, seed)
    finally:
        host.shutdown()
        thread.join()
        host.server_close()
        if hasattr(app, 'hub37'):
            app.hub37.close()
        app.sync.stop(True)


if __name__ == '__main__':
    if not __debug__ or sys.argv[1:] not in (['seed'], ['seed-r2'], ['read'], ['add'], ['read-r3']):
        raise SystemExit('Run qa/device3811_win.py instead')
    main()
