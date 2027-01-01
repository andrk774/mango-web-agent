"""Browser ↔ local TCP bridge ↔ two Kotlin Messenger codecs.

Run from workshop-37.1 with Playwright, JDK 17+, Chromium and a checkout of
andrk774/mango-messenger. Compile mesh383Peer.kt with its MeshProtocol.kt
using kotlinc -include-runtime -d peer.jar; then pass peer.jar as argv[1].
Alternatively supply the peer and Kotlin runtime on a Java class path.
This test does not need or contact a physical phone.
"""
import ipaddress
import json
import os
import re
from pathlib import Path
import subprocess
import sys
import tempfile
import threading
from unittest.mock import patch
from playwright.sync_api import sync_playwright, expect

APP = Path(__file__).resolve().parents[1] / 'app'
sys.path.insert(0, str(APP))
import mesh383
import server


def run(page, peer, http):
    port, code = peer.stdout.readline().strip().split()
    errors, requests = [], []
    page.on('pageerror', lambda e: errors.append(str(e)))

    def local_only(route):
        r = route.request
        if not r.url.startswith(('http://'+http.host+'/', 'data:', 'blob:')):
            errors.append('unexpected request')
            route.abort()
            return
        if r.url.endswith('/api/hub') and r.method == 'POST':
            d = r.post_data_json
            if d.get('op') == 'mesh':
                payload = json.dumps(d, ensure_ascii=False)
                if any(word in payload for word in (code, 'Встреча', 'Тест 💻')):
                    errors.append('unexpected plaintext')
                requests.append(d['action'])
        route.continue_()

    page.route('**/*', local_only)
    page.on('dialog', lambda dialog: dialog.accept())
    page.goto('http://'+http.host+'/hub37.html#'+http.app.key)
    page.wait_for_function('()=>state37 && !!window.center383Controller')
    page.click('[data-page=center383]')
    page.click('#center383 .mc-nav button:text-is("Mesh")')
    area = page.locator('.mesh383')

    def button(label):
        return area.get_by_role('button', name=label, exact=True)

    line = page.locator('#mesh383Text')
    messages = area.get_by_role('log')
    status = area.get_by_role('status')
    page.fill('#mesh383Alias', 'Тест 💻')
    page.fill('#mesh383Address', f'127.0.0.1:{port}')
    page.fill('#mesh383Code', 'bad')
    button('Подключиться по Wi-Fi').click()
    expect(status).to_contain_text('43 символа')
    assert not requests
    page.fill('#mesh383Code', code)
    button('Подключиться по Wi-Fi').click()
    send = button('Отправить')
    expect(send).to_be_enabled()
    assert not page.locator('#mesh383Code').input_value()
    assert area.evaluate('el=>el.scrollWidth <= el.clientWidth+1')
    line.fill('👋' * 800)
    send.click()
    expect(area.locator('small')).to_contain_text('Сократите')
    assert requests.count('send') == 0
    line.fill('Встреча в 17:00 👋\nНа площади')
    send.click()
    expect(messages).to_contain_text('Согласен 👍 <b>тест</b>')
    assert not messages.locator('b').count()
    expect(messages.locator(':scope > div')).to_have_count(2)
    line.fill('Проверка связи')
    line.press('Enter')
    expect(messages).to_contain_text('Связь восстановлена', timeout=10000)
    expect(messages.locator(':scope > div')).to_have_count(4)
    assert requests.count('send') == 2
    stored = page.evaluate('JSON.stringify([localStorage,sessionStorage])')
    assert not any(word in stored for word in (code, 'Встреча', 'Тест 💻'))
    assert area.evaluate('el=>el.scrollWidth <= el.clientWidth+1')
    http.app.offline = True
    expect(messages).to_be_hidden(timeout=5000)
    assert 'Связь восстановлена' not in area.text_content()
    page.evaluate('MangoMesh383.lock()')
    expect(messages).to_be_hidden()
    assert not area.locator('[role=log]').text_content()
    assert not page.locator('#mesh383Alias').input_value()
    expect(button('Подключиться по Wi-Fi')).to_be_enabled()
    assert peer.wait(timeout=4) == 0
    assert 'close' in requests and http.app.hub37.mesh383 is None
    with patch.object(mesh383, 'Link') as connect:
        page.fill('#mesh383Alias', 'Test')
        page.fill('#mesh383Address', f'127.0.0.1:{port}')
        page.fill('#mesh383Code', code)
        button('Подключиться по Wi-Fi').click()
        expect(status).to_contain_text(re.compile('сеть|только на устройстве', re.I), timeout=5000)
        connect.assert_not_called()
    assert not errors, errors
    print('PASS WebCrypto and original MeshProtocol.kt, A→B→C, emoji, duplicate suppression, '
          'size guard, TCP reconnect, no automatic resend, profile lock')


def main(classpath):
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw, patch.dict(os.environ):
        root = Path(tmp).resolve()
        os.environ['MANGO36_HOME'] = str(root/'profile')
        project = root/'project'
        project.mkdir()
        app = server.Workshop(server.Project(project))
        http = server.serve(app)
        threading.Thread(target=http.serve_forever, daemon=True).start()
        opts = {'channel': 'msedge'} if sys.platform == 'win32' else {
            'executable_path': os.environ.get('CHROMIUM', '/usr/bin/chromium')}
        browser = pw.chromium.launch(**opts)
        page = browser.new_page(viewport={'width':390, 'height':830})
        peer = subprocess.Popen(['java', '-cp', classpath, 'Mesh383PeerKt'],
                                stdout=subprocess.PIPE, text=True)
        try:
            with patch.object(mesh383, '_NETWORKS', (ipaddress.ip_network('127.0.0.0/8'),)):
                run(page, peer, http)
        finally:
            page.close()
            http.shutdown()
            if getattr(app, 'hub37', None):
                app.hub37.close()
            app.sync.close_event.set()
            app.sync.stop(True)
            app.agent.close()
            http.server_close()
            if peer.poll() is None:
                peer.terminate()
            peer.wait(timeout=5)
            browser.close()


if __name__ == '__main__':
    main(sys.argv[1])
