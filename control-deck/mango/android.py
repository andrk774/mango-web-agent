"""Apply once inside a pristine checkout of PhoneBox v0.12.0, before desktop.py."""
import re, sys, shutil
from pathlib import Path
base = Path(__file__).resolve().parent
app = Path('android/app')
main = app/'src/main'
def edit(f, old, new, count=-1):
    text = f.read_text()
    assert old in text, (f, old)
    f.write_text(text.replace(old, new, count))
# A new application ID isolates the original client's preferences, permissions and USB provider.
for root in (app/'src', app):
    for file in (root.rglob('*') if root!=app else [app/'build.gradle.kts']):
        if file.is_file() and file.suffix in ('.kt','.kts','.xml','.java','.js','.html'):
            s=file.read_text()
            if 'net.oxog.phonebox.deskpanel' in s: file.write_text(s.replace('net.oxog.phonebox.deskpanel','org.mango.controldeck'))
edit(app/'build.gradle.kts', 'implementation("androidx.webkit', 'implementation("com.google.zxing:core:3.5.3")\n    implementation("androidx.webkit')
manifest = main/'AndroidManifest.xml'
edit(manifest, '<uses-permission android:name="android.permission.INTERNET" />', '''<uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.CAMERA" />
    <uses-feature android:name="android.hardware.camera" android:required="false" />
    <uses-feature android:name="android.hardware.camera.autofocus" android:required="false" />''')
edit(manifest,'android:label="PhoneBox"','android:label="Mango Control Deck"')
edit(manifest,'<activity\n','<activity android:name=".DeckScan" android:exported="false" />\n        <activity\n',1)
edit(manifest,'android:scheme="phonebox"','android:scheme="mangodeck"')
m = manifest.read_text()
m = re.sub(r'<intent-filter[^>]*>(?:(?!</intent-filter>).)*ersinkoc.github.io.*?</intent-filter>', '', m,flags=re.S)
manifest.write_text(m)
for f in (main/'res').glob('values*/strings.xml'):
    f.write_text(f.read_text().replace('PhoneBox','Mango Control Deck'))
d=main/'res/mipmap-nodpi'
d.mkdir(exist_ok=True)
shutil.copyfile(base/'mango.png',d/'ic_launcher.png')
f=main/'res/drawable/ic_launcher_fg.xml'
f.write_text('''<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="108dp" android:height="108dp" android:viewportWidth="76" android:viewportHeight="76">
<group android:translateX="14" android:translateY="14">
<path android:fillColor="#239c71" android:pathData="M26,12C23,6 16,2 9,4Q12,16 24,14Z"/>
<path android:fillColor="#53d49b" android:pathData="M25,13Q25,2 42,1Q38,15 25,13"/>
<path android:fillColor="#ffb739" android:pathData="M28,11C16,10 4,24 5,36C5,43 10,46 17,45C27,44 38,41 42,31C46,19 39,11 28,11"/>
<path android:strokeColor="#fff2ae" android:strokeWidth="3.6" android:strokeLineCap="round" android:pathData="M13,31Q16,22 23,20"/>
</group></vector>''')
kt=main/'java/net/oxog/phonebox/deskpanel'
shutil.copyfile(base/'DeckScan.kt',kt/'DeckScan.kt')
edit(kt/'AgentLink.kt','uri.scheme == "phonebox"','uri.scheme == "mangodeck"')
f=kt/'MainActivity.kt'
edit(f,'        handlePairingLink(intent)', '''        if (savedInstanceState == null && intent?.data == null && link.pairedPc() == null)
            mangoWelcome()
        handlePairingLink(intent)''',1)
edit(f, '    private fun pastePairingLink() {', '''    private fun mangoWelcome() {
        AlertDialog.Builder(this).setTitle("Mango Control Deck")
            .setMessage("Откройте Mango на компьютере и включите Wi-Fi в панели. Подключите телефон к той же сети и сравните коды на обоих экранах.")
            .setPositiveButton("Сканировать QR") { _, _ -> mangoScan() }
            .setNeutralButton("Вставить ссылку") { _, _ -> pastePairingLink() }
            .setNegativeButton("Позже", null).show()
    }
    @Suppress("DEPRECATION")
    private fun mangoScan() {
        startActivityForResult(Intent(this,DeckScan::class.java), 2791)
    }
    @Deprecated("Activity API for Android 5 support")
    override fun onActivityResult(request: Int, result: Int, data: Intent?) {
        super.onActivityResult(request, result, data)
        if (request != 2791) return
        val linkText = data?.getStringExtra("pair")
        if (result == RESULT_OK && linkText != null) {
            val pairing = AgentLink.PairLink.parse(android.net.Uri.parse(linkText))
            if (pairing != null) { confirmPairing(pairing); return }
        }
        if (link.pairedPc() == null) mangoWelcome()
    }

    private fun pastePairingLink() {''')
edit(f, '        // pairing another computer without a camera:', '''        body.addView(android.widget.Button(this).apply {
            text = "Сканировать QR-код Mango"
            isAllCaps = false
            setOnClickListener { settings?.dismiss(); mangoScan() }
        })
        // pairing another computer without a camera:''')
www=main/'assets/www'
edit(www/'index.html','<title>PhoneBox</title>','<title>Mango Control Deck</title>')
edit(www/'main.js','export async function loadWeather(force = false) {','''export async function loadWeather(force = false) {
  if (cfg.mangoExternal !== true) return;''')
# Brand the panel while leaving the 3rd party themes and high contrast mode intact.
with (www/'style.css').open('a') as out: out.write("""
/* Mango Control Deck */
:root { --cpu: #52dfb3; --gpu: #ffbf58; --ram: #b49aff; --net: #ffb938; }
""")

edit(kt/'PairingClipboard.kt','"phonebox" -> uri.encodedQuery','"mangodeck" -> uri.encodedQuery')
# Mango ships as a manually installed kit. No request to install other packages.
edit(manifest,'    <uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />','')
edit(f,'if (!destroyed) appUpdateLazy.value.start()','if (!destroyed) Toast.makeText(this@MainActivity, "Обновления Mango устанавливаются вручную", Toast.LENGTH_SHORT).show()')

