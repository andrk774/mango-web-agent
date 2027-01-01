"""Executed by each installation's Windows Python inside the disposable test folder."""
import base64
import http.client
import io
import json
import os
from pathlib import Path
import sys
import threading
import wave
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

    check = guard('list')
    assert check['rules'] == 'two.example' and check['previous'] == 'one.example'
    titles = [item['title'] for item in check['history']]
    assert 'Событие 38.1' in titles
    assert sorted(i['kind'] for i in check['items']) == ['backup', 'quarantine']
    for item in check['items']:
        assert guard('get', id=item['id']) == data
    for k, v in boards.items():
        assert perform('desk378', 'get', key=k) == {'rev': 1, 'data': v}
    assert vault('header') == {'header': fixed(76)}
    assert vault('get', proof=fixed(32), id=key) == {'data': fixed(340)}
    print('PASS quarantine, backup, rules, history, desk, widgets, DPAPI vault record', flush=True)
    security = guard('securityStatus')
    assert security['version'] == ('38.2.1' if seed else '38.3')
    assert security['policy'] == dict(web=False, model=True)
    assert security['checks'] and all(c['ok'] for c in security['checks']), security
    print('PASS', security['version'], 'security policy and integrity', security['checks'], flush=True)
    if sys.argv[1] in ('seed', 'read'):
        validate_av(request)

    # A real PNG, a timeline entry and its content-addressed media chunk.
    png = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=')
    asset = '12' * 12
    clip = dict(id='23' * 12, asset=asset, lane=0, start=0, len=3, offset=0, speed=1, volume=1,
                x=0, y=0, zoom=1, fit='cover', mask='none', effect='none', key='', threshold=.3,
                transition='cut', opacity=1, fade=0, text='', font=7, ink='#ffffff', style='label')
    timeline = dict(version=382, name='Проверка черновика', ratio='16:9', color='#10121b', clips=[clip])
    media = [dict(id=asset, name='Кадр.png', size=len(png), type='image/png')]
    doc = json.dumps(dict(project=timeline, media=media), ensure_ascii=False)
    key = sha(png)
    auth = dict(user=state['user'], epoch=state['epoch'])

    def video(action, **fields):
        return send('video382', **auth, action=action, **fields)

    # Seed a separate backup containing audio, so retaining just the current chunks cannot pass.
    sound = io.BytesIO()
    with wave.open(sound, 'wb') as track:
        track.setparams((1, 2, 16000, 0, 'NONE', 'NONE'))
        track.writeframes(bytes(16000))
    wav = sound.getvalue()
    backup_key = sha(wav)
    backup_clip = dict(clip, lane=2, len=0.5)
    backup_project = dict(timeline, name='Сохранить прежнюю версию', clips=[backup_clip])
    backup_media = [dict(id=asset, name='Речь.wav', size=len(wav), type='audio/wav')]
    backup_doc = json.dumps(dict(project=backup_project, media=backup_media), ensure_ascii=False)
    if seed:
        assert video('load') == {'rev': 0, 'chunks': []}
        assert video('put', rev=0, key=backup_key, data=encoded(wav)) == {}
        assert video('commit', rev=0, doc=backup_doc, chunks=[backup_key]) == {'rev': 1}
        assert video('put', rev=1, key=key, data=encoded(png)) == {}
        assert video('commit', rev=1, doc=doc, chunks=[key], backup=True) == {'rev': 2}
        stale = dict(op='video382', action='commit', rev=1, doc='{}', chunks=[], **auth)
        assert 'error' in request('/api/hub', dump(stale), status=400)
    if sys.argv[1] != 'reopen':
        assert video('load') == dict(rev=2, doc=doc, chunks=[key])
        assert video('get', rev=2, key=key) == png
    rev = 2
    if sys.argv[1] in ('edit', 'reopen'):
        timeline.update(name='Новая редакция')
        clip.update(start=1, len=2)
        edited = json.dumps(dict(project=timeline, media=media), ensure_ascii=False)
        if sys.argv[1] == 'edit':
            assert video('commit', rev=2, doc=edited, chunks=[key]) == {'rev': 3}
        rev = 3
        assert video('load') == dict(rev=rev, doc=edited, chunks=[key])
        assert video('get', rev=rev, key=key) == png
    assert video('previous', rev=rev) == dict(rev=1, doc=backup_doc, chunks=[backup_key])
    assert video('get', rev=rev, key=backup_key, previous=True) == wav
    print('PASS current PNG draft and previous WAV project', sys.argv[1], flush=True)


def main():
    folder = Path(__file__).resolve().parent
    seed = sys.argv[1] == 'seed'
    old = folder / 'Mango-38.2.1'
    root = old if seed else folder / 'Mango-38.3'
    profile = folder / 'testprofile'
    if seed:
        profile.mkdir()
    os.environ['MANGO36_HOME'] = str(profile)
    os.environ['MANGO_DEVICE_ONLY'] = '1'
    project = Path((root / 'app/project373.txt').read_text(encoding='utf-8'))
    assert project == folder / 'Mango-37.9/demo'
    assert (project / 'заметки.txt').read_text(encoding='utf-8') == 'Мои данные 38.1'
    if not seed:
        models = [old.name, 'Mango-38.0']
        assert json.loads((root / 'app/models375.json').read_bytes()) == models
        assert (old / 'GPU-Models/local.gguf').is_file()
        assert (folder / models[1] / 'GPU-Models/earlier.gguf').is_file()
        assert not (root / 'GPU-Models/local.gguf').exists()
        assert b'38.3' in (root / 'app/hub37.html').read_bytes()

    sys.path.insert(0, str(root / 'app'))
    import server
    app = server.Workshop(server.Project(project))
    assert app.offline
    host = server.serve(app, 0)
    thread = threading.Thread(target=host.serve_forever, daemon=True)
    thread.start()

    def request(path, data=None, status=200):
        con = http.client.HTTPConnection('127.0.0.1', host.server_port, timeout=300)
        mime = 'application/octet-stream' if path.startswith('/api/av') else 'application/json'
        headers = {'Host': host.host, 'Origin': 'http://' + host.host,
                   'Content-Type': mime, 'X-Workshop': app.key}
        try:
            con.request('GET' if data is None else 'POST', path, body=data, headers=headers)
            resp = con.getresponse()
            raw = resp.read()
            assert resp.status == status, (path, resp.status, raw[:140])
            if data is not None and resp.getheader('Content-Type', '').startswith('application/json'):
                return json.loads(raw)
            return raw
        finally:
            con.close()

    try:
        assets = ['hub37.html', 'documents381.js']
        if sys.argv[1] in ('seed', 'read'):
            assets.extend(['video382.css', 'video382.js', 'video-core382.js', 'video-render382.js',
                           'video-zip382.js', 'video-speech382.js', 'video-vosk382.js', 'video-ru382.tar.gz'])
        if sys.argv[1] == 'read':
            assets.extend(['center383.js', 'center383.css', 'voice383.js', 'mesh383.js', 'hub383.js'])
        for name in assets:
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
    if not __debug__ or sys.argv[1:] not in (['seed'], ['read'], ['edit'], ['reopen']):
        raise SystemExit('Run qa/device383_win.py instead')
    main()
