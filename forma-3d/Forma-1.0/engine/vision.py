"""Standalone U²-NetP and Depth Anything V2 Small inference on CPU.
The compact weights are numerical arrays. No hub, custom ops or remote code.
"""
import hashlib, json, os
from collections import Counter
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

DIR=Path(os.environ.get('FORMA_VISION_DIR',Path(__file__).parent/'vision'))
HASHES={'matte.npz':'96eee10491d0f062e41d23e73216b2cde97a24e5e9da1b4fbdeb3394a1f061a8',
        'depth.npz':'a82e20c3cb81131f0f83f530b4a8dc02eb76ccb7f8e58387c829395a1b2cc04c'}

def ready():
    return all((DIR/name).is_file() for name in HASHES)

def model(name):
    import torch
    torch.set_num_threads(min(int(os.environ.get('FORMA_THREADS','4')),os.cpu_count() or 1))
    p=DIR/name
    if not p.is_file():raise ValueError('Missing vision weights')
    with p.open('rb') as f:
        if hashlib.file_digest(f,'sha256').hexdigest()!=HASHES[name]:
            raise ValueError('Invalid vision weights')
        f.seek(0)
        with np.load(f,allow_pickle=False) as z:
            params={k:torch.from_numpy(z[k]) for k in z.files}
    for k in list(params):
        if k.endswith('.scale'):
            a=params[k[:-6]]
            params[k[:-6]]=(a.reshape(-1,64)*params.pop(k).float()[:,None]).reshape(a.shape)
    return params

def input_tensor(pic,n,normalize=False):
    import torch
    a=np.array(pic.convert('RGB').resize((n,n),Image.Resampling.LANCZOS),np.float32)
    a/=max(1.,float(a.max())) if normalize else 255.
    a=(a-[.485,.456,.406])/[.229,.224,.225]
    return torch.from_numpy(a.astype(np.float32)).permute(2,0,1)[None].contiguous()

def u2(x,params):
    import torch
    import torch.nn.functional as F
    ops=json.loads(params['ops'].numpy().tobytes())
    state={'input.1':x,**params}
    last=Counter(k for _,args,_,_ in ops for k in args)
    for op,keys,out,dil in ops:
        a,*rest=[state[k] for k in keys]
        if op=='Conv':
            w,b=rest
            y=F.conv2d(a,w,b,padding=dil*(w.shape[-1]//2),dilation=dil)
        elif op=='MaxPool':y=F.max_pool2d(a,2,ceil_mode=True)
        elif op=='Resize':y=F.interpolate(a,rest[0].shape[-2:],mode='bilinear',align_corners=False)
        elif op=='Relu':y=F.relu(a)
        elif op=='Sigmoid':y=a.sigmoid()
        elif op=='Add':y=a+rest[0]
        elif op=='Concat':y=torch.cat([a,*rest],dim=1)
        else:raise ValueError('Unknown operation')
        state[out]=y
        for k in keys:
            last[k]-=1
            if not last[k]:del state[k]
    return y[0,0].numpy()

def matte(pic):
    if pic.getextrema()[3][0]<128:return pic,'alpha'
    import torch
    with torch.inference_mode():
        raw=u2(input_tensor(pic,320,True),model('matte.npz'))
    if np.ptp(raw)<.2 or not .013<(raw>.5).mean()<.965:
        raise ValueError('Uncertain foreground')
    # Suppress isolated specks, but keep faint boundaries and small parts.
    components,count=ndi.label(raw>.17)
    area=np.bincount(components.ravel())
    select=area>=max(12,area[1:].max()*.0007)
    select[0]=False
    mask=np.where(select[components],np.clip((raw-.17)/.66,0,1),0.)
    alpha=Image.fromarray(np.rint(mask*255).astype('uint8')).resize(pic.size,Image.Resampling.LANCZOS)
    im=pic.copy()
    im.putalpha(alpha)
    return im,'u2netp'

def dpt(x,w):
    """DINOv2-S/14 backbone, four intermediate layers and relative depth head."""
    import torch
    import torch.nn.functional as F
    def conv(a,p,stride=1):
        k=w[p+'.weight']
        return F.conv2d(a,k,w.get(p+'.bias'),stride=stride,padding=k.shape[-1]//2)
    def linear(a,p):return F.linear(a,w[p+'.weight'],w[p+'.bias'])
    def norm(a,p):return F.layer_norm(a,(384,),w[p+'.weight'],w[p+'.bias'],1e-6)
    def up(a,size):return F.interpolate(a,size=(size,size),mode='bilinear',align_corners=True)
    size=x.shape[-1]
    d=size//14
    p='backbone.embeddings.'
    a=F.conv2d(x,w[p+'patch_embeddings.projection.weight'],w[p+'patch_embeddings.projection.bias'],stride=14)
    a=torch.cat([w[p+'cls_token'],a.flatten(2).transpose(1,2)],1)
    pos=w[p+'position_embeddings']
    if d!=37:
        grid=pos[:,1:].transpose(1,2).reshape(1,384,37,37)
        grid=F.interpolate(grid,(d,d),mode='bicubic',align_corners=False)
        pos=torch.cat([pos[:,:1],grid.flatten(2).transpose(1,2)],1)
    a=a+pos
    layers=[]
    for i in range(12):
        p=f'backbone.encoder.layer.{i}.'
        q=norm(a,p+'norm1')
        q,k,v=[linear(q,p+'attention.attention.'+key).reshape(1,-1,6,64).transpose(1,2) for key in ['query','key','value']]
        attended=F.scaled_dot_product_attention(q,k,v).transpose(1,2).reshape(1,-1,384)
        a=a+linear(attended,p+'attention.output.dense')*w[p+'layer_scale1.lambda1']
        h=F.gelu(linear(norm(a,p+'norm2'),p+'mlp.fc1'))
        a=a+linear(h,p+'mlp.fc2')*w[p+'layer_scale2.lambda1']
        if i in (2,5,8,11):
            j=len(layers)
            p=f'neck.reassemble_stage.layers.{j}.'
            b=norm(a,'backbone.layernorm')[:,1:].transpose(1,2).reshape(1,384,d,d)
            b=conv(b,p+'projection')
            if j in (0,1):b=F.conv_transpose2d(b,w[p+'resize.weight'],w[p+'resize.bias'],stride=4>>j)
            if j==3:b=conv(b,p+'resize',2)
            layers.append(conv(b,'neck.convs.'+str(j)))
    def residual(a,p):return a+conv(F.relu(conv(F.relu(a),p+'convolution1')),p+'convolution2')
    h=None
    for i,b in enumerate(reversed(layers)):
        p=f'neck.fusion_stage.layers.{i}.'
        if h is None:h=b
        else:
            if b.shape!=h.shape:b=up(b,h.shape[-1])
            h=h+residual(b,p+'residual_layer1.')
        h=residual(h,p+'residual_layer2.')
        h=conv(up(h,layers[2-i].shape[-1] if i<3 else h.shape[-1]*2),p+'projection')
    h=up(conv(h,'head.conv1'),size)
    return F.relu(conv(F.relu(conv(h,'head.conv2')),'head.conv3'))[0,0].numpy()

def frame(obj):
    side=round(max(obj.size)/.85)
    layer=Image.new('RGB',(side,side),(128,128,128))
    left,top=(side-obj.width)//2,(side-obj.height)//2
    layer.paste(obj,(left,top),obj)
    return layer,(left,top,left+obj.width,top+obj.height)

def depth(obj):
    import torch
    canvas,rect=frame(obj)
    with torch.inference_mode():
        raw=dpt(input_tensor(canvas,518),model('depth.npz'))
    raw=Image.fromarray(raw).resize(canvas.size,Image.Resampling.BILINEAR).crop(rect)
    raw.thumbnail((768,768),Image.Resampling.BILINEAR)
    a=np.asarray(raw)
    mask=np.asarray(obj.getchannel('A').resize(raw.size))>128
    if mask.sum()<12 or not np.isfinite(a).all():raise ValueError('Uncertain foreground')
    lo,hi=np.percentile(a[mask],[1,99])
    z=np.clip((a-lo)/max(hi-lo,1.e-5),0,1).astype('f4')
    return z,mask

