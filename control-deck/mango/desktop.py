"""Prepare a PhoneBox v0.12.0 agent tree. Reruns refresh the embedded desktop UI."""
from pathlib import Path
import re, json, shutil
base = Path(__file__).resolve().parent
agent = Path('agent/PhoneBox.Agent')
def replace(name, old, new):
    f=agent/name
    text=f.read_text()
    if old not in text: raise ValueError((name, old))
    f.write_text(text.replace(old,new))
for f in ('mango.html','deck.js','mango.svg'):
    shutil.copyfile(base/f,agent/f)
shutil.copyfile(base/'mango.ico',agent/'phonebox.ico')
if 'MangoControlDeck' in (agent/'PhoneBox.Agent.csproj').read_text():
    exit()

widgets = {w['type']:w for w in json.loads((agent/'widgets.json').read_text())}
templates=json.loads((agent/'templates.json').read_text())
assert len(widgets)==167 and len(templates)==36
def tile(kind,x,y,w,h,**opts):
    meta=widgets[kind]
    assert 0<=x<=12-w and 0<=y<=6-h and w>=meta['minW'] and h>=meta['minH'],kind
    return dict(type=kind,x=x,y=y,w=w,h=h,options=opts)
def panel(key,title,icon,description,*tiles):
    occupied=set()
    for n,t in enumerate(tiles):
        cells={(x,y) for x in range(t['x'],t['x']+t['w']) for y in range(t['y'],t['y']+t['h'])}
        assert not occupied.intersection(cells), key
        occupied.update(cells)
    return dict(id='mango-'+key,title=title,icon=icon,desc=description,widgets=tiles)
pages=[
    panel('home','Пульт','🥭','Воспроизведение, громкость и состояние компьютера',
          tile('media',0,0,7,4,showVolume=False,lyrics=False),
          tile('volume',7,0,3,4),tile('microphone',10,0,2,4,title='Микрофон'),
          tile('clock',0,4,4,2,status=False,weather=False,date=True),
          tile('stat',4,4,3,2,metric='cpu'),tile('stat',7,4,3,2,metric='ram'),tile('pagebuttons',10,4,2,2,ids=['mango-touch','mango-work'],labels=['Мышь','Работа'])),
    panel('touch','Ввод','🖱️','Тачпад, жесты и цифровые клавиши',
          tile('trackpad',0,0,8,6,control=True),tile('numpad',8,0,4,6,control=True)),
    panel('work','Работа','🗂️','Быстрые действия и управление окнами',
          tile('shortcuts',0,0,7,6),tile('desktops',7,0,5,3,title='Рабочие столы'),tile('system-keys',7,3,5,3,title='Клавиши')),
    panel('audio','Звук','🎚️','Громкость приложений, выход звука и плеер',
          tile('audio-mixer',0,0,7,6,title='Микшер'),tile('audio-outputs',7,0,5,3,title='Куда играть'),tile('media-remote',7,3,5,3,title='Плеер')),
    panel('talk','Презентация','📽️','Слайды, таймер и заметки',
          tile('presentation',0,0,7,4,title='Слайды'),tile('meeting-timer',0,4,7,2,title='Таймер'),tile('note',7,0,5,6,text='План выступления')),
    panel('stats','Система','📊','Загрузка процессора, память и процессы',
          tile('chart',0,0,5,3,metrics=['cpu']),tile('chart',0,3,5,3,metrics=['ram']),tile('processes',5,0,7,6,allowKill=False)),
]
def dump(f,d):
    f.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n')
dump(agent/'templates.json', templates+pages)
for f in agent.glob('config.default*.json'):
    cfg=json.loads(re.sub('(?m)^ *//.*','',f.read_text()))
    cfg.update(updates={'auto':False},mangoExternal=False)
    cfg['claude']['phoneApprovals']=False
    cfg['ping']['host']=''
    cfg['display'].update(language='ru',theme='midnight',newYearShow=False,pageBar='bar',idleReturnSec=0)
    cfg['night']['enabled']=False
    cfg['pages']=[{k:v for k,v in p.items() if k!='desc'} for p in pages]
    labels={'explorer':'Файлы','files':'Файлы','calc':'Калькулятор','settings':'Настройки','taskmgr':'Процессы','monitor':'Процессы','snip':'Снимок','mute':'Без звука'}
    cfg['shortcuts']=[dict(s,label=labels[s['id']]) for s in cfg['shortcuts'] if s['id'] in labels]
    dump(f,cfg)

# Isolated preferences and tray. The protocol version stays compatible with the forked client.
for file in agent.rglob('*'):
    if file.suffix in ('.cs','.sh') and 'obj' not in file.parts:
        text=file.read_text()
        if 'net.oxog.phonebox.deskpanel' in text: file.write_text(text.replace('net.oxog.phonebox.deskpanel','org.mango.controldeck'))
replace('AppPaths.cs','const string AppName = "PhoneBox"','const string AppName = "MangoControlDeck"')
replace('AgentEndpoint.cs',r'Local\PhoneBox.Agent',r'Local\MangoControlDeck.Agent')
replace('AgentEndpoint.cs','127.0.0.1:{Port}/"','127.0.0.1:{Port}/deck"')
replace('Tray.cs','"PhoneBox"','"Mango Control Deck"')
replace('Tray.cs','PhoneBox {AppPaths.Version}','Mango Control Deck · 1.0')
replace('Tray.cs','PhoneBox agent','Mango Control Deck')
replace('PhoneBox.Agent.csproj','<AssemblyName>PhoneBoxAgent</AssemblyName>','<AssemblyName>MangoControlDeck</AssemblyName>\n    <Product>Mango Control Deck</Product>')
replace('PhoneBox.Agent.csproj','<EmbeddedResource Include="settings.html"', ''.join(f'<EmbeddedResource Include="{k}" LogicalName="{k}" />\n    ' for k in ('mango.html','deck.js','mango.svg'))+'<EmbeddedResource Include="settings.html"')
replace('Config.cs','public WeatherConfig Weather','public bool MangoExternal { get; set; }\n    public WeatherConfig Weather')
replace('Config.cs','weather = Weather,','weather = Weather,\n        mangoExternal = MangoExternal,')
replace('Config.cs','c.Updates ??= new();','c.Updates ??= new();\n        c.Updates.Auto = false; // Mango has its own builds and signing key.')
replace('Config.cs','public bool Auto { get; set; } = true;', 'public bool Auto { get; set; } = false;')
replace('Program.cs', 'if (args.Contains("--open-settings"))','if (args.Contains("--open-settings") || (OperatingSystem.IsWindows() && !configExisted && !args.Contains("--restart") && !endpoint.FromArgument))')
replace('Pairing.cs','https://ersinkoc.github.io/phonebox/pair/#v=1','mangodeck://pair?v=1')
replace('Program.cs','var lanCfg = configStore.Get().Lan;','var mangoExternal = configStore.Get().MangoExternal;\nvar lanCfg = configStore.Get().Lan;')
replace('Program.cs','app.Use(gate.InvokeAsync);','app.Use(gate.InvokeAsync);\n'+(base/'routes.cs.inc').read_text())
# Optional remote account integrations need explicit consent. Keep local LAN services (MQTT, OBS, etc.) available.
for cls in ('QuotaMonitor','GitHubMonitor','GitHubStars','SteamMonitor','SlackMonitor','TrelloMonitor','DiscordMonitor'):
    old='AddMonitor<'+cls+'>(builder.Services);'
    replace('Program.cs',old,'if (mangoExternal) '+old+' else builder.Services.AddSingleton<'+cls+'>();')
replace('Program.cs','AddMonitor<UpdateService>(builder.Services);','builder.Services.AddSingleton<UpdateService>();')
# Upstream release checks must never overwrite this fork or instruct users to install a separate vendor's APK.
p=agent/'Program.cs'
s=p.read_text()
i=s.index('    var apk = $"https://github.com/ersinkoc')
s=s[:i]+s[s.index('    return Results.Json',i):]
s=s.replace('        app = apk,\n        appQr = PairingCodes.Svg(apk),','')
i=s.index('app.MapPost("/api/phone/install"')
s=s[:i]+'''app.MapPost("/api/phone/install", () => Results.BadRequest(new { error = "Установите APK Mango из комплекта на телефоне." }));
'''+s[s.index('WifiAdb.Map(app);',i):]
i=s.index('app.MapPost("/api/update/check"')
s=s[:i]+'''app.MapPost("/api/update/check", (UpdateService upd) => Results.Json(upd.Status()));
app.MapGet("/api/update/changelog", () => Results.NotFound());
app.MapPost("/api/update/apply", () => Results.BadRequest());
app.MapGet("/api/app/apk", () => Results.NotFound());

'''+s[s.index('app.MapPost("/api/restart"',i):]
p.write_text(s)
p=agent/'settings.html'
s=p.read_text().replace('<title>PhoneBox Settings</title>','<title>Редактор · Mango Control Deck</title>')
s=s.replace('<h1>PhoneBox</h1>', '<h1><a href="/deck" style="color:inherit;text-decoration:none" title="К подключению">Mango Deck</a></h1>')
i=s.index("      h('div', { class: 'pair-qr' },\n        h('b', {}, t('s.wifi.step1'))")
s=s[:i]+s[s.index('      pairBox),',i):]
s=s.replace("t('s.wifi.noCableHint')","'Откройте сканер QR в Mango Control Deck на Android. Сверьте код и подтвердите соединение.'")
s=s.replace("t('s.wifi.step2')","'Mango Control Deck'")
s=s.replace('data-status="updates.auto" data-area="system">','data-status="updates.auto" data-area="system" id="mangoUpdate"><p>Обновления Mango устанавливаются вручную из нового комплекта.</p>')
s=s.replace('</head>','<style>#mangoUpdate>:not(:first-child),#installApp{display:none!important}</style></head>')
p.write_text(s)

