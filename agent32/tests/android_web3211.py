"""Verify the Android package and its upgrade path without touching a user device."""
import argparse
from hashlib import sha256
from pathlib import Path
import re
import subprocess
import tempfile
from zipfile import ZipFile


ROOT = Path(__file__).resolve().parents[1]
BASE = '93352970ec5ab7881df4638b4572d2ec22c6cd6350f8a5def20fd7274dcb249f'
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
        raise ValueError('Expected original Bridge 0.12.8')
    with tempfile.TemporaryDirectory() as folder:
        test=Path(folder)/'CheckBridge.java'
        test.write_text(CERT_TEST,encoding='utf-8')
        subprocess.run([java, '-cp', apksig, test, old, new], check=True)
    before, after = (subprocess.check_output([aapt2,'dump','badging',apk],text=True) for apk in (old,new))
    for badging, code, version in [(before,2621,'0.12.8'),(after,2622,'0.12.9')]:
        assert badging.startswith(f"package: name='app.mango.bridge' versionCode='{code}' versionName='{version}'")
        assert "minSdkVersion:'29'" in badging and "targetSdkVersion:'35'" in badging
        assert "launchable-activity: name='app.mango.bridge.MainActivity'" in badging
    def capabilities(info):
        return sorted(s for s in info.splitlines() if s.startswith(('uses-','native-code:')))
    assert capabilities(before) == capabilities(after)
    tree = subprocess.check_output([aapt2,'dump','xmltree',new,'--file','AndroidManifest.xml'],text=True)
    activity, = [entry.split('E: ',1)[0] for entry in tree.split('E: activity (')
                 if 'app.mango.bridge.WebAgentActivity' in entry.split('E: ',1)[0]]
    assert re.search(r'android:exported\([^)]*\)=false', activity)
    with ZipFile(old) as first, ZipFile(new) as second:
        assert not second.testzip()
        assert len(second.namelist()) == len(set(second.namelist()))
        paths = [p for p in first.namelist() if p.startswith(('assets/', 'res/'))]
        for p in paths+['classes2.dex']:
            assert first.read(p) == second.read(p), p
        html = (ROOT/'public/offline3211.html').read_bytes()
        assert html == second.read(WEB) and b'MangoWebFiles' in html
        dex = second.read('classes.dex')
        for marker in (b'Lapp/mango/bridge/WebAgentActivity;', b'MangoWebFiles', b'setBlockNetworkLoads',
                       b'setDomStorageEnabled', b'android.intent.action.CREATE_DOCUMENT',
                       b'android.intent.action.OPEN_DOCUMENT', b'Lapp/mango/bridge/SyncActivity;', b'torrentSave'):
            assert marker in dex, marker
        print('PASS same v3 signer, version 2621 -> 2622, permissions, private activity, HTML, Control Deck,',
              len(paths), 'unchanged resources')


def exercise_webview(new, browser):
    """Exercise the packaged HTML offline, emulating the Java export callback."""
    import json
    from playwright.sync_api import sync_playwright, expect
    with ZipFile(new) as package:
        html=package.read(WEB)
    url='https://offline.webagent.invalid/'
    with sync_playwright() as pw:
        client=pw.chromium.launch(executable_path=browser,args=['--disable-background-networking'])
        ctx=client.new_context(viewport={'width':360,'height':640},is_mobile=True,
                               has_touch=True,locale='ru-RU',service_workers='block')
        ctx.set_offline(True)
        ctx.add_init_script('''window.savedFiles=[];
            window.MangoWebFiles=Object.freeze({save:(filename,text)=>{
                if(typeof text!=='string') throw Error('Expected a text document');
                window.savedFiles.push({filename,text});
            }});''')
        p=ctx.new_page()
        p.set_default_timeout(12000)
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.on('dialog',lambda d:d.accept())

        def gate(route):
            if route.request.url==url:
                return route.fulfill(status=200,body=html,content_type='text/html;charset=utf-8')
            errors.append('Unexpected network request')
            route.abort()

        ctx.route('**/*',gate)
        try:
            p.goto(url)
            assert p.locator('#tool option').count()>=17
            p.click('#demo')
            p.click('#run')
            expect(p.locator('#report')).to_contain_text('980')
            assert p.evaluate('document.documentElement.scrollWidth<=window.innerWidth')
            p.click('#keep')
            p.click('#txt')
            p.click('#html')
            p.click('#history')
            p.click('#backup')
            stored=p.evaluate('savedFiles')
            assert len(stored)==3
            for file,ext in zip(stored,('.txt','.html','.json')):
                assert file['filename'].endswith(ext) and '980' in file['text']
            assert json.loads(stored[-1]['text'])
            p.reload()
            p.click('#history')
            expect(p.locator('#saved pre')).to_contain_text('980')
            p.locator('#saved').get_by_text('Удалить',exact=True).click()
            expect(p.locator('#saved pre')).to_have_count(0)
            p.click('#edit')
            p.select_option('#tool','read')
            with p.expect_file_chooser() as file:
                p.click('#open')
            sample=(b'<html><article>Hello World<script>location="https://not-requested.invalid/";'
                    b'</script><img src="https://not-requested.invalid/"><input value="secret"></article></html>')
            file.value.set_files({'name':'проба.html','mimeType':'text/html','buffer':sample})
            p.wait_for_function("document.querySelector('#source').value.includes('Hello World')")
            p.click('#run')
            expect(p.locator('#report')).to_have_text('Hello World')
            p.click('#history')
            with p.expect_file_chooser() as file:
                p.click('#restore')
            file.value.set_files({'name':'example.json','mimeType':'application/json',
                                  'buffer':stored[-1]['text'].encode()})
            expect(p.locator('#saved pre')).to_contain_text('980')
            assert not errors,errors
            print('PASS extracted APK page, Chromium at 360 px, mocked export, reload, inert HTML, restore')
        finally:
            client.close()


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('old',type=Path)
    parser.add_argument('new',type=Path)
    parser.add_argument('--aapt2',default='aapt2')
    parser.add_argument('--apksig',type=Path,required=True)
    parser.add_argument('--java',default='java')
    parser.add_argument('--browser',help='Optional path to Chromium to check packaged HTML offline')
    options=vars(parser.parse_args())
    browser=options.pop('browser')
    verify(**options)
    if browser:
        exercise_webview(options['new'],browser)
