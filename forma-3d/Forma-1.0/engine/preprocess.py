"""Optional bounded preprocessing, performed after extraction of the foreground."""
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from detail import source_rgb

def even_light(obj):
    """Estimate the smooth luma gradient only on covered pixels, in log space.
    Do not turn dark cutout borders or saturated specular points into shading.
    """
    small=obj.copy()
    small.thumbnail((224,224),Image.Resampling.LANCZOS)
    a=np.asarray(small,'f4')/255.
    y=a[:,:,:3]@np.array([.2126,.7152,.0722],'f4')
    good=(a[:,:,3]>.7)&(y>.06)&(y<.96)
    if good.sum()<40:return obj
    log=np.log(np.maximum(y,.045))
    lo,mid,hi=np.percentile(log[good],[10,50,90])
    scale=max(2,max(small.size)*.09)
    w=ndi.gaussian_filter(good.astype('f4'),scale)
    field=ndi.gaussian_filter(np.clip(log,lo,hi).astype('f4')*good,scale)/np.maximum(w,.0001)
    delta=np.clip((mid-field)*.58,-.27,.27)*np.clip(w*4,0,1)
    gain=np.asarray(Image.fromarray(np.exp(delta).astype('f4')).resize(obj.size,Image.Resampling.BILINEAR))
    pixels=np.array(obj)
    for j in range(3):
        pixels[:,:,j]=np.clip(pixels[:,:,j]*gain+.5,0,255).astype('uint8')
    return Image.fromarray(pixels)

def prepare_input(obj,upscale=False,delight=False):
    original=obj
    if delight:obj=even_light(obj)
    if upscale and max(obj.size)<1024 and min(obj.size)>3:
        rgb=source_rgb(obj,min(1024,max(obj.size)*2))
        large=Image.fromarray(rgb)
        large.putalpha(obj.getchannel('A').resize(large.size,Image.Resampling.LANCZOS))
        obj=large
    obj.info.update(original.info)
    return obj
