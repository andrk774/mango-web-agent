"""Build a permission-free Android launcher widget, independently debug signed."""

import io, sys, zipfile
from pathlib import Path

root = Path(__file__).resolve().parent
sys.path.insert(0, str(root.parent))
import android91

if __name__ == "__main__":
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w") as z:
        prefix = "MangoApp/app/src/main/"
        for n in ["AndroidManifest.xml", "res/layout/main.xml", "java/app/mango/widgets/MainActivity.java"]:
            z.write(root / "android" / Path(n).name, prefix + n)
        z.writestr(prefix + "res/values/strings.xml", "<resources/>")
    raw = android91.compile_apk(out.getvalue(), "app.mango.widgets", 24, widget=True)
    (root / "Mango-Widgets-debug.apk").write_bytes(raw)
    print("Verified Android widget APK", len(raw))
