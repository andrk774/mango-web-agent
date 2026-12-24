"""Build the offline Desktop edition for Android. No installed Mango or network required."""
from pathlib import Path
from zipfile import ZipFile
from .offline import edition, WORK


def build():
    import app  # initialise routes
    import android91
    import suite9
    edition()
    project = suite9.Project(name="Mango 24", package="app.mango.workspace",
                             text="Mango 24", minimum=26, color="#5448e9")
    apk = android91.compile_apk(suite9.generate_project(project).body, project.package,
                                project.minimum, offline=True, desktop22=True)
    path = WORK.parent / 'v24' / 'Mango-24-Android-debug.apk'
    path.parent.mkdir(exist_ok=True, parents=True)
    path.write_bytes(apk)
    with ZipFile(path) as z:
        assert z.testzip() is None
        assert z.read('assets/index.html') == (WORK/'Mango-Desktop.html').read_bytes()
    print(path.name, len(apk), "bytes")


if __name__ == "__main__":
    build()
