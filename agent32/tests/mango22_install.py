"""Check unpacked binaries by hash and simulate per-user file installation in temp space."""
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile
import sys
root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root))
from desk20.install22 import check, install

with TemporaryDirectory() as d:
    local=Path(d)/'Локальные приложения'
    menu=Path(d)/'Главное меню'
    with ZipFile(Path(sys.argv[1]) if len(sys.argv)>1 else root/'public/Mango-Desktop.zip') as z:
        z.extractall(d)
    folder=Path(d)/'Mango-Desktop'
    manifest=check(folder)
    (folder/'private.env').write_text('dummy')
    dest=install(folder,local,menu)
    assert not (dest/'private.env').exists()
    assert check(dest)==manifest
    assert (menu/'Mango 31.cmd').is_file()
    (dest/'state').write_text('preserve me')
    second=install(folder,local,menu)
    assert second!=dest and (dest/'state').read_text()=='preserve me'
    assert (menu/'Mango 31-2.cmd').is_file()
    (folder/'public/desktop20.js').write_text('tamper')
    try:
        install(folder,local,menu)
    except ValueError as e:
        assert 'SHA-256' in str(e)
    else:
        raise AssertionError('Modified JS accepted')
    print('PASS',len(manifest),'verified files, clean install, side-by-side install, user file excluded, tamper rejected')
