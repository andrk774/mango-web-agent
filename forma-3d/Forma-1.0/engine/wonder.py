"""Opt-in Wonder3D view generator. All third-party code and weights are local."""
from pathlib import Path
import sys
if __name__=='__main__':sys.path.insert(0,str(Path(__file__).resolve().parent))
from local_weights import offline
SIDES=('front','front_right','right','back','left','front_left')

def paths():
    import hardware
    root=hardware.HOME/'wonder3d'
    return hardware.vpython(root),root/'weights',root/'pipeline'/'pipeline.py'

def installed():
    exe,weights,pipeline=paths()
    return all(p.is_file() for p in (exe,weights/'model_index.json',pipeline))

def prepare(src,target):
    from PIL import Image
    from finish import foreground,has_mask
    img=foreground(src,True,1024)
    if not has_mask(img):raise ValueError('Mask')
    img.thumbnail((204,204),Image.Resampling.LANCZOS)
    canvas=Image.new('RGBA',(256,256))
    canvas.alpha_composite(img,((256-img.width)//2,(256-img.height)//2))
    canvas.save(target)
    return canvas

def run(src,out):
    import torch
    from PIL import Image
    from diffusers import DiffusionPipeline
    if not torch.cuda.is_available():raise RuntimeError('CUDA required')
    _,weights,pipeline=paths()
    ref=Image.open(src).convert('RGBA')
    img=Image.new('RGB',ref.size,'white')
    img.paste(ref,mask=ref.getchannel('A'))
    model=DiffusionPipeline.from_pretrained(str(weights),custom_pipeline=str(pipeline),
                  torch_dtype=torch.float16,local_files_only=True).to('cuda:0')
    with torch.inference_mode():
        predicted=model(img,num_inference_steps=20,output_type='pt',guidance_scale=1.).images
    if tuple(predicted.shape)!=(12,3,256,256):raise ValueError('Unexpected Wonder3D output')
    # The first six are normals. The colour views follow in the same order.
    for side,im in zip(SIDES,predicted[6:]):
        pixels=im.detach().permute(1,2,0).float().clamp(0,1).mul(255).round().byte().cpu().numpy()
        Image.fromarray(pixels).save(out/(side+'.png'))

def check(ref,folder):
    from PIL import Image
    import numpy as np
    from finish import foreground,has_mask
    from novel import png
    def silhouette(im):
        a=im.getchannel('A')
        box=a.getbbox()
        if not box:raise ValueError('Mask')
        crop=a.crop(box)
        crop.thumbnail((112,112))
        dst=Image.new('L',(128,128))
        dst.paste(crop,((128-crop.width)//2,(128-crop.height)//2))
        return np.asarray(dst)>127
    def score(a,b):
        return np.count_nonzero(a&b)/max(1,np.count_nonzero(a|b))
    imgs={}
    for side in SIDES:
        img=foreground(folder/(side+'.png'),True,256)
        if has_mask(img) and min(img.size)>=16:imgs[side]=img
    actual=silhouette(ref)
    if 'front' not in imgs or score(actual,silhouette(imgs['front']))<.63:
        raise ValueError('Front mismatch')
    accepted={}
    if 'back' in imgs and score(actual,silhouette(imgs['back'])[:,::-1])>=.55:accepted['back']=png(imgs['back'])
    if 'right' in imgs and 'left' in imgs and score(silhouette(imgs['right']),silhouette(imgs['left'])[:,::-1])>=.62:
        for side in ('right','left'):accepted[side]=png(imgs[side])
    if not accepted:raise ValueError('No consistent views')
    return accepted

if __name__=='__main__':
    offline()
    run(Path(sys.argv[1]),Path(sys.argv[2]))
