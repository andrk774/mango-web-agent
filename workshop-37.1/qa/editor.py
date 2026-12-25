"""Local OpenVSCode Server integration. Uses a fresh, self-created project and a real GGUF."""
import os,sys,json,zipfile,tempfile,subprocess,socket,time,signal,secrets
from pathlib import Path
from playwright.sync_api import sync_playwright
q=Path(__file__).resolve().parents[1]
bin=Path(os.environ['OVS36'])/'bin/openvscode-server'
with tempfile.TemporaryDirectory(dir=bin.parents[2]) as tmp:
    root=Path(tmp);home=root/'home';base=root/'data';ext=root/'extensions';user=root/'user';project=root/'demo'
    for p in [home,base/'Machine',ext,user/'User',project]:p.mkdir(parents=True)
    cfg={'mango35.localEditor':True,'mango35.model':os.environ['W']+'/desktop/models/qwen.gguf','mango35.python':sys.executable,'mango35.deviceOnly':True,'telemetry.telemetryLevel':'off','extensions.autoCheckUpdates':False,'updates.mode':'none','workbench.startupEditor':'none','editor.inlineSuggest.enabled':True,'editor.quickSuggestions':False,'workbench.tips.enabled':False}
    for file in [base/'Machine/settings.json',user/'Machine/settings.json',user/'User/settings.json',base/'data/Machine/settings.json']:
        file.parent.mkdir(parents=True,exist_ok=True);file.write_text(json.dumps(cfg))
    code=project/'sample.py';code.write_text('def add_numbers(a, b):\n    ')
    with zipfile.ZipFile(Path(os.environ['F'])/'Mango-Workshop-36.4.vsix') as z:z.extractall(ext)
    with socket.socket() as sock:
        sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
    token=secrets.token_urlsafe(22);url=f'http://127.0.0.1:{port}/?tkn={token}&folder={project}'
    with (root/'out.log').open('w') as log:
        proc=subprocess.Popen([str(bin),'--host','127.0.0.1','--port',str(port),'--connection-token',token,'--server-data-dir',str(base),'--user-data-dir',str(user),'--extensions-dir',str(ext),'--disable-telemetry','--disable-workspace-trust'],env=dict(os.environ,HOME=str(home),TMPDIR=str(root)),stdout=log,stderr=log,start_new_session=True)
        try:
            for _ in range(60):
                if proc.poll()!=None:raise RuntimeError('server stopped')
                try:socket.create_connection(('127.0.0.1',port),timeout=.2).close();break
                except OSError:time.sleep(.3)
            with sync_playwright() as pw:
                browser=pw.chromium.launch(executable_path='/usr/bin/chromium')
                page=browser.new_page(viewport=dict(width=1400,height=900));page.set_default_timeout(19000)
                page.route('**/*',lambda r:r.continue_() if r.request.url.startswith('http://127.0.0.1:') else r.abort())
                key=page.keyboard
                try:
                    page.goto(url);page.locator('.monaco-workbench').wait_for(timeout=40000);page.wait_for_timeout(3600)
                    key.press('Control+p');page.wait_for_timeout(500);key.type('sample.py')
                    page.wait_for_timeout(1200);key.press('Enter')
                    page.locator('.view-lines').filter(has_text='add_numbers').first.wait_for()
                    key.press('Control+End');key.press('Control+Shift+p');page.wait_for_timeout(500)
                    key.insert_text('Mango 36.4');page.wait_for_timeout(1200)
                    page.get_by_text('Предложить строку локально',exact=False).first.click()
                    page.get_by_text('Передать',exact=True).first.click(timeout=12500)
                    print('Editor: command + real preview OK',flush=True)
                    page.wait_for_selector('.ghost-text-decoration, .ghost-text, .ghost-text-decoration-preview',timeout=36000)
                    key.press('Tab');page.wait_for_timeout(400);key.press('Control+s');page.wait_for_timeout(1200)
                    print('After Tab:',repr(code.read_text())[:160],flush=True)
                    assert code.read_text().strip()!='def add_numbers(a, b):'
                    print('OpenVSCode real Tab OK')
                except Exception:
                    print(page.locator('body').inner_text()[-630:].replace(token,'[hidden]'))
                    raise
                finally:browser.close()
        finally:
            if proc.poll()==None:
                os.killpg(proc.pid,signal.SIGTERM)
                try:proc.wait(timeout=5)
                except subprocess.TimeoutExpired:os.killpg(proc.pid,signal.SIGKILL);proc.wait()
            for line in (root/'out.log').read_text().splitlines():
                if 'error' in line.lower() and 'mango' in line.lower():print(line.replace(token,'[hidden]')[:140])
