"""Check native bundles. Set AOSP_X86_64, ANDROID_JSON_JAR, MANGO_MAIN_CVD for a Bionic run.

Linux x86-64, JDK 17+, aosp-libs_9.0.0-r76-5_x86_64.deb (Termux android-9
runtime directory opt/aosp), Android's org.json JAR, a local official main.cvd.
MANGO_QA_APK additionally compares the shipped APK with all engine artifacts.
No network, Android framework, live device, or malware samples are used here.
"""
import gzip
import hashlib
import json
import os
from pathlib import Path
import shutil
import struct
import subprocess
import tempfile
import unittest
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
MAIL = ROOT / 'Source/mango-mail'
NATIVE = MAIL / 'clamav'
DATA = ROOT / 'ClamAV/database'
ASSETS = {**{'clamav/' + p.name: p for p in (MAIL / 'assets/clamav').iterdir() if p.is_file()},
          **{line.split()[1]: DATA / line.split()[1] for line in (NATIVE / 'BASE-SHA256SUMS').read_text().splitlines()},
          'mango377.ndb': ROOT / 'app/mango377.ndb'}


class NativeClamAV(unittest.TestCase):
    def test_architectures(self):
        apk = None
        if 'MANGO_QA_APK' in os.environ:
            apk = ZipFile(os.environ['MANGO_QA_APK'])
            self.addCleanup(apk.close)
            extra = {s.split()[1]: s.split()[0] for s in (NATIVE / 'FULL-SHA256SUMS').read_text().splitlines()}
            found = {name for name in extra if 'assets/' + name in apk.namelist()}
            if 'main.cvd' in found or 'main-63.cvd.sign' in found:
                self.assertEqual(found, set(extra))
                for name, expected in extra.items():
                    self.assertEqual(hashlib.sha256(apk.read('assets/' + name)).hexdigest(), expected)
            for name, path in ASSETS.items():
                self.assertEqual(hashlib.sha256(apk.read('assets/' + name)).digest(),
                                 hashlib.sha256(path.read_bytes()).digest(), name)
        hashes = {s.split()[1]: s.split()[0] for s in (NATIVE / 'SHA256SUMS').read_text().splitlines()}
        for arch, machine in [('arm64-v8a', 183), ('x86_64', 62)]:
            bundle = NATIVE / (arch + '.zip')
            self.assertEqual(hashlib.sha256(bundle.read_bytes()).hexdigest(), hashes[bundle.name])
            with ZipFile(bundle) as archive:
                self.assertEqual(len(archive.namelist()), 12)
                for name in archive.namelist():
                    self.assertTrue(name.startswith(f'lib/{arch}/lib') and name.endswith('.so'))
                    obj = archive.read(name)
                    if apk:
                        self.assertEqual(apk.read(name), obj, name)
                    self.assertEqual(obj[:6], b'\x7fELF\x02\x01')
                    self.assertEqual(struct.unpack_from('<H', obj, 18)[0], machine)
                    start, = struct.unpack_from('<Q', obj, 32)
                    size, count = struct.unpack_from('<HH', obj, 54)
                    loads = []
                    for i in range(count):
                        typ, _, offset, address, _, _, _, alignment = struct.unpack_from(
                            '<IIQQQQQQ', obj, start + i * size)
                        if typ == 1:
                            loads.append(alignment)
                            self.assertEqual((address - offset) % 16384, 0, name)
                    self.assertTrue(loads and min(loads) >= 16384, name)

    @unittest.skipUnless(all(os.getenv(k) for k in ['AOSP_X86_64', 'ANDROID_JSON_JAR', 'MANGO_MAIN_CVD']),
                         'Bionic host test requires local AOSP, Android JSON and main.cvd')
    def test_android_engine(self):
        aosp = Path(os.environ['AOSP_X86_64']).resolve()
        jar = Path(os.environ['ANDROID_JSON_JAR']).resolve()
        with tempfile.TemporaryDirectory() as tmp:
            work = Path(tmp)
            for name, original in ASSETS.items():
                target = work / 'assets' / name
                target.parent.mkdir(exist_ok=True, parents=True)
                shutil.copyfile(original, target)
            for name in ['cache', 'files', 'classes']:
                (work / name).mkdir()
            (work / 'main.cvd').symlink_to(Path(os.environ['MANGO_MAIN_CVD']).resolve())
            (work / 'bytecode.cvd').symlink_to(DATA / 'bytecode.cvd')
            (work / 'cache/clean').write_text('Mango benign check')
            marker = bytes.fromhex(ASSETS['mango377.ndb'].read_text().strip().split(':')[-1])
            with ZipFile(work / 'cache/marker', 'w') as archive:
                archive.writestr('marker.txt', marker)
            # Simulated obsolete metadata and a truncated real CVD must not replace the baseline.
            old = b'ClamAV-VDB:date:1:1:90:unknown:unsigned:test:1000000000'.ljust(512)
            (work / 'old.cvd').write_bytes(old + gzip.compress(b'daily.info'.ljust(512, b'\0')))
            with (work / 'main.cvd').open('rb') as main:
                (work / 'truncated.cvd').write_bytes(main.read(1 << 20))
            with ZipFile(NATIVE / 'x86_64.zip') as bundle:
                bundle.extractall(work)
            lib = work / 'lib/x86_64'
            (work / 'linker64').symlink_to(aosp / 'bin/linker64')
            for name in ('libc.so', 'libm.so', 'libdl.so', 'ld-android.so'):
                (lib / name).symlink_to(aosp / 'lib64' / name)
            # Redirect only the disposable test copy's Android ELF interpreter to local Bionic.
            exe = lib / 'libclamscan.so'
            original = b'/system/bin/linker64'
            temporary = b'../../linker64'.ljust(len(original), b'\0')
            self.assertEqual(exe.read_bytes().count(original), 1)
            exe.write_bytes(exe.read_bytes().replace(original, temporary))
            exe.chmod(0o700)
            (work / 'Uri.java').write_text('''package android.net;
public class Uri {
    public String file;
    public Uri(String file) {this.file=file;}
    public String getScheme(){return "content";}
}''')
            (work / 'Context.java').write_text('''package android.content;
import java.io.*;
public class Context {
    public String nativeLibraryDir=new File("lib/x86_64").getAbsolutePath();
    public File getFilesDir(){return new File("files").getAbsoluteFile();}
    public File getCacheDir(){return new File("cache").getAbsoluteFile();}
    public Context getAssets(){return this;}
    public String[] list(String name){return new File("assets").list();}
    public Context getApplicationInfo(){return this;}
    public Context getContentResolver(){return this;}
    public InputStream open(String name) throws IOException {return new FileInputStream("assets/"+name);}
    public InputStream openInputStream(android.net.Uri uri) throws IOException {return new FileInputStream(uri.file);}
}''')
            (work / 'Test.java').write_text('''package app.mango.bridge;
import android.content.Context;
import android.net.Uri;
import java.io.File;
public class Test {
    public static void main(String[] args) {
        Context c=new Context();
        if (args.length>0 && args[0].equals("state")) {
            System.out.println(ClamMobile377.status(c));
            return;
        }
        if (args.length>0) {
            System.out.println(ClamMobile377.status(c));
            System.out.println(ClamMobile377.install(c,new Uri("main.cvd")));
            System.out.println(ClamMobile377.scan(c,new File("cache/marker"),"marker"));
            return;
        }
        System.out.println(ClamMobile377.status(c));
        System.out.println(ClamMobile377.scan(c,new File("Test.java"),"outside"));
        System.out.println(ClamMobile377.scan(c,new File("cache/clean"),"clean"));
        for (String source: new String[]{"old.cvd","truncated.cvd","bytecode.cvd","main.cvd","assets/daily.cvd"})
            System.out.println(ClamMobile377.install(c,new Uri(source)));
        System.out.println(ClamMobile377.scan(c,new File("cache/marker"),"marker"));
    }
}''')
            subprocess.run(['javac', '-proc:none', '-d', 'classes', '-cp', jar,
                            MAIL / 'ClamMobile377.java', 'Context.java', 'Uri.java', 'Test.java'],
                           cwd=work, check=True)
            output = subprocess.check_output(['java', '-cp', 'classes:' + str(jar), 'app.mango.bridge.Test'],
                                             cwd=work, text=True, timeout=800)
            status, outside, clean, old, broken, bytecode, main, duplicate, hit = map(json.loads, output.splitlines())
            self.assertTrue(status['ready'] and not status['full'])
            self.assertEqual(status['dailyVersion'], 28227)
            print("Bionic Android x86-64 / ClamAV", status['version'], status['reason'], flush=True)
            self.assertIn('bytecode.cvd', status['databases'])
            self.assertEqual(outside['level'], 'unknown')
            self.assertEqual(clean['level'], 'info')
            self.assertIn('main.cvd', ' '.join(clean['reasons']))
            self.assertFalse(old['ok'] or broken['ok'] or duplicate['ok'])
            self.assertIn('уже', old['reason'])
            self.assertFalse(bytecode['ok'])
            self.assertIn('уже', bytecode['reason'])
            self.assertTrue(main['ok'] and main['full'])
            self.assertTrue(hit['full'] and hit['level'] == 'high')
            self.assertIn('Mango.Test.Offline-377', hit['reasons'][0])
            self.assertEqual(sorted(p.name for p in (work / 'cache').iterdir()), ['clean', 'marker'])
            self.assertFalse(list((work / 'files/ClamAV').glob('install-*')))
            # Simulate a fresh full APK. The first run must deploy all CVDs and reject re-imports.
            (work / 'files').rename(work / 'manual-install')
            (work / 'files').mkdir()
            folder = Path(os.environ['MANGO_MAIN_CVD']).absolute().parent
            for entry in (NATIVE / 'FULL-SHA256SUMS').read_text().splitlines():
                name = entry.split()[1]
                if name not in ASSETS:
                    (work / 'assets' / name).symlink_to(folder / name)
            output = subprocess.check_output(['java', '-cp', 'classes:' + str(jar), 'app.mango.bridge.Test', 'full'],
                                             cwd=work, text=True, timeout=360)
            full, repeat, hit = map(json.loads, output.splitlines())
            self.assertTrue(full['ready'] and full['full'] and repeat['full'])
            self.assertFalse(repeat['ok'])
            self.assertEqual(hit['level'], 'high')
            self.assertIn('Mango.Test.Offline-377', hit['reasons'][0])
            # Replace the full package with the standard package. Metadata-only checks never
            # pass the synthetic custom headers into the engine or installation path.
            for name in ('main.cvd', 'main-63.cvd.sign'):
                (work / 'assets' / name).unlink()
            def status_only():
                return json.loads(subprocess.check_output(
                    ['java', '-cp', 'classes:' + str(jar), 'app.mango.bridge.Test', 'state'],
                    cwd=work, text=True, timeout=60))
            self.assertTrue(status_only()['full'])
            custom = work / 'files/ClamAV/daily.cvd'
            custom.write_bytes(b'interrupted')
            recovered = status_only()
            self.assertIn('повреждённые', recovered['reason'])
            self.assertTrue(recovered['ready'] and recovered['full'])
            self.assertEqual(custom.read_bytes(), b'interrupted')
            header = b'ClamAV-VDB:date:28228:1:90:unknown:unsigned:test:1000000000'.ljust(512)
            custom.write_bytes(header)
            self.assertEqual(status_only()['dailyVersion'], 28228)
            self.assertEqual(custom.read_bytes(), header)


if __name__ == '__main__':
    unittest.main()
