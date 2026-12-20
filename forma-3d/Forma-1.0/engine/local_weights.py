"""Offline-only model loader: all tensors must come from the local signed-off manifest."""
import sys,os,json,hashlib
from pathlib import Path
HERE=Path(__file__).resolve().parent
MODELS=Path(os.environ.get('FORMA_MODEL_DIR', HERE/'models'))
HASHES=json.loads((HERE/'models.json').read_bytes())

def offline():
    def audit(event,args):
        if event in ('socket.connect','socket.getaddrinfo','socket.sendto'):
            raise PermissionError('Network disabled for Forma inference')
    sys.addaudithook(audit)
    os.environ.setdefault('OMP_WAIT_POLICY','PASSIVE')
    os.environ.setdefault('OPENBLAS_NUM_THREADS','1')
    os.environ.update(HF_HUB_OFFLINE='1',TRANSFORMERS_OFFLINE='1')

def checked_path(name):
    p=MODELS/name
    with p.open('rb') as stream:
        if hashlib.file_digest(stream,'sha256').hexdigest()!=HASHES[name]:raise ValueError('Bad SHA-256 for '+name)
    return p

def packed(name):
    # Read only a known model, never extract archive paths to the filesystem.
    import zipfile
    path=os.environ.get('FORMA_MODEL_ZIP')
    if not path or name not in HASHES or (MODELS/name).exists():return False
    try:
        with zipfile.ZipFile(path) as z:
            return 0 < z.getinfo('Mango-Forma/engine/models/'+name).file_size <= 512*1024**2
    except (KeyError,OSError,zipfile.BadZipFile):return False

def unpack(name):
    import torch
    if packed(name):
        import io,zipfile
        with zipfile.ZipFile(os.environ['FORMA_MODEL_ZIP']) as z:
            member=z.getinfo('Mango-Forma/engine/models/'+name)
            if member.file_size>512*1024**2: raise ValueError('Model too large')
            blob=z.read(member)
        if hashlib.sha256(blob).hexdigest()!=HASHES[name]: raise ValueError('Bad SHA-256 for '+name)
        with io.BytesIO(blob) as buf:
            state=torch.load(buf,weights_only=True,map_location='cpu')
        del blob
    else:
        state=torch.load(checked_path(name),weights_only=True,map_location='cpu',mmap=True)
    for k in list(state):
        if not k.endswith('.scale'):continue
        scale=state.pop(k).float()
        a=state[k[:-6]]
        state[k[:-6]]=(a.reshape(-1,64).float()*scale).reshape(a.shape)
    return {k:x.float() if x.is_floating_point() else x for k,x in state.items()}

def load_config(label):
    import yaml
    f={'diffusion':'diffusion_config.yaml','decoder':'vector_decoder_config.yaml','text300M':'text_cond_config.yaml'}[label]
    return yaml.safe_load((HERE/'config'/f).read_bytes())

class TextEncoder:
    feature_dim=768
    def __init__(self,device,**kwargs):
        import torch,clip
        self.device=device
        self.tokenize=clip.tokenize
        # Only the text tower of OpenAI CLIP ViT-L/14 is required.
        ctx=77
        mask=torch.full((ctx,ctx),float('-inf')).triu_(1)
        tower=torch.nn.Module()
        tower.token_embedding=torch.nn.Embedding(49408,768)
        tower.positional_embedding=torch.nn.Parameter(torch.empty(ctx,768))
        tower.text_projection=torch.nn.Parameter(torch.empty(768,768))
        tower.transformer=clip.model.Transformer(768,12,12,mask)
        tower.ln_final=clip.model.LayerNorm(768)
        tower.load_state_dict(unpack('clip-q6.pt'),strict=True)
        self.tower=tower.eval().to(device)

    def __call__(self,batch_size,texts=None,embeddings=None,**kwargs):
        if embeddings is not None:return embeddings
        import torch
        ids=self.tokenize(list(texts),truncate=True).to(self.device)
        m=self.tower
        x=m.token_embedding(ids)+m.positional_embedding
        x=m.ln_final(m.transformer(x.transpose(0,1)).transpose(0,1))
        y=x[torch.arange(len(ids),device=ids.device),ids.argmax(-1)]@m.text_projection
        return torch.nn.functional.normalize(y,dim=-1)

def load_model(name,device):
    from shap_e.models.configs import model_from_config
    from shap_e.models.generation import transformer
    transformer.FrozenImageCLIP=TextEncoder
    label={'text300M':'text','decoder':'decoder'}[name]
    model=model_from_config(load_config(name),device=device)
    model.load_state_dict(unpack(label+'-q6.pt'),strict=True)
    return model.eval()
