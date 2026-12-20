"""Offline fusion of TripoSR density fields in orthographic object coordinates.

A second pass on a horizontal reflection is test-time augmentation, never a
substitute for a rear view. Real views must be of the same upright object.
"""
import os
import numpy as np
from scipy import ndimage as ndi
from skimage.measure import marching_cubes
from PIL import ImageOps, Image
from finish import AXES, has_mask
from geometry import repair

# local camera (horizontal, vertical, depth) expressed in world coordinates
CAMS = {**AXES, 'mirror':(0,-1,2,1)}

def orient(field, name):
    axis,sign,depth,facing=CAMS[name]
    a=field.transpose(1,2,0)
    if sign<0:a=a[::-1,:,:]
    if facing<0:a=a[:,:,::-1]
    return a.transpose(axis,1,depth)

def bounds(field):
    # Ignore tiny disconnected noise when measuring the box, not when meshing.
    inside=field>0
    limits=[]
    for i in range(3):
        count=inside.sum(tuple(j for j in range(3) if j!=i))
        ids=np.flatnonzero(count>=max(1,int(count.max()*.0008)))
        if len(ids)<3:raise ValueError('No surface')
        limits.append([ids[0],ids[-1]])
    return np.array(limits,np.float32)

def mask_plane(obj,side,dims):
    axis,sign,_,_=CAMS[side]
    size=(int(dims[axis]),int(dims[1]))
    src=obj.getchannel('A').resize(size,Image.Resampling.LANCZOS)
    a=np.asarray(src).T[:,::-1]
    if sign<0:a=a[::-1]
    mask=np.pad(a>=128,3)
    if mask.mean()<.015:raise ValueError('Missing mask')
    # Eliminate single-pixel alpha noise. Retain internal cutouts and thin tabs.
    mask=ndi.binary_closing(mask,structure=ndi.generate_binary_structure(2,1))
    return (ndi.distance_transform_edt(mask)-ndi.distance_transform_edt(~mask)).astype(np.float32)

def masks_for(views,dims):
    planes={}
    for side,obj in views.items():
        if not has_mask(obj):continue
        axis=CAMS[side][0]
        d=mask_plane(obj,side,dims)
        if axis in planes:
            a=planes[axis]>0
            b=d>0
            if (a&b).sum()<.72*(a|b).sum():raise ValueError('Opposite views disagree')
            # Keep the union of nearly matching opposite views.
            # A hole in only one view is not evidence for a through-hole.
            d=np.maximum(planes[axis],d)
        planes[axis]=d
    return planes

def object_dims(boxes,views,grid):
    # Fit scale by the common height. The image of a side view measures depth.
    predicted=[]
    for name,box in boxes.items():
        span=box[:,1]-box[:,0]
        predicted.append(span/span[1])
    extent=np.median(predicted,axis=0)
    for axis in [0,2]:
        ratios=[obj.width/obj.height for k,obj in views.items() if CAMS[k][0]==axis and has_mask(obj)]
        if ratios:extent[axis]=np.median(ratios)
    if not np.isfinite(extent).all() or min(extent)/max(extent)<.043:
        raise ValueError('View aspect ratio')
    return np.maximum(7,np.rint(extent/max(extent)*(grid-7)).astype(int)+1)

def sections(d):
    """Longest solid run on each scanline, in lattice coordinates."""
    centre=np.zeros(d.shape[1],np.float32)
    radius=np.zeros_like(centre)
    for y,row in enumerate(d.T):
        pairs=np.flatnonzero(np.diff(np.r_[False,row>0,False])).reshape(-1,2)
        if not len(pairs):continue
        a,b=pairs[np.argmax(pairs[:,1]-pairs[:,0])]
        centre[y]=(a+b-1)*.5
        radius[y]=(b-a)*.5
    return centre,radius

def regularize(planes,total,vessel=False):
    """Stabilize nearly rotational cores with thin side attachments.

    Only when both silhouettes agree on a stable axis and profile. An
    attachment extends the longest run on some rows, so use the other
    projection to bound the radius there. Retain local density variation.
    """
    if len(planes)!=2:return False
    cx,rx=sections(planes[0])
    cz,rz=sections(planes[2])
    r=np.minimum(rx,rz)
    ok=(r>2)&(np.abs(rx-rz)<.095*r+1)
    if ok.mean()<.64:return False
    x0,z0=np.median(cx[ok]),np.median(cz[ok])
    stable=(np.abs(cx-x0)+np.abs(cz-z0)<1.5+.06*r)&ok
    if stable.mean()<.62:return False
    # Require a persistent secondary lobe. Leave ordinary subjects with
    # unbroken outlines to the unconstrained neural blend.
    if not vessel and all((np.diff(np.int16(d>0),axis=0)==1).sum(0).mean()<=1.04 for d in planes.values()):
        return False
    r=ndi.gaussian_filter1d(r,.52)
    x=np.abs(np.arange(total.shape[0],dtype=np.float32)-x0)
    z=np.abs(np.arange(total.shape[2],dtype=np.float32)-z0)
    radial=np.hypot(x[:,None],z[None,:])
    for j,rad in enumerate(r):
        if rad<1:continue
        prior=rad-radial
        # Sweep local support outwards, limiting thickness to the distance
        # to the nearest background pixel in the measured projection.
        for a,dist,across in ((0,x,z),(2,z,x)):
            half=planes[a][:,j]
            limit=np.minimum(half+.4,rad*.22)
            ext=np.minimum(half[:,None],limit[:,None]-across[None,:])
            ext[dist<rad*.72]=-5
            np.maximum(prior,ext if a==0 else ext.T,out=prior)
        band=total[:,j,:]
        # A requested inner wall needs enough surrounding material, even
        # when the neural prior underestimates the visible outer profile.
        band[:]=np.clip(prior,-6,6)+(.12 if vessel else .34)*band
    return True


def hollow_core(planes,total,wall):
    # User-specified prior for upright, round open vessels only. Keep the
    # exterior, an integral floor and the side attachments intact.
    cx,rx=sections(planes[0])
    cz,rz=sections(planes[2])
    r=np.minimum(rx,rz)
    stable=(r>2)&(np.abs(rx-rz)<.095*r+1)
    x0,z0=np.median(cx[stable]),np.median(cz[stable])
    h=total.shape[1]-7
    thickness=max(2.7,h*wall*.01)
    floor=3+thickness*1.38
    radius=ndi.gaussian_filter1d(r,1.25)-thickness
    # Maintain the opening through the rolled edge and the padded top.
    top=len(r)-4
    neck=top-max(2,round(h*.025))
    radius[neck:]=np.min(radius[neck-1:neck+1])
    if radius[int(floor):top+1].min()<2.5:raise ValueError('Vessel profile')
    xx=np.arange(total.shape[0],dtype=np.float32)-x0
    zz=np.arange(total.shape[2],dtype=np.float32)-z0
    radial=np.hypot(xx[:,None],zz[None,:])
    for j,inner in enumerate(radius):
        if j<floor-2:continue
        # Require solid material around the intended opening. Abort on
        # major voids, e.g. a neck without a continuous ring of material.
        if j<=neck:
            ring=np.abs(radial-(inner+thickness*.37))<.66
            if (total[:,j,:][ring]>0).mean()<.97:raise ValueError('Vessel profile')
        cut=np.maximum(radial-inner,floor-j)
        np.minimum(total[:,j,:],cut,out=total[:,j,:])
    ndi.gaussian_filter(total,.54,output=total)


def remesh(volumes,boxes,views,grid,wall=0,guide=None):
    dims=object_dims(boxes,views,grid)
    variant=guide.get('variant',0) if guide else 0
    if guide and guide['info']['roundBody']:dims[2]=dims[0]
    if guide and guide['info'].get('enclosure') is not None:
        # Depth has no unique solution from a front view. Use a conservative
        # case prior and keep it adjustable in the editor. Never change real views.
        span=min(dims[0],dims[1]*guide['info']['enclosure'])
        dims[2]=max(7,round(float(np.clip(.16*dims[2]+.84*.45*span,.29*span,.50*span))))
        guide['info']['estimatedDepthRatio']=round(float(dims[2]/dims[0]),3)
    if guide and not guide['info']['roundBody'] and guide['info'].get('enclosure') is None:
        other=guide.get('other',{})
        if 'left' in other and 'right' in other:
            ratio=np.mean([other[k].width/other[k].height for k in ('left','right')])
            side=round(ratio*dims[1])
            if .5*dims[2]<side<1.8*dims[2]:
                dims[2]=max(7,min(grid-6,round(dims[2]+(.28,.14,.46)[variant]*(side-dims[2]))))
        elif variant:
            dims[2]=max(7,min(grid-6,round(dims[2]*(.92 if variant==1 else 1.09))))
    shape=tuple(dims+6)
    planes=masks_for(views,dims)
    # Lattice padding keeps every isosurface closed even along the outer mask.
    coordinates=[(np.arange(k+6,dtype=np.float32)-3)/(k-1) for k in dims]
    total=np.zeros(shape,np.float32)
    wsum=np.zeros(shape,np.float32)
    mirror='mirror' in volumes
    for side,field in volumes.items():
        box=boxes[side]
        scale=(box[:,1]-box[:,0])/(dims-1)
        v=ndi.affine_transform(field,np.diag(scale),offset=box[:,0]-3*scale,
                               output_shape=shape,order=1,cval=-12.,prefilter=False)
        axis,sign,depth,facing=CAMS[side]
        near=coordinates[depth] if facing>0 else 1-coordinates[depth]
        near=np.clip(near,0,1)
        if mirror:
            # Preserve the front prediction, prefer consensus at the rear.
            weight=(.46,.23,.54)[variant]*(1-near**2)
            if side=='front':weight=1-weight
        else:
            weight=.14+near**2*1.35
        weight=weight.reshape((-1,1,1) if depth==0 else (1,1,-1))
        total+=np.clip(v,-3.5,3.5)*weight
        wsum+=weight
    total/=np.maximum(wsum,1.e-6)
    del wsum
    if guide:
        from novel import adjust
        adjust(total,dims,planes,guide)
        if guide.get('other'):
            from selection import add_prior
            add_prior(total,dims,guide['other'],variant)
    # Fill only silhouette rays the fused field failed to occupy. The nearest
    # observed ray supplies the depth, with a radius limited by the silhouette.
    # This can recover thin handles/tabs which no single prediction closed.
    rotational=regularize(planes,total,bool(wall))
    if wall and not rotational:raise ValueError('Vessel profile')
    recovered=0
    for axis,d in planes.items():
        block=total if axis==0 else total.transpose(2,1,0)
        covered=block.max(axis=2)>.1
        desired=d>0
        if (covered&desired).sum()<.45*desired.sum():
            raise ValueError('Mask alignment')
        missing=desired&~covered
        if not missing.any():continue
        support=covered&desired
        nearest=ndi.distance_transform_edt(~support,return_distances=False,return_indices=True)
        start=np.argmax(block>0,axis=2)
        end=block.shape[2]-1-np.argmax(block[:,:,::-1]>0,axis=2)
        lo=start[nearest[0],nearest[1]]
        hi=end[nearest[0],nearest[1]]
        mid=ndi.gaussian_filter((lo+hi).astype(np.float32)*.5,max(1,grid*.024))
        a,b=np.nonzero(missing)
        recovered+=len(a)
        radius=np.clip(d[a,b]*.85+1.1,1.4,grid*.046)
        # Join the existing surface for a few samples at the transition.
        idx=np.arange(block.shape[2],dtype=np.float32)[None,:]
        for k in range(0,len(a),6000):
            sl=slice(k,k+6000)
            u,t=a[sl],b[sl]
            patch=radius[sl,None]-np.abs(idx-mid[u,t,None])
            block[u,t]=np.maximum(block[u,t],patch)
    for axis,d in planes.items():
        # A second silhouette removes extrusions inconsistent with that view.
        cap=d[:,:,None] if axis==0 else d.T[None,:,:]
        np.minimum(total,cap,out=total)
    ndi.gaussian_filter(total,(.62,.44,.84)[variant],output=total)
    if wall:hollow_core(planes,total,wall)
    total[[0,-1],:,:]=-5
    total[:,[0,-1],:]=-5
    total[:,:,[0,-1]]=-5
    if total.max()<=0:raise ValueError('No surface')
    v,f,*_=marching_cubes(total,level=0.,allow_degenerate=False)
    limit=guide.get('faceBudget',268000) if guide else 268000
    min_grid=48 if guide else 80
    if len(f)>limit and grid>min_grid:
        reduced=max(min_grid,int(grid*(limit*.896/len(f))**.5))
        del total,v,f
        return remesh(volumes,boxes,views,reduced,wall,guide)
    if guide and len(f)>limit:raise ValueError('Try lower resolution')
    if not 3<=len(v)<=max(200000,int(limit*.65)):raise ValueError('Try lower resolution')
    a,b,c=v[f].transpose(1,0,2)
    if np.einsum('ij,ij->',a,np.cross(b,c))<0:f=f[:,[0,2,1]]
    uvw=(v-3)/(dims-1)
    # Return a uniform world-space lattice, even with non-square views.
    points=(v-(np.array(shape)-1)*.5)/(dims[1]-1)
    return points.astype(np.float32),f,uvw.astype(np.float32),recovered,grid,rotational

def line_vessel(v,norm,c,front):
    """Estimate a uniform lining from opaque rim pixels, without projecting
    the outside decoration through the body onto an unobserved inner wall."""
    top=v[:,1]>v[:,1].max()-.035
    if not top.any():return
    xz=v[:,[0,2]]
    rim=xz[top]
    centre=.5*(rim.max(0)+rim.min(0))
    radius=.5*np.max(np.ptp(rim,axis=0))
    direction=xz-centre
    inside=(direction*norm[:,[0,2]]).sum(1)<-.2*np.linalg.norm(direction,axis=1)
    floor=(v[:,1]<-.25)&(norm[:,1]>.75)
    interior=(inside|floor)&(np.linalg.norm(direction,axis=1)<radius)
    strip=np.asarray(front)[:max(1,round(front.height*.036))]
    samples=strip[strip[:,:,3]>200,:3]
    if len(samples):c[interior]=np.median(samples,axis=0)

def generate(paths,views,grid,cutout,adaptive,progress=print,openings=False,wall=0,profile=None,matte=None,face_budget=268000,compare=False,other=None):
    import torch
    from photo import Reconstructor,prepare,unpack
    torch.set_num_threads(min(int(os.environ.get('FORMA_THREADS','4')),os.cpu_count() or 1))
    device=torch.device('cuda' if torch.cuda.is_available() else 'cpu')
    if len(paths)>1 and any(not has_mask(obj) for obj in views.values()):
        raise ValueError('Missing mask')
    def run():
        net=Reconstructor(unpack('triposr-q8.pt'),device)
        names={'front':'спереди','right':'справа','left':'слева','back':'сзади','mirror':'зеркальная проверка'}
        frames=[k for k in AXES if k in paths] if len(paths)>1 else ['front','mirror']
        volumes,boxes,features={},{},{}
        samples=0
        for i,k in enumerate(frames):
            label='Расчёт · '+str(i+1)+'/'+str(3 if profile else len(frames))+' · '+names[k]
            progress(label)
            if profile:
                from vision import frame
                img=frame(views['front'])[0].resize((512,512),Image.Resampling.LANCZOS)
            else:
                img=prepare(paths['front'] if k=='mirror' else paths[k],cutout,openings=openings)
            if k=='mirror':img=ImageOps.mirror(img)
            feat=net.planes(img,lambda m:progress(label+' · '+m.rsplit(' · ',1)[-1]))
            field,count=net.field(feat,grid,lambda m:progress(label+' · '+m.rsplit(' · ',1)[-1]),adaptive)
            volumes[k]=orient(field,k)
            boxes[k]=bounds(volumes[k])
            features[k]=feat
            samples+=count
        guide=None
        if profile:
            from novel import prepare as novel_views
            guide,extra=novel_views(net,volumes,boxes,features,views['front'],progress,profile,matte,grid)
            guide['faceBudget']=face_budget
            guide['info']['faceBudget']=face_budget
            samples+=extra
            if compare:
                from selection import rank
                rank(volumes,boxes,views,grid,guide,other or {},progress)
        progress('Расчёт общего объёма и сквозных отверстий')
        v,f,uvw,filled,lattice,rotational=remesh(volumes,boxes,views,grid,wall,guide)
        del volumes,field
        progress('Подготовка цвета скрытых участков')
        sum_rgb=np.zeros_like(v)
        sum_w=np.zeros((len(v),1),np.float32)
        from finish import normals
        norm=normals(v,f)
        for side,feat in features.items():
            b=boxes[side]
            xyz=2*(b[:,0]+uvw*(b[:,1]-b[:,0]))/(grid-1)-1
            axis,sign,depth,facing=CAMS[side]
            local=xyz[:,[depth,axis,1]]*np.array([facing,sign,1],np.float32)
            if 'mirror' in features:
                w=.48*(1-uvw[:,2:3].clip(0,1)**2)
                if side=='front':w=1-w
            else:
                w=.08+np.maximum(norm[:,depth:depth+1]*facing,0)**2
            sum_w+=w
            for j in range(0,len(v),65536):
                sl=slice(j,j+65536)
                rgb=net.sample(feat,torch.from_numpy(local[sl]).to(device))[:,1:].sigmoid().cpu().numpy()
                sum_rgb[sl]+=rgb*w[sl]
        c=np.rint((sum_rgb/sum_w).clip(0,1)*255).astype(np.uint8)
        if guide and guide['info']['roundBody']:
            from novel import extend_stripes
            extend_stripes(views['front'],v,c)
        if wall:line_vessel(v,norm,c,views['front'])
        return repair(dict(format='forma/1',source='TripoSR · 6 видов' if profile else 'TripoSR · объём',grid=grid,steps=0,seed=0,
                recovered=True,passes=3 if profile else len(frames),**({'novel':guide['info']} if guide else {}),viewsUsed=len(paths),filledRays=filled,lattice=lattice,axial=rotational,wall=wall,
                samples=samples,colorEncoding='srgb',positions=v.astype(float).ravel().tolist(),
                triangles=f.ravel().tolist(),colors=c.ravel().tolist()))
    with torch.inference_mode():return run()
