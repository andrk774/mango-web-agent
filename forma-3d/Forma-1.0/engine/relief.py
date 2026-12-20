"""Optional physical microrelief. Painted marks can also be interpreted as height."""
import numpy as np
from scipy import ndimage as ndi
from finish import normals, sample
from refinement import surface_normals


def split(v,f,c,strength,cap=320000):
    """Bisect selected edges exactly once. Propagate splits on both incident faces."""
    if len(f)>=cap or len(v)>=550000:return v,f,c
    ends=np.roll(f,-1,axis=1)
    start=f.ravel().astype(np.int64)
    end=ends.ravel().astype(np.int64)
    key=np.minimum(start,end)*len(v)+np.maximum(start,end)
    unique,ids,count=np.unique(key,return_inverse=True,return_counts=True)
    edges=np.column_stack((unique//len(v),unique%len(v)))
    score=np.maximum(strength[edges[:,0]],strength[edges[:,1]])
    span=np.linalg.norm(v[edges[:,0]]-v[edges[:,1]],axis=1)
    candidates=np.flatnonzero((count==2)&(score>.025)&(span>1.e-6))
    budget=min((cap-len(f))//2,550000-len(v),len(f)//2)
    if len(candidates)>budget:
        rank=span[candidates]*score[candidates]
        candidates=candidates[np.argsort(-rank,kind='stable')[:budget]]
    if not len(candidates):return v,f,c
    mid=np.full(len(edges),-1,np.int32)
    mid[candidates]=len(v)+np.arange(len(candidates),dtype=np.int32)
    mid=mid[ids.ravel()].reshape(-1,3)
    cuts=(mid>=0).sum(1)
    out=[f[cuts==0]]
    def add(i,j,k):out.append(np.column_stack((i,j,k)))
    # Cyclic permutations retain orientation. AB, BC, CA have midpoints P,Q,R.
    for num in (1,2,3):
        for k in range(3 if num!=3 else 1):
            use=(cuts==num)&(mid[:,k]>=0)&((mid[:,(k+1)%3]>=0)==(num>1))
            if not use.any():continue
            a,b,d=np.roll(f[use],-k,axis=1).T
            p,q,r=np.roll(mid[use],-k,axis=1).T
            if num==1:
                add(a,p,d);add(p,b,d)
            elif num==2:
                add(a,p,d);add(p,q,d);add(p,b,q)
            else:
                add(a,p,r);add(p,b,q);add(r,q,d);add(p,q,r)
    midpoints=edges[candidates]
    def extend(x):return np.concatenate((x,x[midpoints].mean(axis=1)))
    return extend(v),np.concatenate(out).astype(np.int32),extend(c)


def bandpass(view):
    rgb=view.rgb
    gray=(rgb[...,0]*np.float32(.2126/255)+rgb[...,1]*np.float32(.7152/255)
         +rgb[...,2]*np.float32(.0722/255))
    sigma=np.clip(max(gray.shape)*.0045,1.3,9.)
    band=ndi.gaussian_filter(gray,.68)-ndi.gaussian_filter(gray,sigma)
    # Ignore weak noise and cap very steep edges and lighting changes.
    return np.sign(band)*np.clip((np.abs(band)-.009)*4.,0,1)


def offsets(vertices,norm,views,bands):
    values=np.zeros(len(vertices),np.float32)
    weights=np.zeros(len(vertices),np.float32)
    for view,band in zip(views,bands):
        p=view.project(vertices)
        src=(p-(view.size-1)*.5)*view.step+view.mid
        _,visible=view.read(vertices,norm)
        # Fade near silhouettes, grazing projections and occluded areas.
        w=visible*np.clip((view.facing*norm[:,view.depth]-.22)/.58,0,1)
        w*=np.clip((sample(view.edge,p)-3.)/6.,0,1)
        values+=sample(band,src)*w
        weights+=w
    return values/np.maximum(weights,1.)


def emboss(v,f,c,views,amount,cap=320000):
    """Use a bounded high-pass displacement with an explicit geometric safety check."""
    if not amount or not views:return v,f,c,0.
    bands=[bandpass(view) for view in views]
    norm=normals(v,f)
    signals=offsets(v,norm,views,bands)
    v,f,c=split(v,f,c,np.abs(signals),cap)
    norm=normals(v,f)
    signal=offsets(v,norm,views,bands)
    edge=np.linalg.norm(v[f]-v[np.roll(f,-1,axis=1)],axis=2)
    radius=np.full(len(v),np.inf,np.float32)
    np.minimum.at(radius,f.ravel(),np.minimum(edge,np.roll(edge,1,axis=1)).ravel())
    height=np.max(np.ptp(v,axis=0))
    movement=signal*np.minimum(.0035*height,.29*radius)*(amount/100.)
    reference=surface_normals(v,f)
    area=(reference**2).sum(1)
    face=reference/np.maximum(np.sqrt(area[:,None]),1.e-12)
    for ids in f.T:
        movement[ids[(face*norm[ids]).sum(1)<.76]]=0
    for _ in range(8):
        candidate=v+movement[:,None]*norm
        changed=surface_normals(candidate,f)
        dot=(reference*changed).sum(1)
        bad=(dot<.35*area)|(dot**2<.48*area*(changed**2).sum(1))
        if not bad.any() and np.isfinite(candidate).all():
            return candidate,f,c,float(np.max(np.abs(movement))/max(height,1.e-8))
        movement[f[bad].ravel()]=0
    return v,f,c,0.
