"""Bounded shape prior for enclosures with a broad body and a thin bail handle."""
import numpy as np
from scipy import ndimage as ndi
from finish import has_mask
def detect(obj, mode):
    if mode not in ('auto','case') or not has_mask(obj):
        return None
    m=np.array(obj.getchannel('A').resize((160,160)))>127
    rows=m.mean(1)
    wide=np.flatnonzero(rows>.84)
    if len(wide)<4:return None
    start=wide[0]
    body=rows[start:]
    gap=ndi.binary_fill_holes(m)&~m
    if mode=='auto':
        if not (.68<obj.width/obj.height<2.1 and 11<=start<=60 and
                (body>.94).mean()>.85 and (rows[:start]<.66).mean()>.88 and
                np.mean(m[:,::-1]!=m)<.042 and gap[:start+3].sum()>65 and
                gap[start+4:].sum()<48):return None
    return float(1-start/160)

def reshape(field,plane,dims,body):
    """Rounded signed-distance extrusion, tapered handle and a small neural residual."""
    width,height,depth=dims
    x,y,z=field.shape
    mid=(z-1)*.5
    radius=max(1.25,min(width,height,depth)*.115)
    edge=np.abs(np.arange(z,dtype='f4')-mid)
    for j in range(y):
        w=np.clip((j-3-body*(height-1)+1)/max(2.,height*.03),0,1)
        d=mid-3-w*(mid-3)*.72
        side=plane[:,j,None]
        top=body*(height-1)+3-j
        # The upper bar and its opening use the same limited section as the sides.
        main=np.minimum(side,top)
        a=main-radius
        b=d-edge-radius
        rounded=radius+np.minimum(np.minimum(a,b),0)
        corner=(a<0)&(b<0)
        rounded[corner]=(radius-np.hypot(np.minimum(a,0),np.minimum(b,0)))[corner]
        rail=np.minimum(side,(mid-3)*.28-edge)
        surface=np.maximum(rounded,rail)
        field[:,j,:]=np.clip(surface,-5.,5.)+.12*field[:,j,:]
