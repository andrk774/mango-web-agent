"""Rebuild the compact TripoSR weight set from the verified MIT checkpoint."""
from pathlib import Path
from hashlib import file_digest
import sys
import torch

ORIGINAL_SHA='429e2c6b22a0923967459de24d67f05962b235f79cde6b032aa7ed2ffcd970ee'
# https://huggingface.co/stabilityai/TripoSR/resolve/5b521936b01fbe1890f6f9baed0254ab6351c04a/model.ckpt
def digest(p):
    with Path(p).open('rb') as stream:return file_digest(stream,'sha256').hexdigest()

def pack(source,target):
    torch.set_num_threads(3)
    if digest(source)!=ORIGINAL_SHA:raise ValueError('Unexpected checkpoint SHA-256')
    state=torch.load(source,weights_only=True,map_location='cpu',mmap=True)
    print(len(state), state['tokenizer.embeddings'].shape,flush=True)
    out={}
    for k,a in state.items():
        if a.ndim==2 and a.numel()>=262144 and a.shape[1]%64==0:
            r=a.float().reshape(-1,64)
            scale=r.abs().amax(dim=1,keepdim=True).clamp_min(1e-6)/127
            out[k]=(r/scale).round().clamp_(-127,127).to(torch.int8).reshape(a.shape)
            out[k+'.scale']=scale.half()
        else:
            out[k]=a.half() if a.numel()>=100000 else a
    with Path(target).open('xb') as f:torch.save(out,f)
    print(digest(target),Path(target).stat().st_size,flush=True)

if __name__=='__main__':pack(sys.argv[1],sys.argv[2])
