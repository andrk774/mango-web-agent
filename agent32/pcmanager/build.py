"""Rebuild the portable Windows client using local Go modules and the Web Agent UI."""
import os,shutil,subprocess,tempfile,zipfile
from pathlib import Path
here=Path(__file__).resolve().parent
public=here.parent/'public'
with tempfile.TemporaryDirectory() as tmp:
    tmp=Path(tmp)
    for f in ['go.mod','go.sum','remote.go','xterm.js','xterm.css','remote.js','core.go','main_windows.go','inventory.ps1','index.html']:shutil.copyfile(here/f,tmp/f)
    for f in ['pc16.js','pc16.css']:shutil.copyfile(public/f,tmp/f)
    exe=tmp/'Mango-PC.exe'
    subprocess.run(['go','build','-trimpath','-buildvcs=false','-ldflags=-s -w','-o',str(exe),'.'],cwd=tmp,env={**os.environ,'CGO_ENABLED':'0','GOOS':'windows','GOARCH':'amd64','GOPROXY':'off'},check=True)
    with zipfile.ZipFile(tmp/'Mango-PC.zip','w',compression=8) as z:
        z.write(exe,exe.name)
        for file in ['XTERM_LICENSE','GO_LICENSES.txt']:z.write(here/file,file)
        z.write(here.parent/'PC_MANAGER_RU.md','ПРОЧТИ.md')
    shutil.copyfile(tmp/'Mango-PC.zip',public/'Mango-PC.zip')
