"""Apply the Bridge 0.8 source overlay to Source/Android.zip from Mango 29."""
import sys,shutil
from pathlib import Path

def prepare(project):
    here=Path(__file__).resolve().parent
    app=project/'app'
    java=app/'src/main/java/app/mango/bridge'
    def replace(f,a,b):
        s=f.read_text(encoding='utf8')
        if b in s:return
        assert s.count(a)==1,(f,a)
        f.write_text(s.replace(a,b),encoding='utf8')
    replace(app/'build.gradle.kts','versionCode = 2607','versionCode = 2608')
    replace(app/'build.gradle.kts','versionName = "0.7.0"','versionName = "0.8.0"')
    f=app/'src/main/AndroidManifest.xml'
    replace(f,'    <application\n','''    <uses-permission android:name="android.permission.ACCESS_WIFI_STATE"/>
    <uses-permission android:name="android.permission.BLUETOOTH" android:maxSdkVersion="30"/>
    <uses-permission android:name="android.permission.BLUETOOTH_CONNECT"/>
    <uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION"/>
    <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION"/>
    <uses-feature android:name="android.hardware.location" android:required="false"/>
    <uses-feature android:name="android.hardware.location.gps" android:required="false"/>
    <uses-feature android:name="android.hardware.location.network" android:required="false"/>
    <uses-feature android:name="android.hardware.bluetooth" android:required="false"/>
    <uses-feature android:name="android.hardware.wifi" android:required="false"/>
    <uses-feature android:name="android.hardware.microphone" android:required="false"/>
    <application>
'''.replace('<application>','<application'))
    replace(f,'<queries>','<queries>\n        <package android:name="com.topjohnwu.magisk"/>')
    replace(f,'    </application>','''        <activity android:name="app.mango.bridge.ServiceActivity"
            android:theme="@android:style/Theme.Material.Light.NoActionBar"
            android:configChanges="orientation|screenSize|keyboardHidden"
            android:exported="false"/>
    </application>''')
    f=java/'MainActivity.java'
    replace(f,'Mobile Bridge  0.7','Mobile Bridge  0.8')
    replace(f,'            body.addView(info);','''            button("Mobile Service · Диагностика",AMBER,NAVY,v ->
                startActivity(new Intent(this,ServiceActivity.class)));
            body.addView(info);''')
    shutil.copyfile(here/'artex30.json',app/'src/main/assets/artex30.json')
    for name in ['CenterActivity','ServiceActivity','PhoneReport','ArtexService']:
        src=here/(name+'.java')
        if src.exists():shutil.copyfile(src,java/src.name)

if __name__=='__main__':prepare(Path(sys.argv[1]))
