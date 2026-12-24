"""Isolated Mango 9 browser regression on the local test instance only."""

from playwright.sync_api import sync_playwright, expect
from pathlib import Path
from tempfile import TemporaryDirectory
import zipfile, json, os

base = "http://127.0.0.1:3051/agent/"
with TemporaryDirectory() as tmp, sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROME_PATH", "/usr/bin/chromium"), headless=True)
    errors = []

    def new():
        p = browser.new_page(viewport={"width": 360, "height": 860})
        p.set_default_timeout(7500)
        p.on("dialog", lambda d: d.accept())
        p.on("pageerror", lambda err: errors.append(str(err)))
        return p

    p = new()

    def visit(k, sel, p=p):
        p.goto(base + "?v=" + k + "#plugins/" + k)
        p.wait_for_selector(sel)
        p.wait_for_timeout(140)
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth"), (
            k,
            p.evaluate(
                '[...document.querySelectorAll("main *")].filter(e=>e.getBoundingClientRect().right>360).map(e=>e.id||e.className).slice(0,10)'
            ),
        )
        print("Mobile OK", k, flush=True)

    def download(sel):
        with p.expect_download() as ev:
            p.click(sel)
        return ev.value.path()

    visit("dashboard", "#route9-code")
    expect(p.locator("#state9")).to_contain_text("на связи")
    p.screenshot(path="work/dashboard9-phone.png", full_page=True)
    p.set_viewport_size({"width": 1360, "height": 950})
    p.screenshot(path="work/dashboard9.png", full_page=True)
    p.set_viewport_size({"width": 360, "height": 860})
    visit("builder", "#zip9")
    p.fill("#p6name", "Пример & тест")
    with zipfile.ZipFile(download("#zip9")) as z:
        assert b"&amp;" in z.read("MangoApp/app/src/main/res/values/strings.xml")
    visit("mail", "#eml9")
    p.set_input_files(
        "#eml9",
        dict(
            name="news.eml",
            mimeType="message/rfc822",
            buffer=b"From: Bob <user@example.org>\r\nSubject: Preview\r\n\r\nWelcome",
        ),
    )
    p.click("#reply9")
    assert p.input_value("#p6to") == "user@example.org" and "Welcome" in p.input_value("#p6text")
    visit("timeline", "#sample9")
    p.click("#sample9")
    p.wait_for_selector("#cuts9 input")
    p.click("#analyse9")
    expect(p.locator("#progress9")).to_contain_text("интервал", timeout=40000)
    p.fill("#cuts9 input:first-of-type >> nth=0", "Intro")
    raw = download("#vtt9").read_text()
    assert raw.startswith("WEBVTT") and "Intro" in raw and " --> " in raw
    visit("developer", "#src7")
    p.click(".index9 summary")
    d = Path(tmp) / "src"
    d.mkdir()
    (d / "app.cs").write_text("class Toolkit {}")
    (d / "credentials.py").write_text("ignored")
    p.set_input_files("#folder9", str(d))
    p.fill("#query9", "Toolkit")
    p.click("#indexList9 button")
    assert "class Toolkit" in p.input_value("#src7") and "· 1 " in p.inner_text("#summary9")
    second = Path(tmp) / "other" / "src"
    second.mkdir(parents=True)
    (second / "app.cs").write_text("class Another {}")
    p.set_input_files("#folder9", str(second))
    p.fill("#query9", "Another")
    p.click("#indexList9 button")
    assert p.input_value("#src7") == "class Another {}"
    visit("sync", "#restore9")
    originals = {"Q1 (final).txt": b"Hello Drive", "inventory.json": b'{"user":true}'}
    p.set_input_files(
        "#restoreFiles9",
        [dict(name=k, mimeType="text/plain", buffer=v) for k, v in originals.items()],
    )
    p.click("#restore9")
    expect(p.locator("#restore9")).to_be_enabled()
    for name in originals:
        p.locator("#inventory9 label").filter(has_text=name).first.click()
    with zipfile.ZipFile(download("#bundle9")) as z:
        entries = json.loads(z.read("Mango-Drive.manifest"))
        assert {e["name"] for e in entries} == set(originals)
        restored = []
        for entry in entries:
            path = entry["path"]
            assert path.startswith("Drive/") and Path(path).name == entry["name"]
            assert z.read(path) == originals[entry["name"]]
            restored.append(dict(name=Path(path).name, mimeType="text/plain", buffer=z.read(path)))
    p.set_input_files("#restoreFiles9", restored)
    p.click("#restore9")
    expect(p.locator("#restore9")).to_be_enabled()
    assert p.inner_text("#report9").count("уже в Drive") == 2
    visit("routers", "#rt-try")
    p.click("#rt-try")
    p.click('[data-rt-tab="services"]')
    p.set_input_files(
        "#rt-observe9",
        dict(
            name="leases.txt", mimeType="text/plain", buffer=b"1200 02:00:00:00:ab:cd 192.168.0.9 Example *"
        ),
    )
    assert "Example" in download("#rt-download9").read_text()
    visit("store", ".cards9")
    if p.locator("[data-p6=get9]").count():
        p.locator("[data-p6=get9]").first.click()
        p.wait_for_selector("#p6tool textarea, #p6tool input")
    visit("room", "#saveRoom9")
    p.fill("#p6name", "Two Tabs")
    p.fill("#p6text", "A")
    p.click("#saveRoom9")
    expect(p.locator("#rev9")).to_have_text("Версия 1")
    other = new()
    visit("room", "#saveRoom9", other)
    other.select_option("#rooms9", value=p.input_value("#rooms9"))
    other.click("#read9")
    expect(other.locator("#p6text")).to_have_value("A")
    other.fill("#p6text", "B")
    p.fill("#p6text", "C")
    p.click("#saveRoom9")
    expect(p.locator("#rev9")).to_have_text("Версия 2")
    expect(other.locator("#conflict9")).to_be_visible(timeout=9000)
    assert other.input_value("#p6text") == "B"
    other.click("#merge9")
    assert other.input_value("#p6text") == "C\n\nB"
    other.click("#saveRoom9")
    expect(other.locator("#rev9")).to_have_text("Версия 3")
    expect(p.locator("#p6text")).to_have_value("C\n\nB", timeout=9000)
    # Control the interval and delay a page switch to reproduce a stale poll without real timers.
    race = new()
    race.add_init_script("""
        const interval = window.setInterval;
        window.setInterval = (fn, ms, ...args) => {
          if (ms !== 2600) return interval(fn, ms, ...args);
          window.pollRoom = fn;
          return 0;
        };
        const realFetch = window.fetch;
        const doc = id => ({id, title:id, space:'Test', revision:1, text:id});
        const reply = data => Response.json(data);
        window.fetch = async (url, init) => {
          const path = 'api/plugins/pages/drafts';
          if (url === path && init?.method === 'POST') {
            window.saved = JSON.parse(init.body);
            return new Promise(resolve => window.finishSave = () => resolve(reply({...saved, revision:2})));
          }
          if (url === path && window.switching) {
            return new Promise(resolve => window.finishPoll = () => resolve(reply([{...doc('A'), revision:2}])));
          }
          if (url === path) return reply([doc('A'),doc('B')]);
          if (url === path + '/A') return reply({...doc('A'), revision:window.switching ? 2 : 1});
          if (url === path + '/B') {
            window.switching = true;
            return new Promise(resolve => window.finishRead = () => resolve(reply(doc('B'))));
          }
          return realFetch(url, init);
        };
    """)
    visit("room", "#saveRoom9", race)
    race.select_option("#rooms9", "A")
    race.click("#read9")
    expect(race.locator("#p6text")).to_have_value("A")
    race.select_option("#rooms9", "B")
    race.click("#read9")
    race.evaluate("() => { window.pendingPoll = pollRoom(); finishRead(); }")
    expect(race.locator("#p6text")).to_have_value("B")
    race.fill("#p6text", "B edited")
    race.evaluate("async () => { window.finishPoll?.(); await pendingPoll; }")
    expect(race.locator("#conflict9")).to_be_hidden()
    race.click("#saveRoom9")
    expect(race.locator("#p6text")).to_be_disabled()
    assert race.evaluate("saved.id") == "B"
    race.evaluate("finishSave()")
    expect(race.locator("#rev9")).to_have_text("Версия 2")
    browser.close()
    assert not errors, errors
    print("Mango 9 UI OK")
