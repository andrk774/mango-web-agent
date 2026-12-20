"""Developer tool to rebuild block-quantized Shap-E weights from the OpenAI releases."""
from pathlib import Path
import hashlib,json,sys
import torch

def encode(src,dest):
    hashes={url.split('/')[-1]:h for url,h in json.loads(Path(__file__).with_name('weights.json').read_bytes()).items()}
    for file,label in [('text_cond.pt','text'),('vector_decoder.pt','decoder'),('ViT-L-14.pt','clip')]:
        path=src/file
        with path.open('rb') as f:
            if hashlib.file_digest(f,'sha256').hexdigest()!=hashes[file]:raise ValueError(file)
        if label=='clip':
            raw=torch.jit.load(str(path),map_location='cpu').state_dict()
            state={k:a for k,a in raw.items() if k.startswith(('token_embedding.','positional_embedding','ln_final.','transformer.','text_projection'))}
            del raw
        else:
            state=torch.load(path,weights_only=True,map_location='cpu')
        out={}
        for k,x in state.items():
            if x.numel()>=16384 and x.numel()%64==0:
                r=x.float().reshape(-1,64)
                scale=r.abs().amax(dim=1,keepdim=True).clamp_min(1e-5)/31
                out[k]=(r/scale).round().clamp_(-31,31).to(torch.int8).reshape(x.shape)
                out[k+'.scale']=scale.half()
            else:out[k]=x
        target=dest/(label+'-q6.pt')
        with target.open('xb') as f:torch.save(out,f)
        with target.open('rb') as f:print(label,target.stat().st_size,hashlib.file_digest(f,'sha256').hexdigest(),flush=True)
        del state,out
if __name__=='__main__':
    torch.set_num_threads(3)
    encode(*map(Path,sys.argv[1:]))
