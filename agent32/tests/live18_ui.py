"""Isolated Mango Live test: synthetic sources only, no real account or OBS session."""
from daily94_ui import ROOT, server, base, sync_playwright, expect
from pathlib import Path
import tempfile,zipfile,subprocess,json,hashlib,base64
OUT=ROOT/'work/live18'
OUT.mkdir(exist_ok=True,parents=True)
errors=[]
def page(b):
 p=b.new_page(viewport={'width':1440,'height':960})
 p.set_default_timeout(12000)
 p.on('pageerror',lambda e:(print('ERROR',str(e)[:170],flush=True),errors.append(str(e))))
 p.on('console',lambda m:print(m.type,m.text[:160],flush=True) if m.type=='error' else None)
 return p
def inspect_movie(path):
 data=json.loads(subprocess.check_output(['ffprobe','-loglevel','error','-show_streams','-count_frames','-of','json',str(path)]))
 codecs={s['codec_type']:(s.get('codec_name'),s.get('nb_read_frames')) for s in data['streams']}
 print(path.name,codecs,flush=True)
 assert int(codecs['video'][1])>4 and int(codecs['audio'][1])>1
def local(b):
 p=page(b)
 requests=[]
 p.on('request',lambda r:requests.append(r.url))
 with zipfile.ZipFile(ROOT/'public/Mango-Live.zip') as z:p.set_content(z.read('Mango-Live/Mango-Live.html').decode())
 p.wait_for_selector('#program');p.wait_for_timeout(420)
 p.screenshot(path=OUT/'Live.png',full_page=True)
 p.click('#studio');p.click('[data-index="1"]')
 expect(p.locator('#current')).to_have_text('Заставка')
 p.select_option('#add','text');p.fill('#text','Проверка Mango');p.click('#done')
 p.click('#take');expect(p.locator('#current')).to_have_text('Рабочий стол')
 p.click('#studio');p.click('#props');p.click('#done')
 p.click('#rec');p.wait_for_timeout(1300);p.click('#pause');expect(p.locator('#pause')).to_have_text('Продолжить')
 p.wait_for_timeout(220);p.click('#pause');p.click('[data-index="2"]');p.wait_for_timeout(1200)
 with p.expect_download() as d:p.click('#rec')
 d.value.save_as(OUT/'Live.webm');inspect_movie(OUT/'Live.webm')
 print('record OK',flush=True)
 with p.expect_download() as d:p.click('#still')
 assert d.value.path().read_bytes()[:4]==b'\x89PNG'
 p.click('#replay');p.wait_for_timeout(1450)
 with p.expect_download() as d:p.click('#saveReplay')
 d.value.save_as(OUT/'Replay.webm');inspect_movie(OUT/'Replay.webm')
 p.click('#replay');p.click('#project')
 with p.expect_download() as d:p.click('#json')
 data=d.value.path().read_bytes()
 assert 'Проверка Mango' in data.decode()
 p.once('dialog',lambda d:d.accept())
 with p.expect_file_chooser() as f:p.click('#import')
 f.value.set_files({'name':'test.json','mimeType':'application/json','buffer':data})
 expect(p.locator('#box')).not_to_be_visible()
 p.select_option('#add','forma');p.click('#done');p.wait_for_timeout(1400)
 print('actor',p.inner_text('#notice'),flush=True)
 assert 'отключён' not in p.inner_text('#notice')
 p.screenshot(path=OUT/'Forma.png',full_page=True)
 for w in [320,390,650,800]:
  p.set_viewport_size({'width':w,'height':820});p.wait_for_timeout(100)
  print('width',w,p.evaluate('document.documentElement.scrollWidth'),flush=True)
  assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
  if w==390:p.screenshot(path=OUT/'Mobile.png',full_page=True)
 assert not [r for r in requests if r.startswith(('http:','https:'))]
 p.close()
def remote(p):
 log=[]
 def handle(ws):
  def reply(op,**d):ws.send(json.dumps(dict(op=op,d=d)))
  def digest(x):return base64.b64encode(hashlib.sha256(x.encode()).digest()).decode()
  test={'GetVersion':{'obsVersion':'TEST','availableRequests':None},
   'GetSceneList':{'currentProgramSceneName':'Test','scenes':[{'sceneName':'Test'}]},
   'GetStudioModeEnabled':{'studioModeEnabled':False},'GetSceneTransitionList':{'transitions':[]},
   'GetInputList':{'inputs':[{'inputName':'Audio'}]},'GetSceneItemList':{'sceneItems':[dict(sceneItemId=2,sceneItemEnabled=True,sourceName='Layer')]},
   'GetInputVolume':{'inputVolumeMul':1},'GetInputMute':{'inputMuted':False},'GetRecordStatus':{'outputActive':False},
   'GetStreamStatus':{'outputActive':False},'GetStats':{'activeFps':30,'cpuUsage':3,'outputSkippedFrames':0}}
  def receive(raw):
   m=json.loads(raw);d=m['d']
   if m['op']==1:
    assert d['authentication']==digest(digest('qa-local'+'salt')+'challenge')
    reply(2,negotiatedRpcVersion=1);return
   method=d['requestType'];log.append(method)
   if method=='StartRecord':test['GetRecordStatus']['outputActive']=True
   if method=='StopRecord':test['GetRecordStatus']['outputActive']=False
   reply(7,requestId=d['requestId'],requestType=method,requestStatus={'result':True,'code':100},responseData=test.get(method,{}))
  ws.on_message(receive)
  reply(0,obsWebSocketVersion='5.6.0',rpcVersion=1,authentication=dict(challenge='challenge',salt='salt'))
 p.route_web_socket('ws://127.0.0.1:4455/**',handle)
 p.reload()
 p.wait_for_selector('#program')
 p.click('#native');p.fill('#password','qa-local');p.click('#connect')
 expect(p.locator('#proPane #desk')).to_be_visible()
 expect(p.locator('#password')).to_have_value('')
 p.click('#record');expect(p.locator('#record')).to_contain_text('Стоп')
 p.click('#record');expect(p.locator('#record')).to_contain_text('Записать')
 p.click('#layers button');p.click('#inputs button');p.wait_for_timeout(300)
 p.once('dialog',lambda d:d.dismiss());p.click('#stream')
 p.click('#disconnect')
 assert {'StartRecord','StopRecord','SetInputMute','SetSceneItemEnabled'}.issubset(log) and 'StartStream' not in log
 print('OBS protocol simulator OK',flush=True)
def integrated(b):
 with tempfile.TemporaryDirectory() as tmp,server(tmp):
  p=page(b);p.goto(base+'#live');p.wait_for_selector('#program');p.wait_for_timeout(600)
  p.wait_for_timeout(1000)
  print(p.evaluate('''()=>['rail','content','main','live18'].map(k=>{const e=document.getElementById(k),s=getComputedStyle(e);return [k,s.width,e.getBoundingClientRect().x,s.marginLeft,s.getPropertyValue('--rail'),window.scrollX]})'''))
  p.screenshot(path=OUT/'Agent.png',full_page=True)
  assert p.evaluate("document.getElementById('live18').getBoundingClientRect().x>=document.getElementById('rail').getBoundingClientRect().right")
  p.click('[data-index="1"]')
  p.evaluate("""async()=>{
   const screen=document.createElement('canvas');screen.width=1280;screen.height=720;
   const g=screen.getContext('2d');
   function paint(){g.fillStyle='#233362';g.fillRect(0,0,1280,720);g.fillStyle='#ffbc60';g.font='bold 75px sans-serif';g.fillText('Mango Live',62,340);g.fillRect(65,380,200+Math.sin(performance.now()/400)*160,8)}
   paint();window.repaint=setInterval(paint,40);
   const ctx=new AudioContext(),dest=ctx.createMediaStreamDestination(),tone=ctx.createOscillator(),gain=ctx.createGain();
   tone.frequency.value=440;gain.gain.value=.1;tone.connect(gain).connect(dest);tone.start();await ctx.resume();
   window.testScreen=screen.captureStream(24);
   testScreen.addTrack(dest.stream.getAudioTracks()[0]);
   navigator.mediaDevices.getDisplayMedia=async()=>testScreen;
  }""")
  p.click('[data-add="screen"]');expect(p.locator('#notice')).to_contain_text('Экран')
  p.click('[data-add="mic"]');p.wait_for_timeout(850)
  print('mic',p.inner_text('#notice'),flush=True)
  p.click('[data-add="camera"]');p.wait_for_timeout(850)
  print('camera',p.inner_text('#notice'),flush=True)
  expect(p.locator('#mixer')).to_contain_text('Микрофон')
  expect(p.locator('#sources')).to_contain_text('Камера')
  p.click('#rec');p.wait_for_timeout(2300)
  with p.expect_download() as d:p.click('#rec')
  d.value.save_as(OUT/'Synthetic.webm');inspect_movie(OUT/'Synthetic.webm')
  pcm=subprocess.check_output(['ffmpeg','-loglevel','error','-i',str(OUT/'Synthetic.webm'),'-vn','-ac','1','-ar','8000','-f','s16le','-'])
  from array import array
  assert max(array('h',pcm))>300,'silent audio'
  p.click('#release')
  assert p.evaluate("testScreen.getTracks().every(t=>t.readyState==='ended')")
  p.evaluate("clearInterval(repaint)")
  with p.expect_file_chooser() as f:p.click('[data-add="media"]')
  f.value.set_files(OUT/'Live.webm')
  expect(p.locator('#mixer')).to_contain_text('Live.webm')
  p.click('#release')
  p.evaluate("""async()=>{window.showSaveFilePicker=async()=>{const root=await navigator.storage.getDirectory();return window.qaFile=await root.getFileHandle('test.webm',{create:true})}}""")
  p.click('#setup');p.check('#disk');p.click('#apply');p.click('#rec');p.wait_for_timeout(1850);p.click('#rec')
  expect(p.locator('#notice')).to_contain_text('сохранена на диск')
  assert p.evaluate("qaFile.getFile().then(f=>f.size)")>1000
  print('streaming write OK',flush=True)
  remote(p)
  p.click('#local')
  p.click('#nav [data-id="vault"]');expect(p.locator('#mv-open')).to_be_visible()
  p.click('#nav [data-id="live"]');expect(p.locator('#program')).to_be_visible()
  p.close()
if __name__=='__main__':
 with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage'])
  local(b);integrated(b);b.close()
 assert not errors,errors
 print('PASS',flush=True)
