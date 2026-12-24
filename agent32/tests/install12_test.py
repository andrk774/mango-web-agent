"""Validate the unpacked Linux bundle and refusal paths without changing system state."""
import sys
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
import subprocess

root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root))
import install12 as setup

with TemporaryDirectory() as tmp:
    folder=Path(tmp)
    with patch.multiple(setup, APP=folder/"app", UNIT=folder/"test.service", STATE=folder/"data"):
        setup.fresh(False)
        for spot in [setup.APP, setup.UNIT, setup.STATE]:
            spot.write_bytes(b"sentinel")
            try:
                setup.fresh(False)
            except SystemExit:
                assert spot.read_bytes()==b"sentinel"
            else:
                raise AssertionError(spot)
            spot.unlink()
        try:
            setup.fresh(True)
        except SystemExit:
            pass
        else:
            raise AssertionError("resume without marker")
    if (root/'SHA256SUMS').is_file():
        def run(script,*args,ok=True):
            res=subprocess.run([sys.executable,'-I',script,*args],capture_output=True)
            assert (res.returncode==0)==ok,res.stderr[:250]
        stage=folder/"stage"
        run(root/"install12.py","--check")
        run(root/"install12.py","--stage",stage)
        run(stage/"install12.py","--check")
        run(root/"install12.py","--stage",stage,ok=False)
        assert not any((stage/d).exists() for d in setup.BLOCKED)
        (stage/"run.py").write_bytes(b"changed")
        run(stage/"install12.py","--check",ok=False)
        print('Verified unpacked manifest, isolated staging and corruption detection')
print('Existing program, data and unit protected')
