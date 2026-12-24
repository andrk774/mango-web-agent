"""Build the bundled offline APK using an independent local debug key."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import app  # initialise routes
import suite9, android91

if __name__ == "__main__":
    d = suite9.Project(
        name="Mango Offline", package="app.mango.offline", text="Mango Offline", minimum=26, color="#5448e9"
    )
    binary = android91.compile_apk(suite9.generate_project(d).body, d.package, d.minimum, offline=True)
    dest = Path(__file__).resolve().parent / "Mango-Offline-debug.apk"
    dest.write_bytes(binary)
    print(dest.name, len(binary), "bytes")
