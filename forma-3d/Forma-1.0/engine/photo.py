"""Local single-image reconstruction, TripoSR (Tripo AI & Stability AI, MIT).
The implementation uses PyTorch SDPA and scikit-image. No remote model or tokenizer.
See third_party/TripoSR-LICENSE.txt and https://github.com/VAST-AI-Research/TripoSR
"""
# The portable interpreter points at the base engine in python313._pth.
# Put the side-by-side update first, including in spawned workers.
if __name__ == '__main__':
    import sys
    from pathlib import Path
    sys.path.insert(0, str(Path(__file__).resolve().parent))
from local_weights import offline,unpack
offline()
from pathlib import Path
import argparse,json,time,math,os
import numpy as np
from PIL import Image,ImageOps
from scipy import ndimage
from skimage.measure import marching_cubes
import torch
import torch.nn.functional as F
from geometry import repair

def prepare(path,cutout=True,openings=False):
    from finish import foreground
    obj=foreground(path,cutout,openings=openings)
    side=round(max(obj.size)/.85)
    layer=Image.new('RGB',(side,side),(128,128,128))
    layer.paste(obj,((side-obj.width)//2,(side-obj.height)//2),obj)
    return layer.resize((512,512),Image.Resampling.LANCZOS)

def attention(q,k,v,heads):
    def split(x):return x.reshape(1,x.shape[1],heads,-1).transpose(1,2)
    return F.scaled_dot_product_attention(*map(split,(q,k,v))).transpose(1,2).reshape_as(q)

class Reconstructor:
    def __init__(self,state,device):
        self.w={k:v.to(device) for k,v in state.items()}
        self.device=device

    def linear(self,x,s):
        return F.linear(x,self.w[s+'.weight'],self.w.get(s+'.bias'))

    def norm(self,x,s,eps=1e-5):
        return F.layer_norm(x,(x.shape[-1],),self.w[s+'.weight'],self.w[s+'.bias'],eps)

    def image_features(self,img):
        x=torch.from_numpy(np.array(img,dtype=np.float32)/255).to(self.device)
        x=(x-x.new_tensor([.485,.456,.406]))/x.new_tensor([.229,.224,.225])
        pre='image_tokenizer.model.'
        emb=pre+'embeddings.'
        patch=emb+'patch_embeddings.projection.'
        x=F.conv2d(x.permute(2,0,1)[None],self.w[patch+'weight'],self.w[patch+'bias'],stride=16)
        pos=self.w[emb+'position_embeddings']
        grid=F.interpolate(pos[:,1:].transpose(1,2).reshape(1,768,14,14),size=(32,32),mode='bicubic',align_corners=False)
        x=torch.cat((self.w[emb+'cls_token']+pos[:,:1],(x+grid).flatten(2).transpose(1,2)),dim=1)
        for n in range(12):
            p=pre+'encoder.layer.'+str(n)+'.'
            h=self.norm(x,p+'layernorm_before',1e-12)
            q,k,v=[self.linear(h,p+'attention.attention.'+l) for l in ('query','key','value')]
            x=x+self.linear(attention(q,k,v,12),p+'attention.output.dense')
            h=self.norm(x,p+'layernorm_after',1e-12)
            x=x+self.linear(F.gelu(self.linear(h,p+'intermediate.dense')),p+'output.dense')
        return self.norm(x,pre+'layernorm',1e-12)

    def planes(self,img,progress):
        ctx=self.image_features(img)
        skip=self.w['tokenizer.embeddings'].transpose(0,1).reshape(1,1024,-1)
        h=F.group_norm(skip,32,self.w['backbone.norm.weight'],self.w['backbone.norm.bias'],1e-6)
        x=self.linear(h.transpose(1,2),'backbone.proj_in')
        for n in range(16):
            progress('Расчёт объёма · блок '+str(n+1)+' из 16')
            p='backbone.transformer_blocks.'+str(n)+'.'
            for layer in ('1','2'):
                q=self.norm(x,p+'norm'+layer)
                kv=q if layer=='1' else ctx
                prefix=p+'attn'+layer+'.'
                h=attention(self.linear(q,prefix+'to_q'),self.linear(kv,prefix+'to_k'),self.linear(kv,prefix+'to_v'),16)
                x=x+self.linear(h,prefix+'to_out.0')
            h=self.norm(x,p+'norm3')
            a,b=self.linear(h,p+'ff.net.0.proj').chunk(2,-1)
            x=x+self.linear(a*F.gelu(b),p+'ff.net.2')
        x=skip+self.linear(x,'backbone.proj_out').transpose(1,2)
        return F.conv_transpose2d(x.reshape(1024,3,32,32).transpose(0,1).contiguous(),
                 self.w['post_processor.upsample.weight'],self.w['post_processor.upsample.bias'],stride=2)

    def sample(self,planes,xyz):
        grid=torch.stack((xyz[:,[0,1]],xyz[:,[0,2]],xyz[:,[1,2]]),0)
        ft=F.grid_sample(planes,grid[:,None],align_corners=False).reshape(120,-1).t().contiguous()
        for l in range(0,18,2):ft=F.silu(self.linear(ft,'decoder.layers.'+str(l)))
        return self.linear(ft,'decoder.layers.18')

    def field(self,planes,n,progress,adaptive=False):
        from sampling import density
        side=torch.linspace(-1,1,n,device=self.device)
        chunk=65536
        def evaluate(ids):
            idx=torch.from_numpy(ids).to(self.device)
            xyz=torch.stack((side[idx//(n*n)],side[(idx//n)%n],side[idx%n]),1)
            raw=self.sample(planes,xyz)[:,0]
            return (raw-1-math.log(25.)).clamp(-15,15).cpu().numpy()
        field,samples=density(n,evaluate,progress,adaptive,chunk)
        if not np.isfinite(field).all() or field.max()<=0:raise ValueError('No surface')
        # Interpolate the density in log space. A mild low pass reduces voxel steps.
        field=ndimage.gaussian_filter(field,sigma=.54)
        field[[0,-1]]=-15
        field[:,[0,-1]]=-15
        field[:,:,[0,-1]]=-15
        return field,samples

    def surface(self,planes,n,progress,adaptive=False):
        field,samples=self.field(planes,n,progress,adaptive)
        chunk=65536
        verts,faces,*_=marching_cubes(field,level=0.,allow_degenerate=False)
        if not 3<=len(verts)<=700000:raise ValueError('Try lower resolution')
        xyz=verts.copy()*(2/(n-1))-1
        progress('Подготовка цвета вершин')
        cols=[]
        for points in torch.from_numpy(xyz).split(chunk):
            cols.append(self.sample(planes,points.to(self.device))[:,1:].sigmoid().cpu().numpy())
        # Convert Z up and +X camera to Y up and +Z camera.
        v=xyz[:,[1,2,0]]*.87
        a,b,c=v[faces].transpose(1,0,2)
        if np.einsum('ij,ij->',a,np.cross(b,c))<0:faces=faces[:,[0,2,1]]
        return repair(dict(format='forma/1',source='TripoSR · фото',samples=samples,colorEncoding='srgb',grid=n,steps=0,seed=0,
            positions=np.round(v.astype(float),7).ravel().tolist(),triangles=faces.ravel().tolist(),
            colors=np.rint(np.vstack(cols).clip(0,1)*255).astype(np.uint8).ravel().tolist()))

@torch.inference_mode()
def generate(image,grid,cutout=True,progress=print,adaptive=False):
    torch.set_num_threads(min(int(os.environ.get('FORMA_THREADS','4')),os.cpu_count() or 1))
    progress('Подготовка фотографии')
    img=prepare(image,cutout)
    device=torch.device('cuda' if torch.cuda.is_available() else 'cpu')
    progress('Подготовка TripoSR')
    net=Reconstructor(unpack('triposr-q8.pt'),device)
    planes=net.planes(img,progress)
    return net.surface(planes,grid,progress,adaptive)

if __name__=='__main__':
    from cpu import photo_main
    photo_main(generate)
