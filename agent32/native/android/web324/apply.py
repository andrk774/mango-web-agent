"""Build a new standalone Gradle project from the unmodified Bridge 0.12.9 sources."""
import argparse
from hashlib import sha256
from pathlib import Path
import re
import shutil
from tempfile import TemporaryDirectory

HERE = Path(__file__).resolve().parent
ASSETS = HERE.parents[2] / 'public' / 'biz322'
MAIN = 'app/src/main/'
JAVA = MAIN+'java/app/mango/bridge/'
FILES = {
    'app/build.gradle.kts': '907a6d3b6a1434afeaf6f81bf83ad667de90adf6c03f7cc862a2026c46c71f2b',
    MAIN+'AndroidManifest.xml': '590b6d957757ab27e899e4fafa8a7f1c9467a2cce459c864227f34d596088530',
    JAVA+'MainActivity.java': '792849e64a88a95268f9ab91c7524487142900051d9438152eb47e43539495e6',
    JAVA+'WebAgentActivity.java': '252e4a6be8015aadcde4009ffc4473d2920cf95282d227c2cd447a8d9b37a4c3',
}


def change(path, old, new):
    text = path.read_text(encoding='utf-8')
    if text.count(old) != 1:
        raise ValueError('Неожиданная структура '+path.name)
    path.write_text(text.replace(old, new), encoding='utf-8', newline='\n')


def apply(source, output, assets=ASSETS):
    if any(path.is_symlink() for path in (source, output, assets)):
        raise ValueError('Укажите обычные каталоги.')
    source, output, assets = source.resolve(), output.resolve(), assets.resolve()
    if (output.is_relative_to(source) or output.is_relative_to(assets)
            or output.exists() or not output.parent.is_dir()):
        raise ValueError('Укажите новую соседнюю папку для обновлённых исходников.')
    for root in (source, assets):
        for path in root.rglob('*'):
            if path.is_symlink() or getattr(path, 'is_junction', lambda: False)():
                raise ValueError('Копирование ссылок не поддерживается.')
            if root == assets and (not re.fullmatch(r'[A-Za-z0-9_][-A-Za-z0-9._+]{0,139}', path.name)
                                   or len(path.relative_to(root).as_posix()) > 380):
                raise ValueError('Неподдерживаемый локальный путь '+path.name)
    for rel, digest in FILES.items():
        if sha256((source/rel).read_bytes().replace(b'\r\n', b'\n')).hexdigest() != digest:
            raise ValueError('Требуются исходники Mobile Bridge 0.12.9 без изменений. Проверьте '+rel)
    page = (assets/'index.html').read_text(encoding='utf-8')
    if 'Content-Security-Policy' not in page or not (source/MAIN/'assets/web-agent/offline3211.html').is_file():
        raise ValueError('Проверьте локальные страницы Web Agent и Business.')
    scripts = re.findall(r'<script[^>]* src="([^"]+)"', page)
    if not {'main.js', 'sales323.js', 'studio323.js', 'suite323.js', 'ops324.js', 'scan324.js'}.issubset(scripts):
        raise ValueError('Нужны ресурсы Бизнеса версии 32.4.')
    for item in ('ops324.css','vendor/qrcode.js','vendor/scan-worker.js','vendor/zxing-reader.js','vendor/zxing_reader.wasm',
                 'vendor/uzb.traineddata.gz','vendor/uzb_cyrl.traineddata.gz'):
        if not (assets/item).is_file():
            raise ValueError('Нет локального ресурса '+item)
    for stylesheet in re.findall(r'<link[^>]* href="([^"]+)"', page):
        if not re.fullmatch(r'[A-Za-z0-9_][-A-Za-z0-9_.]*[.]css', stylesheet) or not (assets/stylesheet).is_file():
            raise ValueError('Проверьте локальную таблицу стилей '+stylesheet)
    for script in scripts:
        if (not re.fullmatch(r'(?:[A-Za-z0-9_][-A-Za-z0-9_.]*/)*[A-Za-z0-9_][-A-Za-z0-9_.]*\.js', script)
                or not (assets/script).is_file()):
            raise ValueError('Проверьте локальный скрипт '+script)
    with TemporaryDirectory(dir=output.parent) as tmp:
        target = Path(tmp)/'android'
        ignore = shutil.ignore_patterns('.gradle', '.idea', '.git', 'build', '*.keystore', '*.jks', 'local.properties')
        shutil.copytree(source, target, ignore=ignore)
        gradle = target/'app/build.gradle.kts'
        change(gradle, 'versionCode = 2622', 'versionCode = 2625')
        change(gradle, 'versionName = "0.12.9"', 'versionName = "0.12.12"')
        anchor = '        <activity android:name="app.mango.bridge.WebAgentActivity"'
        change(target/MAIN/'AndroidManifest.xml', anchor,
               '        <provider android:name="app.mango.bridge.BizPhoto"\n'
               '            android:authorities="app.mango.bridge.businessphotos"\n'
               '            android:exported="false" android:grantUriPermissions="true" />\n'
               '        <activity android:name="app.mango.bridge.BusinessActivity" android:exported="false"\n'
               '            android:theme="@android:style/Theme.Material.Light.NoActionBar"\n'
               '            android:windowSoftInputMode="adjustResize"\n'
               '            android:configChanges="orientation|screenSize|screenLayout|keyboardHidden" />\n'+anchor)
        activity = target/JAVA/'MainActivity.java'
        change(activity, 'Mobile Bridge  0.12.9', 'Mobile Bridge  0.12.12')
        anchor = '            button("Web Agent · без сети"'
        change(activity, anchor,
               '            button("Бизнес · документы и продажи", soft, accent, v ->\n'
               '                startActivity(new Intent(this,BusinessActivity.class)));\n'+anchor)
        shutil.copytree(assets, target/MAIN/'assets/biz322')
        for name in ('BusinessActivity.java', 'BizStore.java', 'BizFiles.java', 'BizPhoto.java'):
            with (target/JAVA/name).open('xb') as out:
                out.write((HERE/name).read_bytes())
        target.rename(output)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    apply(args.source, args.output)
