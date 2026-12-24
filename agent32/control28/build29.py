"""Prepare the 1.0 desktop and 0.6 mobile sources from the verified local Mango kits."""
from pathlib import Path
import sys,shutil
root=Path(sys.argv[1])
ours=Path(__file__).resolve().parent

def desktop():
    base=root/'agent/PhoneBox.Agent'
    for stem in ('AdbReverse','AdbReverse.UsbReconnect','UsbLink','UpdateService'):
        path=base/(stem+'.cs')
        src=path.read_text()
        for name in ['MainActivity','HomeAlias','UsbWakeReceiver']:
            src=src.replace('org.mango.controldeck/.'+name,'app.mango.bridge/org.mango.controldeck.'+name)
        src=src.replace('"org.mango.controldeck"','"app.mango.bridge"')
        src=src.replace('org.mango.controldeck.usb','app.mango.bridge.usb')
        if stem=='UsbLink':
            src=src.replace(r'net\.oxog\.phonebox\.deskpanel\.usb',r'app\.mango\.bridge\.usb')
            src=src.replace(r'net\.oxog\.phonebox\.deskpanel/(?:\.|net\.oxog\.phonebox\.deskpanel\.)',r'app\.mango\.bridge/org\.mango\.controldeck\.')
            assert r'app\.mango\.bridge/org\.mango\.controldeck\.UsbKeyProvider' in src
        if stem=='AdbReverse' and '"scrcpy", "adb.exe"' not in src:
            i=src.index('        foreach (var dir in (Environment.GetEnvironmentVariable("PATH") ?? "").Split(\';\'')
            src=src[:i]+'        candidates.Add(Path.Combine(AppContext.BaseDirectory, "scrcpy", "adb.exe"));\n'+src[i:]
        path.write_text(src)
if 'desktop' in sys.argv:desktop()

def android():
    app=root/'android/app'
    main=app/'src/main'
    java=main/'java/app/mango/bridge'
    kt=main/'java/net/oxog/phonebox/deskpanel'
    def sub(path,a,b):
        s=path.read_text()
        if b in s:return
        if a not in s:raise ValueError((path.name,a))
        path.write_text(s.replace(a,b))
    sub(app/'build.gradle.kts','versionCode = 2606','versionCode = 2607')
    sub(app/'build.gradle.kts','versionName = "0.6.0"','versionName = "0.7.0"')
    sub(main/'AndroidManifest.xml','</application>','''    <activity android:name="app.mango.bridge.CenterActivity"
            android:theme="@android:style/Theme.Material.Light.NoActionBar"
            android:configChanges="orientation|screenSize|keyboardHidden"
            android:exported="false"/>
    </application>''')
    sub(kt/'DeckScan.kt','if (bridge) LocalLink.accepts(value)','if (intent.getBooleanExtra("hub",false)) LocalLink.hub(value) else if (bridge) LocalLink.accepts(value)')
    sub(kt/'DeckScan.kt','if (bridge) "Откройте','if (intent.getBooleanExtra("hub",false)) "Нужен QR из раздела «Устройства»" else if (bridge) "Откройте')
    sub(java/'MainActivity.java','Mobile Bridge  0.6','Mobile Bridge  0.7')
    sub(java/'MainActivity.java','            body.addView(info);','''            button("Устройства · Файлы и Artex",soft,accent,v ->
                startActivity(new Intent(this,CenterActivity.class)));
            body.addView(info);''')
    sub(java/'MainActivity.java','Сканируйте соответствующий QR. Сверьте код или отпечаток. Интернет не требуется.', 'Для файлов, текста, голоса и просмотра ПК откройте «Устройства» на обоих экранах. Сканируйте QR выбранного режима.')
    proj=java/'Projection.java'
    sub(proj,'900f/Math.max(width,height)','1280f/Math.max(width,height)')
    sub(proj,'230-(SystemClock','(loop==null ? 100 : loop.frameDelay)-(SystemClock')
    sub(proj,'new int[]{63,42,23}','new int[]{loop!=null && loop.frameDelay>85?50:72,42,23,14}')
    sub(proj,'            lastFrame = now;', '''            lastFrame = now;
            if (loop!=null && loop.support!=null && loop.support.optBoolean("paused")) {
                jpeg=null;return;
            }''')
    for n in ('LocalLink.java','CenterActivity.java'):
        shutil.copyfile(ours/n,java/n)
if 'android' in sys.argv:android()

def fixtures():
    test=root/'agent/PhoneBox.Agent.Tests/UsbLinkTests.cs'
    s=test.read_text().replace('net.oxog.phonebox.deskpanel','app.mango.bridge')
    s=s.replace('app.mango.bridge/.UsbKeyProvider','app.mango.bridge/org.mango.controldeck.UsbKeyProvider')
    s=s.replace('Assert.True(UsbLink.OwnsKeyProvider(Owned.Replace("/.UsbKeyProvider", "/app.mango.bridge.UsbKeyProvider")));',
                'Assert.False(UsbLink.OwnsKeyProvider(Owned.Replace("/org.mango.controldeck.UsbKeyProvider", "/.UsbKeyProvider")));')
    test.write_text(s)
if 'fixtures' in sys.argv:fixtures()

if 'fixtures' in sys.argv:
    path=root/'agent/PhoneBox.Agent.Tests/PairingTests.cs'
    s=path.read_text()
    if 'TheLinkKeepsEverythingInTheFragment' in s:
        s=s.replace('TheLinkKeepsEverythingInTheFragment','MangoUsesOnlyTheLocalPairingScheme')
        start=s.index('        Assert.Equal("https", uri.Scheme);')
        stop=s.index('    }',start)
        s=s[:start]+'''        Assert.Equal("mangodeck", uri.Scheme);
        Assert.Equal("pair", uri.Host);
        Assert.Equal("", uri.Fragment);
        Assert.Equal("mangodeck://pair?v=1&pc=Desk%20PC%20%26%20co&fp=ab12&port=8766&h=192.168.1.10,100.64.0.7&c=CODE_x-1",link);
'''+s[stop:]
        path.write_text(s)
