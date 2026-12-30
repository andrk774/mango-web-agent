"""Apply the Web Agent patch to a NEW copy of the Bridge 0.12.8 Gradle project."""
import argparse
from hashlib import sha256
from pathlib import Path
import shutil
from tempfile import TemporaryDirectory

HERE = Path(__file__).resolve().parent
HTML = HERE.parents[2] / 'public' / 'offline3211.html'
MAIN = 'app/src/main/'
JAVA = MAIN+'java/app/mango/bridge/'
FILES = {
    'app/build.gradle.kts': '514b079af58dc1f64ffc835293c1d03a2566080532ba75cb542794b6809f603d',
    MAIN+'AndroidManifest.xml': 'dadfceaf380757181d4218332f1c0cfc69c592aa60e8f7e6cca7594a54621112',
    JAVA+'MainActivity.java': 'f61189ee4626d8db8829c26c3dcfe4a5963dd11247433a84df1d550a2eed96af',
    JAVA+'SyncActivity.java': 'f4269dffd3e810adfa08fbeb8c0d4278ba29747ce7af7be0183e2e302a2a45a2',
}


def change(path, old, new):
    text=path.read_text(encoding='utf-8')
    if text.count(old) != 1:
        raise ValueError('Неожиданная структура '+path.name)
    path.write_text(text.replace(old,new), encoding='utf-8', newline='\n')


def apply(source, output, html=HTML):
    if source.is_symlink() or output.is_symlink():
        raise ValueError('Укажите обычные каталоги.')
    source=source.resolve()
    output=output.resolve()
    if output.is_relative_to(source) or output.exists() or not output.parent.is_dir():
        raise ValueError('Укажите новую соседнюю папку для обновлённых исходников.')
    for path in source.rglob('*'):
        if path.is_symlink() or getattr(path, 'is_junction', lambda: False)():
            raise ValueError('Копирование ссылок не поддерживается.')
    for rel, digest in FILES.items():
        if sha256((source/rel).read_bytes().replace(b'\r\n', b'\n')).hexdigest()!=digest:
            raise ValueError('Требуются исходники Mobile Bridge 0.12.8 без изменений. Проверьте '+rel)
    if not html.is_file() or b'MangoWebFiles' not in html.read_bytes():
        raise ValueError('Не найден автономный HTML Web Agent.')
    with TemporaryDirectory(dir=output.parent) as tmp:
        target=Path(tmp)/'android'
        ignore=shutil.ignore_patterns('.gradle', '.idea', '.git', 'build', '*.keystore', '*.jks', 'local.properties')
        shutil.copytree(source,target,ignore=ignore)
        gradle=target/'app/build.gradle.kts'
        change(gradle, 'versionCode = 2621', 'versionCode = 2622')
        change(gradle, 'versionName = "0.12.8"', 'versionName = "0.12.9"')
        anchor='        <activity android:name="app.mango.bridge.SyncActivity"'
        change(target/MAIN/'AndroidManifest.xml',anchor,
               '        <activity android:name="app.mango.bridge.WebAgentActivity" android:exported="false"\n'
               '            android:theme="@android:style/Theme.Material.Light.NoActionBar"\n'
               '            android:windowSoftInputMode="adjustResize"\n'
               '            android:configChanges="orientation|screenSize|screenLayout|keyboardHidden" />\n'+anchor)
        activity=target/JAVA/'MainActivity.java'
        change(activity,'Mobile Bridge  0.10','Mobile Bridge  0.12.9')
        anchor='            button("Синхронизация задач  ·  Mango ID"'
        change(activity,anchor,
               '            button("Web Agent · без сети", AMBER, NAVY, v ->\n'
               '                startActivity(new Intent(this,WebAgentActivity.class)));\n'+anchor)
        asset=target/MAIN/'assets/web-agent'
        asset.mkdir()
        shutil.copyfile(html,asset/'offline3211.html')
        with (target/JAVA/'WebAgentActivity.java').open('xb') as out:
            out.write((HERE/'WebAgentActivity.java').read_bytes())
        target.rename(output)


if __name__ == '__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source',type=Path)
    parser.add_argument('output',type=Path)
    args=parser.parse_args()
    apply(args.source,args.output)
