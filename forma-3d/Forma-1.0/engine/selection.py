"""Local hypothesis ranking. A score measures agreement, not true hidden geometry."""
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from finish import centered,remap,depth_map,photo_canvas,score,AXES,has_mask

LABELS=('Баланс','Тонкие детали','Устойчивый объём')
def read_guides(image):
    result={}
    for k in ('right','left','back'):
        p=Path(image).with_name('guide-'+k+'.png')
        if p.is_file():
            with Image.open(p) as im:
                if max(im.size)<=512:result[k]=im.convert('RGBA')
    return result

def projection(v,f,key,n):
    axis,sign,d,facing=AXES[key]
    xy=np.column_stack((v[:,axis]*sign,v[:,1]))
    return depth_map(remap(xy,*centered(xy,n),n),v[:,d]*facing,f,n,n)

def evaluate(v,f,photo,other=None,depth=None,n=128):
    if not len(f) or not np.isfinite(v).all():raise ValueError('No surface')
    z=projection(v,f,'front',n)
    mask=z>-1e5
    if mask.sum()<16:raise ValueError('No visible surface')
    target=photo_canvas(photo,n)[:,:,3]>.5
    fit=float(score(mask,target)) if has_mask(photo) else None
    # Score inverse depth only within eroded, mutually visible foreground.
    agreement=None
    if depth is not None:
        wh=np.maximum(1,np.rint(np.array(photo.size)*(.85*n/max(photo.size))).astype(int))
        small=Image.fromarray(depth.astype('f4')).resize(tuple(wh),Image.Resampling.BILINEAR)
        canvas=Image.new('F',(n,n))
        canvas.paste(small,((n-wh[0])//2,(n-wh[1])//2))
        overlap=ndi.binary_erosion(target&mask,iterations=2)
        a,b=np.asarray(canvas)[overlap],z[overlap]
        if len(a)>64 and a.std()>.025 and b.std()>1e-5:
            agreement=float(np.clip(np.corrcoef(a,b)[0,1],-1,1))
    sides={}
    for k,im in (other or {}).items():
        visible=projection(v,f,k,n)>-1e5
        sides[k]=round(float(score(visible,photo_canvas(im,n)[:,:,3]>.5)),4)
    # Defensive topology check. Shared edges must belong to two triangles.
    ids=f.astype('i8',copy=False)
    a=ids.ravel(); b=ids[:,[1,2,0]].ravel()
    _,counts=np.unique(np.minimum(a,b)*len(v)+np.maximum(a,b),return_counts=True)
    bad=int(np.count_nonzero(counts!=2))
    health=max(0.,1.-10*bad/max(1,len(counts)))
    # Penalise disconnected surface area, not legitimate small details.
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    _,groups=connected_components(coo_matrix((np.ones(len(a),'u1'),(a,b)),shape=(len(v),)*2),directed=False)
    dominant=np.bincount(groups[ids[:,0]]).max()/len(f)
    terms=[(.07,health),(.05,dominant)]
    if fit is not None:terms.append((.60,fit))
    if agreement is not None:terms.append((.18,(1+agreement)*.5))
    if sides:terms.append((.10,float(np.mean(list(sides.values())))))
    quality=sum(w*x for w,x in terms)/sum(w for w,x in terms)
    return dict(score=round(100*float(quality),3),front=None if fit is None else round(fit,4),
                depth=None if agreement is None else round(agreement,4),predicted=sides,
                badEdges=bad,mainPart=round(float(dominant),4))

def add_prior(total,dims,other,profile):
    """Apply a weak paired side prior only on the unobserved half, never punch through."""
    from reconstruct import mask_plane
    if 'left' not in other or 'right' not in other:return
    left,right=(mask_plane(other[k],k,dims) for k in ('left','right'))
    # Cut only where both views agree there is empty space.
    edge=np.maximum(left,right)
    weight=(.42,.22,.70)[profile]
    influence=np.clip((-edge-1)/3,0,1)*weight
    influence*=np.linspace(1,0,edge.shape[0])[:,None]**2
    total-=influence.T[None,:,:]

def rank(volumes,boxes,views,grid,guide,other,progress):
    from reconstruct import remesh
    candidates=[]
    for i,label in enumerate(LABELS):
        progress('Расчёт вариантов формы · '+str(i+1)+'/3 · '+label)
        g=dict(guide,variant=i,info=guide['info'].copy(),other=other)
        try:
            v,f,*_=remesh(volumes,boxes,views,min(grid,112),guide=g)
            stats=evaluate(v,f,views['front'],other,guide['depth'])
            candidates.append(dict(id=i,name=label,**stats))
        except ValueError:continue
    if not candidates:return
    best=max(candidates,key=lambda x:x['score'])
    guide.update(variant=best['id'],other=other)
    guide['info']['ranking']=dict(chosen=best['name'],candidates=candidates,grid=min(grid,112),
                                  predicted=list(other))
