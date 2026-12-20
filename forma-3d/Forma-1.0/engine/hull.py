"""Orthographic visual hull. The views share a vertical axis and object center."""
import numpy as np
from scipy import ndimage as ndi
from skimage.measure import marching_cubes
from finish import AXES, photo_canvas, distance, has_mask
from geometry import repair

def profile(section,t):
    """Find sub-voxel left and right crossings for each row of the silhouette."""
    inside=section>0
    y=np.arange(len(t))
    left=inside.argmax(0).clip(1,len(t)-2)
    right=(len(t)-1-inside[::-1].argmax(0)).clip(1,len(t)-2)
    def crossing(i,j):
        a=section[i,y]
        b=section[j,y]
        fraction=np.clip(a/np.maximum(a-b,1e-7),0,1)
        return t[i]+(t[j]-t[i])*fraction
    lo,hi=crossing(left,left-1),crossing(right,right+1)
    radius=np.maximum((hi-lo)*.5,(t[1]-t[0])*.5)
    return (t[:,None]-(lo+hi)*.5)/radius,radius

def visual_hull(views,grid,progress=print,rounded=False):
    if not {'front','right'}<=views.keys() or views.keys()-AXES.keys():
        raise ValueError('Missing view')
    if any(not has_mask(o) for o in views.values()):
        raise ValueError('Missing mask')
    progress('Расчёт пересечения силуэтов')
    n=512
    aspect={key:o.width/o.height for key,o in views.items()}
    extent=1.14*max(1,*aspect.values())
    t=np.linspace(-extent/2,extent/2,grid,dtype=np.float32)
    x,y=np.meshgrid(t,t,indexing='ij')
    masks={}
    for key,obj in views.items():
        axis,sign,_,_=AXES[key]
        d=distance(photo_canvas(obj,n)[:,:,3]>.5)
        scale=.85*n/max(1,aspect[key])
        section=ndi.map_coordinates(d,[(n-1)/2-y*scale,(n-1)/2+sign*x*scale],order=1,mode='constant',cval=-50)/scale
        masks[axis]=np.minimum(masks.get(axis,np.inf),section)
    field=np.minimum(masks[0][:,:,None],masks[2].T[None,:,:])
    if rounded:
        # A varying ellipse at each height. Retain holes in both original masks.
        u,rx=profile(masks[0],t)
        w,rz=profile(masks[2],t)
        metric=u[:,:,None]**2+(w.T[None,:,:]**2)
        np.sqrt(metric,out=metric)
        metric-=1
        metric*=-np.minimum(rx,rz)[None,:,None]
        np.minimum(field,metric,out=field)
        del metric
    ndi.gaussian_filter(field,.87,output=field)
    field[[0,-1]]=field[:,[0,-1]]=field[:,:,[0,-1]]=-1
    if field.max()<=0:raise ValueError('No surface')
    v,f,*_=marching_cubes(field,level=0.,allow_degenerate=False)
    if not 3<=len(v)<=700000:raise ValueError('Try lower resolution')
    v=v*(extent/(grid-1))-extent/2
    a,b,c=v[f].transpose(1,0,2)
    if np.einsum('ij,ij->',a,np.cross(b,c))<0:f=f[:,[0,2,1]]
    return repair(dict(format='forma/1',source=('Округлые силуэты' if rounded else 'Силуэты')+f' · {len(views)} ракурса',grid=grid,
            colorEncoding='srgb',steps=0,seed=0,positions=v.ravel().tolist(),
            triangles=f.ravel().tolist(),colors=[161,164,169]*len(v)))
