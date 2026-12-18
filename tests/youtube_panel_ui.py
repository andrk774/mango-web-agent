"""Exercise the actual panel HTML/JS with offline Chrome API stand-ins. No profile, internet or installs."""
import tempfile
from pathlib import Path
import json
import io
import zipfile
import daily94_ui as host
from playwright.sync_api import sync_playwright, expect

host.port=3073
base="http://127.0.0.1:3073/agent/"
folder=Path(__file__).resolve().parents[1]/'youtube-panel'
with tempfile.TemporaryDirectory() as tmp, host.server(tmp), sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium')
    ctx=browser.new_context(viewport=dict(width=340,height=760))
    package=base+'Mango-YouTube-Panel.zip'
    assert ctx.request.get(package+'?origin=https://*').status==400
    site='https://mango-test--3000--preview.chatgpt.site'
    response=ctx.request.get(package+'?origin='+site)
    assert response.ok
    with zipfile.ZipFile(io.BytesIO(response.body())) as z:
        manifest=json.loads(z.read('manifest.json'))
        assert set(z.namelist())=={p.name for p in folder.iterdir() if p.is_file()}
        assert manifest['permissions']==['sidePanel']
        assert not manifest.get('host_permissions') and not manifest.get('externally_connectable')
        assert manifest['content_scripts'][0]['matches']==[site+'/agent/*']
        assert manifest['content_scripts'][1]['matches']==['https://www.youtube.com/*']
        for name in z.namelist():
            if name!='manifest.json':assert z.read(name)==(folder/name).read_bytes()
    p=ctx.new_page()
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.add_init_script("""window.calls=[];
    window.chrome={...window.chrome,
      tabs:{query:async()=>[{id:32}],create:async t=>calls.push(t.url),
        update:async (id,t)=>calls.push(t.url),sendMessage:async()=>window.state},
      runtime:{getManifest:()=>({content_scripts:[{matches:['https://mango-test--3000--preview.chatgpt.site/agent/*']}]})}
    }""")
    def fixture(route):
        name=route.request.url.split('/')[-1]
        assert name in ('panel.html','url.js','panel.css','panel.js','bridge.js','worker.js','playback.js')
        route.fulfill(path=folder/name)
    p.route(base+'fixture/*',fixture)
    p.goto(base+'fixture/panel.html')
    p.fill('input','tea and coffee')
    p.press('input','Enter')
    p.wait_for_function('calls.length===1')
    assert p.evaluate('calls[0]')=='https://www.youtube.com/results?search_query=tea%20and%20coffee'
    p.fill('input','https://www.youtube.com.evil.test/watch?v=AbCDef01234')
    p.press('input','Enter')
    p.wait_for_timeout(180)
    assert p.evaluate('calls.length')==1
    p.evaluate("window.state={youtube:true,playing:true,time:1,frames:5}")
    p.wait_for_timeout(1250)
    expect(p.locator('#status')).not_to_contain_text('Идёт воспроизведение')
    p.evaluate("window.state={youtube:true,playing:true,time:2,frames:30}")
    expect(p.locator('#status')).to_contain_text('Идёт воспроизведение')
    p.evaluate("window.state={youtube:true,playing:false,time:2,frames:30}")
    expect(p.locator('#status')).to_contain_text('Пауза')
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    # Check the worker's sender and URL restrictions. Chrome itself is managed.
    p.evaluate("""()=>{
      window.importScripts=()=>{};
      chrome.runtime.id="mango";
      chrome.runtime.onMessage={addListener:cb=>window.listener=cb};
      chrome.sidePanel={open:async({windowId})=>calls.push(windowId),setPanelBehavior:()=>{}};
    }""")
    p.add_script_tag(url=base+'fixture/worker.js')
    p.evaluate("""async()=>{
      const sender={tab:{windowId:8},frameId:0,id:'mango',url:'https://mango-test--3000--preview.chatgpt.site/agent/'};
      const event={type:'open-youtube',url:'https://youtube.com/'};
      await new Promise(resolve=>listener(event,sender,resolve));
      listener({...event,url:'https://evil.test/'},sender,()=>{});
      listener(event,{...sender,url:'https://example.org/agent/'},()=>{});
      listener({...event,url:'https://www.youtube.com/redirect?q=1'},sender,()=>{});
    }""")
    assert p.evaluate('calls.slice(1)')==[8,'https://www.youtube.com/']
    # Real decoding and frame counts from the bundled four-second clip.
    p.evaluate("""()=>{
      const box=document.createElement('div');
      box.id='movie_player';
      box.innerHTML='<video controls muted playsinline src="../video-demo.mp4"></video>';
      document.body.append(box);
    }""")
    p.add_script_tag(url=base+'fixture/playback.js')
    p.evaluate("""()=>{
      chrome.tabs.sendMessage=async()=>new Promise(resolve=>listener({type:'playback'},{id:'mango'},resolve));
      return document.querySelector('video').play();
    }""")
    expect(p.locator('#status')).to_contain_text('Идёт воспроизведение')
    assert float(p.locator('#frames').inner_text())>0
    print('Offline H.264 test clip at',p.locator('#elapsed').inner_text(),'frames',p.locator('#frames').inner_text())
    p.evaluate("document.querySelector('video').pause()")
    expect(p.locator('#status')).to_contain_text('Пауза')
    p.goto(base+'#browser')
    p.evaluate("""window.chrome.runtime={sendMessage:async v=>{calls.push(v.url);return {ok:true}}}""")
    p.add_script_tag(url=base+'fixture/bridge.js')
    p.fill('#br-omni','youtube.com')
    p.press('#br-omni','Enter')
    p.wait_for_function("calls.length===1")
    assert p.evaluate('calls')==['https://youtube.com/']
    assert not p.locator('#md-route').count()
    assert not errors,errors
    browser.close()
print('Mango YouTube panel ZIP, trusted address input, local playback state and URL restrictions passed (mock Chrome APIs)')

