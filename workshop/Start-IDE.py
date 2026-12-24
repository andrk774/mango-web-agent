"""Launch the dedicated offline editor profile. Never edit existing VS Code preferences."""
from pathlib import Path
import sys,os,json,zipfile,subprocess
def prepare(root,home):
    src=root/'Mango-Workshop-36.4.vsix'
    base=home/'editor-36.4'
    if base.resolve()!=base:raise ValueError('Проверьте путь профиля')
    base.mkdir(mode=0o700,parents=True,exist_ok=True)
    ext=base/'extensions';user=base/'profile';folder=user/'User'
    for path in (ext,folder):
        if path.resolve()!=path:raise ValueError('Ссылка вместо каталога')
        path.mkdir(parents=True,exist_ok=True)
    settings={'telemetry.telemetryLevel':'off','telemetry.enableTelemetry':False,'telemetry.enableCrashReporter':False,
      'extensions.autoUpdate':False,'extensions.autoCheckUpdates':False,'extensions.ignoreRecommendations':True,
      'extensions.showRecommendationsOnlyOnDemand':True,'update.mode':'none','workbench.enableExperiments':False,
      'workbench.startupEditor':'none','workbench.settings.enableNaturalLanguageSearch':False,
      'workbench.tips.enabled':False,'npm.fetchOnlinePackageInfo':False,'typescript.disableAutomaticTypeAcquisition':True,
      'git.autofetch':False,'chat.disableAIFeatures':True,'http.proxySupport':'off','json.schemaDownload.enable':False,
      'mango35.deviceOnly':True,'mango35.python':sys.executable}
    target=folder/'settings.json'
    if target.is_symlink():raise ValueError('Недопустимая ссылка')
    if target.exists():
        current=json.loads(target.read_text('utf-8'))
        if any(current.get(k)!=v for k,v in settings.items()):raise ValueError('В отдельном профиле изменены настройки. Проверьте '+str(target))
    else:
        with target.open('x',encoding='utf-8') as f:json.dump(settings,f,ensure_ascii=False,indent=2)
    plugin=ext/'mango-local.mango-workshop-1.5.0'
    with zipfile.ZipFile(src) as z:
        expected=set()
        for name in z.namelist():
            if not name.startswith('extension/') or name.endswith('/'):continue
            path=plugin/name[10:]
            if not path.resolve().is_relative_to(plugin) or path.resolve()!=path:raise ValueError('Проверьте VSIX')
            expected.add(path);data=z.read(name)
            if path.exists() and path.read_bytes()!=data:raise ValueError('Файлы расширения отличаются')
            if not path.exists():
                path.parent.mkdir(parents=True,exist_ok=True)
                with path.open('xb') as out:out.write(data)
            if path.name=='mango-cert':path.chmod(0o700)
        if not (plugin/'extension.js').is_file() or any(f.is_symlink() or (not f.is_dir() and f not in expected) for f in ext.rglob('*')):
            raise ValueError('Выберите отдельный пустой каталог расширений')
    return ['--user-data-dir',str(user),'--extensions-dir',str(ext),'--disable-telemetry','--disable-updates','--new-window']
if __name__=='__main__':
    if len(sys.argv)!=3:raise SystemExit('Start-IDE <editor executable> <trusted project>')
    editor=Path(sys.argv[1]).resolve(strict=True);project=Path(sys.argv[2]).resolve(strict=True)
    if not editor.is_file() or not project.is_dir():raise SystemExit('Укажите программу редактора и каталог проекта')
    root=Path(__file__).resolve().parent
    home=Path(os.environ.get('MANGO36_HOME') or Path.home()/'.mango-workshop').resolve()
    if home.is_relative_to(project):raise SystemExit('Выберите отдельную папку проекта')
    args=prepare(root,home)
    env=os.environ.copy()
    env.update(MANGO_DEVICE_ONLY='1',DO_NOT_TRACK='1',HF_HUB_OFFLINE='1',HF_HUB_DISABLE_TELEMETRY='1',OTEL_SDK_DISABLED='true')
    subprocess.run([str(editor),*args,str(project)],env=env,check=True)
