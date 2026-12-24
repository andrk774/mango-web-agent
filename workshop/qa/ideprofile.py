"""Only the separate editor settings directory, never an existing editor installation."""
import runpy,tempfile,sys,os,json
from pathlib import Path
q=Path(__file__).resolve().parents[1]
prepare=runpy.run_path(str(q/'Start-IDE.py'))['prepare']
with tempfile.TemporaryDirectory() as d:
    base=Path(d)
    for i in range(2):
        args=prepare(Path(os.environ.get('F',q)),base)
        assert '--disable-telemetry' in args
        data=json.loads((Path(args[1])/'User/settings.json').read_bytes())
        assert data['mango35.deviceOnly'] and not data['extensions.autoUpdate'] and data['telemetry.telemetryLevel']=='off'
        assert (Path(args[3])/'mango-local.mango-workshop-1.5.0/app/artex.js').read_bytes()==(q/'app/artex.js').read_bytes()
    print('Dedicated editor profile generation, settings and VSIX OK')
