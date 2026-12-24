"""Compile only server-owned Android templates. Never accept source, build commands or signing files from HTTP."""

import asyncio
import base64
import hashlib
import io
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import threading
import urllib.request
import zipfile

from net import Problem

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "mobile91"
TOOLS = ROOT / "work/android91"
PINS = {
    "aapt2.jar": (
        "https://dl.google.com/dl/android/maven2/com/android/tools/build/aapt2/8.7.3-12006047/aapt2-8.7.3-12006047-linux.jar",
        "028916a040b58f34c9c89984e1bc48f8da6581662014f2b66391860def8b9c36",
    ),
    "r8.jar": (
        "https://dl.google.com/dl/android/maven2/com/android/tools/r8/8.7.18/r8-8.7.18.jar",
        "58366f77067207c39a17d469de7b05701d2877212a9c55201bcb0af43e59e903",
    ),
    "apksig.jar": (
        "https://dl.google.com/dl/android/maven2/com/android/tools/build/apksig/8.7.3/apksig-8.7.3.jar",
        "c070ed1394629d74641aa0906f60b2ffa1ee77e6366a1f93437f59717b1aeb89",
    ),
    "public35.jar": (
        "https://android.googlesource.com/platform/prebuilts/sdk/+/refs/heads/main/35/public/android.jar?format=TEXT",
        "ee568219aa3754977207a8fd849fdbf3a299658dd26dd0907d39ca830587f8aa",
    ),
}
BINARY = "5c2d1f8c7a78809bddac9be986b28f1d59c5d7bc6d3c28ce58a6dd13ff328bd5"
lock = threading.Lock()
slot = asyncio.Lock()


def java_bin(tool):
    return next(
        (
            Path(d) / tool
            for d in [
                Path(os.getenv("JAVA_HOME", "/nonexistent")) / "bin",
                Path("/workspace/.mango-cloud/tools/jdk21/bin"),
                Path("/usr/lib/jvm/default-java/bin"),
                Path(shutil.which("javac") or "/nonexistent/javac").parent,
            ]
            if (Path(d) / tool).is_file()
        ),
        None,
    )


def check(path, expected):
    if path.is_symlink() or hashlib.sha256(path.read_bytes()).hexdigest() != expected:
        raise Problem("Контрольная сумма инструмента Android не совпала.")


def install():
    TOOLS.mkdir(mode=0o700, parents=True, exist_ok=True)
    for name, (url, digest) in PINS.items():
        path = TOOLS / name
        if not path.exists():
            with urllib.request.urlopen(url, timeout=100) as response:
                data = response.read(50000000)
            if name == "public35.jar":
                data = base64.b64decode(data)
            if hashlib.sha256(data).hexdigest() != digest:
                raise SystemExit("Checksum error " + name)
            with path.open("xb") as f:
                f.write(data)
        check(path, digest)
    if not (TOOLS / "aapt2").exists():
        with zipfile.ZipFile(TOOLS / "aapt2.jar") as z, (TOOLS / "aapt2").open("xb") as binary:
            binary.write(z.read("aapt2"))
    check(TOOLS / "aapt2", BINARY)
    (TOOLS / "aapt2").chmod(0o700)
    if not ready():
        raise SystemExit("Install JDK 17 or 21.")
    print("Android build tools verified.")


def ready():
    return all(java_bin(tool) for tool in ("javac", "java", "keytool")) and all(
        (TOOLS / name).is_file() for name in ("r8.jar", "apksig.jar", "public35.jar", "aapt2")
    )


def run(directory, *command):
    return subprocess.run(
        list(map(str, command)),
        cwd=directory,
        timeout=50,
        check=True,
        stdin=subprocess.DEVNULL,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        env={"HOME": str(directory), "PATH": "/usr/bin:/bin", "LANG": "C.UTF-8", "TMPDIR": str(directory)},
    ).stdout


def compile_apk(project, package, minimum, offline=False, *, widget=False, desktop22=False):
    if desktop22 != (package == "app.mango.workspace") or desktop22 and (not offline or widget):
        raise Problem("Это имя зарезервировано для Mango 23.")
    if not ready():
        raise Problem("Для сборки APK установите инструменты на сервере Mango.")
    if not re.fullmatch(r"[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+", package):
        raise Problem("Проверьте имя пакета Android.")
    if not widget and package == "app.mango.widgets":
        raise Problem("Это имя зарезервировано для виджетов Mango.")
    if not offline and (package == "app.mango.offline" or package.startswith(("android.", "com.android."))):
        raise Problem("Это имя зарезервировано. Выберите другое имя пакета.")
    with lock, tempfile.TemporaryDirectory(dir=TOOLS) as tmp:
        d = Path(tmp)
        for name in ("r8.jar", "apksig.jar", "public35.jar"):
            check(TOOLS / name, PINS[name][1])
        check(TOOLS / "aapt2", BINARY)
        jar = TOOLS / "public35.jar"
        java, javac = java_bin("java"), java_bin("javac")
        signing = TOOLS / ("desktop22-debug.jks" if desktop22 else "widget-debug.jks" if widget else "offline-debug.jks" if offline else "template-debug.jks")
        if not signing.exists():
            run(
                d,
                java_bin("keytool"),
                "-genkeypair",
                "-keyalg",
                "RSA",
                "-keysize",
                "2048",
                "-alias",
                "mangodebug",
                "-dname",
                "CN=Mango Local Debug",
                "-validity",
                "3650",
                "-storetype",
                "JKS",
                "-keystore",
                "debug.jks",
                "-storepass",
                "android",
                "-keypass",
                "android",
                "-noprompt",
            )
            (d / "debug.jks").chmod(0o600)
            os.link(d / "debug.jks", signing)
        if signing.is_symlink():
            raise Problem("Нужен локальный отладочный ключ.")
        package_path = package.replace(".", "/")
        # Only the generated ZIP returned by suite9.project enters this path.
        with zipfile.ZipFile(io.BytesIO(project)) as z:
            prefix = "MangoApp/app/src/main/"
            manifest = (
                z.read(prefix + "AndroidManifest.xml")
                .decode()
                .replace(
                    "<manifest ",
                    f'<manifest package="{package}" android:versionCode="91" android:versionName="9.1" ',
                    1,
                )
            )
            (d / "AndroidManifest.xml").write_text(manifest)
            for name in ("res/layout/main.xml", "res/values/strings.xml"):
                (d / name).parent.mkdir(parents=True, exist_ok=True)
                (d / name).write_bytes(z.read(prefix + name))
            (d / "MainActivity.java").write_bytes(
                (SRC / "MainActivity.java").read_bytes()
                if offline
                else z.read(prefix + "java/" + package_path + "/MainActivity.java")
            )
        if desktop22:
            manifest = manifest.replace('android:versionCode="91" android:versionName="9.1"',
                                        'android:versionCode="240" android:versionName="24.0"')
            activity_path = d / "MainActivity.java"
            content = activity_path.read_text(encoding="utf8").replace("package app.mango.offline;", "package app.mango.workspace;")
            content = content.replace("json|txt|csv|xml)", "json|txt|csv|xml|mango|md|zip|png|jpg|jpeg|pdf|mp3|mp4|webp|wav|ogg)")
            content = content.replace("WebResourceRequest r) {", """WebResourceRequest r) {
                Uri url = r.getUrl();
                if (r.isForMainFrame() && r.hasGesture() && "https".equals(url.getScheme())
                    && "github.com".equals(url.getAuthority())) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW, url)); }
                    catch (RuntimeException e) { tell("Браузер недоступен."); }
                }""")
            listener=(ROOT / "desk20/share24.java.txt").read_text(encoding="utf8")
            content=content.replace("web.setWebViewClient(new WebViewClient() {","web.setWebViewClient(new WebViewClient() {"+listener)
            intent="""<intent-filter>
                <action android:name="android.intent.action.SEND"/>
                <category android:name="android.intent.category.DEFAULT"/>
                <data android:mimeType="text/plain"/>
                <data android:mimeType="image/png"/>
                <data android:mimeType="image/jpeg"/>
                <data android:mimeType="image/webp"/>
                <data android:mimeType="application/pdf"/>
            </intent-filter>"""
            manifest=manifest.replace("</activity>",intent+"</activity>",1)
            activity_path.write_text(content, encoding="utf8")
        if widget:
            (d / "res/xml").mkdir()
            shutil.copyfile(SRC.parent / "lab93/android/widgets.xml", d / "res/xml/widgets.xml")
            manifest=manifest.replace('android:versionCode="91" android:versionName="9.1"', 'android:versionCode="93" android:versionName="9.3"')
        assets = []
        if offline:
            (d / "assets").mkdir()
            html = (ROOT / "work/desk20/Mango-Desktop.html").read_text(encoding="utf8") if desktop22 else offline_html()
            (d / "assets/index.html").write_text(html, encoding="utf8")
            assets = ["-A", "assets"]
        (d / "res/drawable").mkdir()
        shutil.copyfile(SRC / "icon.xml", d / "res/drawable/icon.xml")
        if offline:
            manifest = manifest.replace(
                "<activity ", '<activity android:configChanges="orientation|keyboardHidden|screenSize" ', 1
            )
        (d / "AndroidManifest.xml").write_text(
            manifest.replace("<application ", '<application android:icon="@drawable/icon" ', 1)
        )
        run(d, TOOLS / "aapt2", "compile", "--dir", "res", "-o", "compiled.zip")
        run(
            d,
            TOOLS / "aapt2",
            "link",
            "-o",
            "base.apk",
            "--manifest",
            "AndroidManifest.xml",
            "-I",
            jar,
            "--min-sdk-version",
            minimum,
            "--target-sdk-version",
            35,
            "--java",
            "generated",
            *assets,
            "compiled.zip",
        )
        (d / "classes").mkdir()
        run(
            d,
            javac,
            "-J-Xmx256m",
            "-proc:none",
            "-encoding",
            "UTF-8",
            "--release",
            "8",
            "-classpath",
            jar,
            "-d",
            "classes",
            "MainActivity.java",
            f"generated/{package_path}/R.java",
        )
        run(
            d,
            java,
            "-Xmx256m",
            "-XX:ActiveProcessorCount=2",
            "-cp",
            TOOLS / "r8.jar",
            "com.android.tools.r8.D8",
            "--min-api",
            minimum,
            "--lib",
            jar,
            "--output",
            ".",
            *sorted((d / "classes").rglob("*.class")),
        )
        with zipfile.ZipFile(d / "base.apk", "a", compression=zipfile.ZIP_DEFLATED) as apk:
            apk.write(d / "classes.dex", "classes.dex")
        verified = run(
            d, java, "-Xmx160m", "--class-path", TOOLS / "apksig.jar", SRC / "SignDebug.java", signing
        )
        if b"v2=true" not in verified:
            raise Problem("Проверка подписи APK не пройдена.")
        with zipfile.ZipFile(d / "result.apk") as apk:
            if apk.testzip() or not apk.read("classes.dex").startswith(b"dex\n"):
                raise Problem("Проверка Android не пройдена.")
        return (d / "result.apk").read_bytes()


async def build(project, d, offline=False):
    if slot.locked() or lock.locked():
        raise Problem("Сборка уже идёт. Повторите после завершения.")
    async with slot:
        try:
            return await asyncio.to_thread(compile_apk, project, d.package, d.minimum, offline)
        except (OSError, subprocess.SubprocessError, zipfile.BadZipFile):
            raise Problem("Сборка не завершилась. Проверьте JDK и Android на сервере.") from None


def offline_html():
    # Replace only the shared download/print adapter, then refresh its CSP digest.
    import offline8

    html = offline8.build()
    old = html.rsplit("<script>", 1)[1].split("</script>", 1)[0]
    bridge = """function mvDownload(value,name,mime='text/plain') {
        const file=value instanceof Blob?value:new Blob([value],{type:mime});
        if(file.size>21000000){alert('Для экспорта выберите файл до 20 МБ.');return;}
        const reader=new FileReader();
        reader.onerror=()=>alert('Не удалось подготовить файл.');
        reader.onload=()=>MangoFiles.exportFile(name,reader.result.split(',')[1]);
        reader.readAsDataURL(file);
    }
    window.print=()=>MangoFiles.printPage();
    """
    new = old.replace(offline8.part("video.js", "function mvDownload", "function mvTop"), bridge)
    new = new.replace("?'android':'routers');", "?'android':'office9');")
    digest = lambda js: base64.b64encode(hashlib.sha256(js.encode()).digest()).decode()
    assert new != old and digest(old) in html
    return (
        html.replace(old, new)
        .replace(digest(old), digest(new))
        .replace(
            "Чтобы вернуться на сервер, обновите страницу при наличии связи.",
            "Файлы выбираются и сохраняются через Android.",
        )
    )


if __name__ == "__main__":
    install()
