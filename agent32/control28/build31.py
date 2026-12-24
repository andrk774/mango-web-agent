"""Convert the unmodified Android source tree from the 30 kit into Bridge 0.9."""
import shutil,sys
from pathlib import Path

def prepare(project):
    app=project/'app'
    build=app/'build.gradle.kts'
    text=build.read_text().replace('versionCode = 2608','versionCode = 2609').replace('versionName = "0.8.0"','versionName = "0.9.0"')
    assert 'versionCode = 2609' in text
    build.write_text(text)
    java=app/'src/main/java/app/mango/bridge'
    shutil.copyfile(Path(__file__).with_name('CenterActivity.java'),java/'CenterActivity.java')
    f=java/'MainActivity.java'
    s=f.read_text().replace('Mobile Bridge  0.8','Mobile Bridge  0.9')
    for name in ('MainActivity','DeckScan'):
        s=s.replace('new Intent(this,org.mango.controldeck.'+name+'.class)',
                    'new Intent().setClassName(this,"org.mango.controldeck.'+name+'")')
    f.write_text(s)
if __name__=='__main__':prepare(Path(sys.argv[1]))
