"""Verify the Android package and its upgrade path without touching a user device."""
import argparse
from hashlib import sha256
import gzip
from pathlib import Path
import re
import subprocess
import tempfile
from zipfile import ZIP_STORED, ZipFile


ROOT = Path(__file__).resolve().parents[1]
BASE = '99813810404e983a695f93e22ef0efc3cbe93c4a6174e05e8c8654721060ea8c'
WEB = 'assets/web-agent/offline3211.html'
CERT_TEST = """
import com.android.apksig.ApkVerifier;
import java.io.File;
import java.util.Arrays;
public class CheckBridge {
  public static void main(String[] args) throws Exception {
    byte[] first = null;
    for (String path : args) {
      var result = new ApkVerifier.Builder(new File(path)).build().verify();
      if (!result.isVerified() || !result.isVerifiedUsingV3Scheme()
              || result.getSignerCertificates().size() != 1) throw new Exception("Signature " + result.getErrors());
      var cert = result.getSignerCertificates().get(0).getEncoded();
      if (first != null && !Arrays.equals(first, cert)) throw new Exception("Signer changed");
      first = cert;
    }
  }
}
"""


def verify(old, new, aapt2, apksig, java):
    if sha256(old.read_bytes()).hexdigest() != BASE:
        raise ValueError('Expected original Bridge 0.12.11')
    with tempfile.TemporaryDirectory() as folder:
        test=Path(folder)/'CheckBridge.java'
        test.write_text(CERT_TEST,encoding='utf-8')
        subprocess.run([java, '-cp', apksig, test, old, new], check=True)
    before, after = (subprocess.check_output([aapt2,'dump','badging',apk],text=True) for apk in (old,new))
    for badging, code, version in [(before,2624,'0.12.11'),(after,2625,'0.12.12')]:
        assert badging.startswith(f"package: name='app.mango.bridge' versionCode='{code}' versionName='{version}'")
        assert "minSdkVersion:'29'" in badging and "targetSdkVersion:'35'" in badging
        assert "launchable-activity: name='app.mango.bridge.MainActivity'" in badging
    def capabilities(info):
        return sorted(s for s in info.splitlines() if s.startswith(('uses-','native-code:')))
    assert capabilities(before) == capabilities(after)
    tree = subprocess.check_output([aapt2,'dump','xmltree',new,'--file','AndroidManifest.xml'],text=True)
    def component(kind, name):
        match, = [entry.split('E: ',1)[0] for entry in tree.split('E: '+kind+' (')[1:]
                  if 'app.mango.bridge.'+name+'"' in entry.split('E: ',1)[0]]
        assert re.search(r'android:exported\([^)]*\)=false', match), name
        return match

    component('activity', 'BusinessActivity')
    component('activity', 'WebAgentActivity')
    camera = component('provider', 'BizPhoto')
    assert re.search(r'android:grantUriPermissions\([^)]*\)=true', camera)
    assert 'app.mango.bridge.businessphotos' in camera

    with ZipFile(old) as first, ZipFile(new) as second:
        assert not second.testzip()
        assert len(second.namelist()) == len(set(second.namelist()))
        paths = [p for p in first.namelist() if p.startswith(('assets/', 'res/')) and not p.startswith('assets/biz322/')]
        for p in paths+['classes2.dex']:
            assert first.read(p) == second.read(p), p
        assert second.read(WEB) == (ROOT/'public/offline3211.html').read_bytes()
        local = ROOT/'public/biz322'
        bundled = {p.removeprefix('assets/biz322/') for p in second.namelist()
                   if p.startswith('assets/biz322/')}
        expected = {p.relative_to(local).as_posix() for p in local.rglob('*') if p.is_file()}
        assert bundled == expected, bundled ^ expected
        assert {'index.html','style.css','store.js','main.js','ledger.js','exports.js','converter.js',
                'vendor/uzb.traineddata.gz','vendor/uzb_cyrl.traineddata.gz',
                'vendor/qrcode.js','vendor/scan-worker.js','vendor/zxing-reader.js','vendor/zxing_reader.wasm','vendor/rus.traineddata.gz','vendor/eng.traineddata.gz','vendor/pdf.min.mjs',
                'vendor/worker.min.js','speech.js','voice/tiny-q5.bin','voice/wasm/whisper-node.wasm',
                'print/DejaVuSans.ttf','print/jspdf.umd.min.js'} <= bundled
        for name in bundled:
            path = 'assets/biz322/'+name
            data = second.read(path)
            assert data == (local/name).read_bytes(), name
            if name.endswith('.wasm'):
                assert data.startswith(b'\x00asm\x01\x00\x00\x00'), name
                assert second.getinfo(path).compress_type == ZIP_STORED, name
            if name.endswith('.traineddata.gz'):
                assert len(gzip.decompress(data)) > 100000, name
                assert second.getinfo(path).compress_type == ZIP_STORED, name
        assert {'studio323.js', 'sales323.js', 'suite323.js', 'studio323.css',
                'sales323.css', 'suite323.css', 'ops324.js', 'ops324.css', 'scan324.js'} <= bundled
        for ext in ('js', 'css'):
            for name in ('studio323', 'sales323', 'suite323', 'ops324'):
                assert (name+'.'+ext).encode() in second.read('assets/biz322/index.html')
        assert b'scan324.js' in second.read('assets/biz322/index.html')
        assert b'32.4' in second.read('assets/biz322/index.html')
        assert any(b'MangoSuite' in (local/file).read_bytes() for file in bundled if file.endswith('.js') and '/' not in file)
        assert b'MangoBiz' in second.read('assets/biz322/store.js')
        assert b'MangoBusinessDirty' in second.read('assets/biz322/main.js')
        dex = second.read('classes.dex')
        for marker in (b'Lapp/mango/bridge/WebAgentActivity;', b'MangoWebFiles', b'setBlockNetworkLoads',
                       b'setDomStorageEnabled', b'android.intent.action.CREATE_DOCUMENT',
                       b'android.intent.action.OPEN_DOCUMENT', b'Lapp/mango/bridge/SyncActivity;', b'torrentSave',
                       b'Lapp/mango/bridge/BusinessActivity;', b'Lapp/mango/bridge/BizStore;',
                       b'https://business.mango.invalid/', b'MangoBiz', b'business-322.db', b'MangoBusinessDirty',
                       b'MangoSuite', b'ops', b'application/wasm', b'suite-323.db', b'mango-suite-323', b'video/mp4', b'video/webm',
                       b'android.media.action.IMAGE_CAPTURE', b'Lapp/mango/bridge/BizPhoto;',
                       'Бизнес · документы и продажи'.encode('utf-8')):
            assert marker in dex, marker
        print('PASS same v3 signer, version 2624 -> 2625, permissions, private activity and camera provider,',
              len(paths), 'unchanged resources, Control Deck and',len(bundled),'local assets')


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('old',type=Path)
    parser.add_argument('new',type=Path)
    parser.add_argument('--aapt2',default='aapt2')
    parser.add_argument('--apksig',type=Path,required=True)
    parser.add_argument('--java',default='java')
    verify(**vars(parser.parse_args()))
