"""Verify direct export on a combined Forma + Mango staging instance."""

import tarfile
import zipfile
from pathlib import Path

from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    b = pw.chromium.launch(
        executable_path="/usr/bin/chromium", headless=True, args=["--enable-unsafe-swiftshader"]
    )
    p = b.new_page(viewport={"width": 1420, "height": 910})
    p.set_default_timeout(20000)
    errors = []
    p.on("pageerror", lambda err: errors.append(str(err)))
    p.on("response", lambda r: print("export", r.status) if "unity/export" in r.url else None)
    try:
        p.goto("http://127.0.0.1:3051/forma/")
        p.wait_for_selector("#save")
        p.wait_for_timeout(1000)
        for fmt in ("unity", "unitypackage"):
            p.select_option("#format", fmt)
            with p.expect_download(timeout=25000) as info:
                p.click("#save")
            f = info.value
            dest = Path("work") / ("live-" + f.suggested_filename)
            f.save_as(dest)
            print(fmt, dest, dest.stat().st_size)
            if fmt == "unity":
                with zipfile.ZipFile(dest) as zip_in:
                    files = {
                        k.removeprefix("Assets/"): zip_in.read(k)
                        for k in zip_in.namelist()
                        if k.startswith("Assets/")
                    }
            else:
                with tarfile.open(dest) as package:
                    actual = {}
                    for entry in package.getmembers():
                        if entry.name.endswith("/asset"):
                            name = (
                                package.extractfile(entry.name[:-5] + "pathname")
                                .read()
                                .decode()
                                .split("/", 3)[3]
                            )
                            actual[name] = package.extractfile(entry).read()
                    assert files.keys() == actual.keys(), actual.keys()
                    assert all(files[name] == actual[name] for name in files)
                    print("Direct Forma export matches source ZIP", list(files))
        assert not errors, errors
    finally:
        print("Page errors", errors, "toast", p.inner_text("#toast"))
        b.close()
