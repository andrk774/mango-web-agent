"""Mango Forma • one local Shap-E inference, no HTTP upload."""
# The portable interpreter points at the base engine in python313._pth.
# Put the side-by-side update first, including in spawned workers.
if __name__ == '__main__':
    import sys
    from pathlib import Path
    sys.path.insert(0, str(Path(__file__).resolve().parent))
import os, time, gc, json, warnings
from pathlib import Path
from local_weights import offline, load_config, load_model
offline()
import numpy as np
from geometry import repair
import torch


from shap_e.diffusion.gaussian_diffusion import diffusion_from_config
from shap_e.diffusion.sample import sample_latents
from shap_e.models.nn.camera import DifferentiableCameraBatch, DifferentiableProjectiveCamera
from shap_e.util.collections import AttrDict

@torch.no_grad()
def generate(text, seed=17, steps=28, grid=72, progress=print):
    torch.set_num_threads(min(int(os.environ.get('FORMA_THREADS','4')),os.cpu_count() or 1))
    # Use PyTorch scaled dot-product attention to avoid constructing a dense attention matrix.
    from shap_e.models.generation.transformer import QKVMultiheadAttention
    def attention(self,qkv):
        b,t,_=qkv.shape
        q,k,v=qkv.reshape(b,t,self.heads,-1).transpose(1,2).chunk(3,dim=-1)
        return torch.nn.functional.scaled_dot_product_attention(q,k,v).transpose(1,2).reshape(b,t,-1)
    QKVMultiheadAttention.forward=attention
    device=torch.device('cuda' if torch.cuda.is_available() else 'cpu')
    if not text.strip():raise ValueError('Prompt required')
    kwargs={'texts':[text.strip()]}
    progress('Подготовка CLIP')
    model=load_model('text300M',device)
    diffusion=diffusion_from_config(load_config('diffusion'))
    torch.manual_seed(seed)
    progress('Диффузия · '+str(steps)+' шагов')
    latent=sample_latents(batch_size=1,model=model,diffusion=diffusion,model_kwargs=kwargs,
         guidance_scale=15.,clip_denoised=True,
         use_fp16=device.type=='cuda',use_karras=True,karras_steps=steps,
         sigma_min=1e-3,sigma_max=160,s_churn=0,progress=True,device=device)
    del model,diffusion
    gc.collect()
    if device.type=='cuda':torch.cuda.empty_cache()
    progress('Расчёт формы и цвета')
    decoder=load_model('decoder',device)
    decoder.renderer.grid_size=grid
    def axis(a):return torch.tensor([a],device=device,dtype=torch.float32)
    camera=DifferentiableProjectiveCamera(origin=axis([0,-4,0]),x=axis([1,0,0]),y=axis([0,0,-1]),
                    z=axis([0,1,0]),width=2,height=2,x_fov=.7,y_fov=.7)
    cameras=DifferentiableCameraBatch(shape=(1,1),flat_camera=camera)
    result=decoder.renderer.render_views(AttrDict(cameras=cameras,query_batch_size=4096),
        params=decoder.bottleneck_to_params(latent),
        options=AttrDict(rendering_mode='stf',render_with_direction=False))
    raw=result.raw_meshes[0].tri_mesh()
    p=raw.verts[:,[0,2,1]].copy()
    p[:,2]*=-1
    c=np.stack([raw.vertex_channels[x] for x in 'RGB'],axis=-1)
    if len(p)<10 or not len(raw.faces) or not np.isfinite(p).all() or not np.isfinite(c).all():
        raise ValueError('Empty geometry')
    progress('Подготовка сетки')
    return repair(dict(format='forma/1',source='Shap-E · текст',seed=seed,
                steps=steps,grid=grid,positions=np.round(p.astype(float),6).reshape(-1).tolist(),
                triangles=raw.faces.astype(int).reshape(-1).tolist(),
                colors=np.round(c.clip(0,1)*255).astype(int).reshape(-1).tolist()))

if __name__=='__main__':
    from cpu import text_main
    text_main(generate)
