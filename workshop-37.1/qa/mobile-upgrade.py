"""Run only on a clean, disposable Android 35 emulator. No real profiles or server."""
from pathlib import Path
import re
import subprocess
import time
import xml.etree.ElementTree as ET

root = Path(__file__).resolve().parents[1]
pkg = "app.mango.post"
component = pkg + "/app.mango.bridge.Post"
marker = "MangoUpgrade373"

def adb(*args):
    return subprocess.check_output(["adb", *args], timeout=90, text=True).strip()

def shell(*args):
    return adb("shell", *args)

def install(file, update=False):
    apk = root / file
    assert apk.is_file(), str(apk)
    output = adb("install", *(["-r"] if update else []), str(apk))
    assert "Success" in output, output
    shell("am", "start", "-W", "-n", component)
    time.sleep(2)

def hierarchy():
    dest = "/sdcard/mango373-ui.xml"
    result = shell("uiautomator", "dump", dest)
    if "dumped" not in result.lower():
        return []
    tree = ET.fromstring(adb("exec-out", "cat", dest))
    return [n for n in tree.iter("node") if n.get("package")==pkg]

def bounds(n):
    x1,y1,x2,y2=map(int,re.findall(r"-?\d+",n.get("bounds","")))
    return ((x1+x2)//2,(y1+y2)//2) if x2>x1 and y2>y1 else None

def name(n):
    return (n.get("text") or n.get("content-desc") or "").strip()

def locate(label, field=None):
    end=time.monotonic()+50
    while time.monotonic()<end:
        nodes=hierarchy()
        active=[n for n in nodes if bounds(n)]
        if field is not None:
            edit=[n for n in active if n.get("class")=="android.widget.EditText"]
            for n in edit:
                if label in name(n) or n.get("resource-id","").split("/")[-1]==field[0]:return n
            if len(edit)>=3:return edit[field[1]]
        else:
            for n in active:
                if name(n)==label:return n
            for n in active:
                if label in name(n):return n
        time.sleep(.7)
    raise AssertionError("Не появился элемент %r. Видимые названия: %r"%(label,[name(n)[:50] for n in active if name(n)][:36]))

def press(label, field=None):
    x,y=bounds(locate(label,field))
    print("Tap", label,flush=True)
    shell("input","tap",str(x),str(y))
    time.sleep(.5)

def fill(label,field,text):
    press(label,field)
    shell("input","text",text)
    if re.search(r"mInputShown=true|mIsInputViewShown=true",shell("dumpsys","input_method")):
        shell("input","keyevent","KEYCODE_BACK")
    time.sleep(.6)

assert shell("getprop","ro.kernel.qemu")=="1" or shell("getprop","ro.boot.qemu")=="1"
assert shell("getprop","ro.build.version.sdk")=="35"
assert not shell("pm","list","packages",pkg), "Use a fresh emulator."
# A tall virtual screen keeps both the form and its actions visible when typing.
shell("wm","size","1080x2640")
shell("wm","density","320")
shell("settings","put","secure","show_ime_with_hard_keyboard","0")
install("dist-372/Mango-Mail-1.2.apk")
press("Написать")
fill("О чём письмо",("subject",1),marker)
fill("Начните писать",("body",2),"OfflineDraft")
press("В черновики")
locate(marker)
print("Draft created in 1.2",flush=True)
install("dist-373/Mango-Mail-1.3.apk",True)
assert "versionName=1.3" in shell("dumpsys","package",pkg)
locate(marker)
locate("OfflineDraft")
press("Бизнес")
locate("Клиенты")
press("Записи");locate("Расписание")
press("Продажи");locate("Выручка")
press("Автоматизация");locate("Список задач")
press("Инструменты")
# Check for a real mounted section instead of only the global navigation.
for _ in range(10):
    if any(re.search(r"плеер|музык|маркет|мастерск|студия|инструменты 37|локальн.*файл|дубликат|библиотек|монитор|память|анализ|приватност|георанк|georank|сеть",name(n),re.I) for n in hierarchy()):break
    time.sleep(1)
else: raise AssertionError("No 37.3 tools visible")
press("Плеер");locate("Моя музыка")
press("Почта")
press("Черновики")
locate(marker)
shell("am","force-stop",pkg)
shell("am","start","-W","-n",component)
locate(marker)
print("PASS: 1.2 → 1.3, offline draft retained through install -r and restart, Business and Tools accessible.")
