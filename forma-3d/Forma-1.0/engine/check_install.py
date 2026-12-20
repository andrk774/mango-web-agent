"""Self-test for a freshly extracted portable release. Read only, no downloads."""
import hashlib
from pathlib import Path
import sys
if __name__=="__main__":sys.path.insert(0,str(Path(__file__).resolve().parent))
from local_weights import offline, checked_path, HASHES, HERE

def main():
    offline()
    root=HERE.parent
    print('Проверка локальных файлов, подключение к интернету не требуется.')
    manifest=root/'SHA256SUMS'
    if manifest.exists():
        rows=manifest.read_text(encoding='utf8').splitlines()
        for i,line in enumerate(rows,1):
            h,k=line.split('  ',1)
            if (i%1000)==0:print('Проверено',i,'из',len(rows),flush=True)
            target=(root/k).resolve()
            if not target.is_relative_to(root):raise ValueError('Путь за пределами каталога программы')
            with target.open('rb') as f:
                if hashlib.file_digest(f,'sha256').hexdigest()!=h:raise ValueError('Повреждён файл '+k)
    for key in HASHES:checked_path(key)
    import vision, novel, selection
    if not vision.ready():raise ValueError("Отсутствуют модели в engine/vision")
    vision.model('matte.npz')
    vision.model('depth.npz')
    print('Проверка движков…',flush=True)
    import torch
    import clip
    import photo
    import infer
    import xatlas, finish, hull
    from skimage.registration import optical_flow_tvl1
    assert xatlas.Atlas().mesh_count == 0
    from shap_e.models.configs import model_from_config
    from local_weights import load_config
    assert load_config('text300M')['name']=='SplitVectorDiffusion'
    assert load_config('decoder')['name']=='ChannelsDecoder'
    tokens=clip.tokenize(['a small house'])
    assert tokens.shape==(1,77)
    assert torch.equal(torch.eye(2) @ torch.eye(2),torch.eye(2))
    assert photo.prepare(root/'examples/corgi-input.png').size==(512,512)
    import hardware
    _,report=hardware.pick()
    for c in report['cards']:
        print(c['name'],'· всего',c['total'] or '—','МиБ · свободно',c['free'] if c['free'] is not None else '—','МиБ')
    for k,e in report['engines'].items():
        print(e['name'],'·',e['reason'] or 'Доступен по данным установки и видеопамяти')
    print('Автовыбор по фото ·',report['model'],'·',report['device'])
    print('Компоненты Forma 1.0 доступны. Запустите Start-3D.cmd.')

if __name__=='__main__':
    try:main()
    except Exception as e:
        print(type(e).__name__,str(e),file=sys.stderr)
        print('Проверьте целостность распакованной папки и наличие Visual C++ x64.',file=sys.stderr)
        sys.exit(1)
