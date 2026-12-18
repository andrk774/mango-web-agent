"""Coarse-to-fine sampling of TripoSR's continuous density on the requested lattice."""
import numpy as np
from scipy import ndimage

def density(n, evaluate, progress, adaptive=True, batch=65536):
    values=np.empty(n**3,np.float32)
    sampled=0
    def fill(which,label):
        nonlocal sampled
        last=-1
        for i in range(0,len(which),batch):
            ids=np.asarray(which[i:i+batch],dtype=np.int64)
            values[ids]=evaluate(ids)
            sampled+=len(ids)
            percent=min(i+batch,len(which))*10//len(which)
            if percent!=last:progress(label+' · '+str(percent*10)+' %');last=percent
    field=values.reshape(n,n,n)
    if not adaptive or n<128:
        fill(range(len(values)),'Расчёт поверхности')
        return field,sampled
    # Keep the exact lattice locations, including the far boundary for even n.
    axis=np.arange(0,n,2,dtype=np.int64)
    if axis[-1]!=n-1:axis=np.append(axis,n-1)
    base=((axis[:,None,None]*n+axis[None,:,None])*n+axis[None,None,:]).ravel()
    fill(base,'Поиск формы')
    coarse=values[base].reshape((len(axis),)*3)
    if not np.isfinite(coarse).all():raise ValueError('No surface')
    # Expand a band by at least two coarse cells on both sides of all sign
    # transitions. Also revisit near misses to better retain thin structures.
    active=((ndimage.minimum_filter(coarse,size=5)<=0)&(ndimage.maximum_filter(coarse,size=5)>=0))
    active|=ndimage.maximum_filter(np.abs(coarse)<1.5,size=3)
    if not active.any() or coarse.max()<=0:active.fill(True)
    idx=np.arange(n)//2
    if n%2==0:idx[-1]+=1
    ix=np.ix_(idx,idx,idx)
    field[:]=coarse[ix]
    mask=active[ix]
    mask.ravel()[base]=False
    fill(np.flatnonzero(mask),'Уточнение поверхности')
    # If a fine sample revealed a new crossing at the edge of the band,
    # extend it until every crossing has a fully sampled filter neighbourhood.
    known=mask
    known.ravel()[base]=True
    for attempt in range(4):
        if known.all():break
        sign=field>0
        band=ndimage.maximum_filter(sign,size=7)!=ndimage.minimum_filter(sign,size=7)
        extra=band&~known
        if not extra.any():break
        if attempt==3:extra=~known
        fill(np.flatnonzero(extra),'Уточнение контура')
        known|=extra
    return field,sampled

