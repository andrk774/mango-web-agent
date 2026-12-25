"""Copy a local GGUF without overwriting existing files or running model code."""
import sys, os, shutil, hashlib, tempfile
from pathlib import Path
base=Path(__file__).resolve().parent
if __name__=='__main__':sys.path.insert(0,str(base))
import localai as ai
from project import check
def add(source,folder):
    p=Path(source).absolute()
    check(folder.resolve()==folder and folder.is_dir(),'Проверьте GPU-Models')
    sig=ai.stamp(p)
    ai.metadata(p,sig)
    ref=ai.expected(p)
    dest=folder/p.name
    check(not p.name.startswith('.') and not dest.exists() and not dest.is_symlink(),'Файл уже есть или имя недопустимо')
    side=dest.with_name(dest.name+'.sha256')
    check(not side.exists() and not side.is_symlink(),'Уже есть контрольная сумма для этого имени')
    check(shutil.disk_usage(folder).free>sig[2]+16*ai.MIB,'Недостаточно свободного места для копии')
    with tempfile.TemporaryDirectory(dir=folder) as d:
        tmp=Path(d)/'file.part'
        h=hashlib.sha256()
        with p.open('rb') as src,tmp.open('xb') as out:
            for block in iter(lambda:src.read(4*ai.MIB),b''):
                out.write(block)
                h.update(block)
            out.flush();os.fsync(out.fileno())
        check(ai.stamp(p)==sig and tmp.stat().st_size==sig[2],'Исходный файл изменился')
        check(not ref or h.hexdigest()==ref,'SHA-256 не совпал')
        # Hard-link the completed copy, never link the outside original.
        def finish(src,target):
            if os.name=='nt':os.rename(src,target)
            else:os.link(src,target)
        if ref:
            checksum=Path(d)/'reference'
            checksum.write_text(ref+'\n',encoding='ascii')
            finish(checksum,side)
        finish(tmp,dest)
    return h.hexdigest()
if __name__=='__main__':
    try:
        check(len(sys.argv)==2,'Перетащите файл GGUF на Add-Model.cmd')
        print('SHA-256',add(sys.argv[1],base.parent/'GPU-Models'))
        print('В Центре нажмите «Обновить список».')
    except (OSError,ValueError,RuntimeError) as e:
        print('Импорт не выполнен.',e)
        sys.exit(1)
