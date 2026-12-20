"""Single-photo synthesis. A virtual camera is always a prediction.
A third TripoSR pass checks the right-hand prediction before rear fusion.
"""
import base64
from io import BytesIO
from PIL import Image
import numpy as np
from scipy import ndimage as ndi
from finish import score,has_mask,foreground
from reconstruct import bounds,orient,sections

# horizontal, sign, vertical, sign, outward normal, sign
CAMERAS={'front':(0,1,1,1,2,1),'right':(2,-1,1,1,0,1),
         'back':(0,-1,1,1,2,-1),'left':(2,1,1,1,0,-1),
         'top':(0,1,2,-1,1,1),'bottom':(0,1,2,1,1,-1)}

def png(im):
    b=BytesIO()
    im.save(b,format='PNG')
    return 'data:image/png;base64,'+base64.b64encode(b.getvalue()).decode('ascii')

def object_photo(path,cutout,openings,limit=2048):
    from vision import matte
    obj=foreground(path,cutout=False,limit=limit)
    if has_mask(obj):return obj,'alpha'
    if not cutout:return obj,'none'
    simple=foreground(path,True,limit,openings=openings)
    if has_mask(simple) and (openings or (simple.width*simple.height<.93*obj.width*obj.height
            and np.std(np.asarray(obj)[0,:,:3],axis=0).max()<6)):
        return simple,'plain'
    try:masked,source=matte(obj)
    except ValueError as error:
        if str(error)=='Uncertain foreground' and has_mask(simple):return simple,'plain'
        raise
    alpha=np.asarray(masked.getchannel('A'))
    y,x=np.where(alpha>32)
    if len(x)<16:raise ValueError('Uncertain foreground')
    result=masked.crop((x.min(),y.min(),x.max()+1,y.max()+1))
    result.info['isolated']=True
    return result,source

def camera_rays(field,name):
    """Return the first sub-voxel surface crossing on each orthographic ray."""
    h,s,v,t,d,u=CAMERAS[name]
    a=field.transpose(v,h,d)[::-t,::s,::-u]
    mask=a.max(axis=2)>0
    y,x=np.nonzero(mask)
    z=(a>0).argmax(2)[y,x]
    near=a[y,x,np.maximum(0,z-1)]
    far=a[y,x,z]
    z=z-np.clip(far/np.maximum(far-near,1.e-7),0,1)
    indices=np.empty((len(x),3),np.float32)
    for axis,sign,q in ((h,s,x),(v,-t,y),(d,-u,z)):
        indices[:,axis]=q if sign>0 else field.shape[axis]-1-q
    return mask,indices

def synthesize(net,feat,field,name):
    """Query continuous triplane colours on 3D points before mesh extraction."""
    import torch
    mask,q=camera_rays(field,name)
    if len(q)<20:raise ValueError('No surface')
    a=2*q[:,[2,0,1]]/(len(field)-1)-1
    colors=[]
    for points in torch.from_numpy(a).split(65536):
        colors.append(net.sample(feat,points.to(feat.device))[:,1:].sigmoid().cpu().numpy())
    canvas=np.zeros(mask.shape+(4,),np.uint8)
    canvas[mask,:3]=np.rint(np.concatenate(colors)*255).astype('uint8')
    canvas[mask,3]=255
    im=Image.fromarray(canvas)
    return im.crop(im.getbbox())

def resize_field(field,box,new_shape):
    scale=(box[:,1]-box[:,0])/(np.array(new_shape)-1)
    return ndi.affine_transform(field,np.diag(scale),offset=box[:,0],output_shape=new_shape,
                                order=1,prefilter=False,cval=-12.)

def side_check(side,box,primary,pbox,obj):
    """Reproject the independent side pass onto the observed camera.
    Reject geometrically inconsistent predictions instead of forcing alignment.
    """
    shp=(64,64,64)
    f=resize_field(primary,pbox,shp)>0
    q=resize_field(side,box,shp)>0
    mask=np.asarray(obj.getchannel('A').resize((64,64),Image.Resampling.LANCZOS)).T[:,::-1]>127
    a,b=box[:,1]-box[:,0],pbox[:,1]-pbox[:,0]
    ratio=float((a[0]/a[1])/(b[0]/b[1]))
    observed=float(score(q.any(2),mask)) if has_mask(obj) else float(score(q.any(2),f.any(2)))
    overlap=float(score(f,q))
    reliable=observed>=.60 and overlap>=.40 and .55<ratio<1.85
    return observed,overlap,reliable

def single_profile(obj,boxes,depth,kind):
    """Require symmetry, changing widths and support from the neural depth."""
    if kind=='free':return False
    if not has_mask(obj):
        if kind=='round':raise ValueError('Round profile')
        return False
    m=np.asarray(obj.getchannel('A').resize((128,128)))>127
    sym=score(m,m[:,::-1])
    split=(np.diff(np.pad(m.astype('i1'),((0,0),(1,1))),axis=1)==1).sum(1)
    if kind=='round':
        if sym<.84 or (split!=1).mean()>.035:raise ValueError('Round profile')
        return True
    spans=[x[:,1]-x[:,0] for x in boxes.values()]
    ratio=np.median([s[2]/s[0] for s in spans])
    widths=m.mean(1)
    z=np.asarray(Image.fromarray(depth).resize((128,128)))
    # Compare the middle third of occupied rows to both outer fifths.
    mid=[]
    for row,mask in zip(z,m):
        a=row[mask]
        if len(a)<24:continue
        k=len(a)//5
        mid.append(float(a[2*k:3*k].mean()-.5*(a[:k].mean()+a[-k:].mean())))
    return bool(sym>.965 and (split!=1).mean()<.035 and .58<ratio<1.48
                and widths.std()>.11 and len(mid)>48 and np.median(mid)>.045)

def prepare(net,volumes,boxes,features,obj,progress,profile,source,grid):
    from vision import frame,depth
    progress('Расчёт относительной глубины · Depth Anything V2')
    z,mask=depth(obj)
    rgba=np.zeros(mask.shape+(4,),np.uint8)
    rgba[:,:,:3]=np.round(255*z[...,None]).astype(np.uint8)
    rgba[:,:,3]=mask*255
    preview=Image.fromarray(rgba)
    preview.thumbnail((384,384))
    matte=obj.getchannel('A').copy()
    matte.thumbnail((384,384))
    from enclosure import detect
    body=detect(obj,profile)
    round_body=body is None and profile!='case' and single_profile(obj,boxes,z,profile)
    progress('Расчёт шести видов · нейронное поле TripoSR')
    original=volumes['front']
    # Bound display and colour-query work on the highest HD settings.
    size=min(224,grid*2)
    step=(grid-1)/(size-1)
    field=ndi.affine_transform(original,np.diag([step]*3),output_shape=(size,)*3,
                               order=1,prefilter=False,cval=-12.)
    views={}
    for k in CAMERAS:
        im=synthesize(net,features['front'],field,k)
        if k=='right':right=im
        views[k]=png(frame(im)[0].resize((256,256),Image.Resampling.LANCZOS))
    del field
    label='Расчёт · 3/3 · проверка бокового вида'
    progress(label)
    feat=net.planes(frame(right)[0].resize((512,512),Image.Resampling.LANCZOS),
                    lambda m:progress(label+' · '+m.rsplit(' · ',1)[-1]))
    n=min(128,grid)
    side,box,count=None,None,0
    try:
        side,count=net.field(feat,n,lambda m:progress(label+' · '+m.rsplit(' · ',1)[-1]),True)
        side=orient(side,'right')
        box=bounds(side)
        match,overlap,ok=side_check(side,box,original,boxes['front'],obj)
    except ValueError as error:
        if str(error)!='No surface':raise
        progress('Нет поверхности в боковом прогнозе · сохраняю основную форму')
        match,overlap,ok=0.,0.,False
    info=dict(enclosure=body,frames=views,depth=png(preview),mask=png(matte),matte=source,
              sideIoU=round(match,4),volumeIoU=round(overlap,4),sideAccepted=bool(ok),sideEmpty=box is None,
              roundBody=round_body,sideGrid=n,depthApplied=False)
    guide=dict(side=side if ok else None,box=box,depth=z,info=info)
    return guide,count

def adjust(total,dims,planes,guide):
    """Blend new evidence mainly behind the object and warp the visible surface
    smoothly with robustly aligned inverse depth. Never infer metric distances."""
    info=guide['info']
    if guide['side'] is not None:
        side=resize_field(guide['side'],guide['box'],tuple(dims))
        block=total[3:-3,3:-3,3:-3]
        w=np.linspace((.28,.15,.42)[guide.get('variant',0)],0,dims[2],dtype='f4')[None,None,:]
        block[:]+=w*(np.clip(side,-3.5,3.5)-block)
    if info.get('enclosure') is not None and 0 in planes:
        from enclosure import reshape
        reshape(total,planes[0],dims,info['enclosure'])
    if info['roundBody'] and 0 in planes:
        mid,r=sections(planes[0])
        r=ndi.gaussian_filter1d(r,.68)
        x=np.arange(total.shape[0],dtype='f4')[:,None]-np.median(mid[r>1])
        z=np.arange(total.shape[2],dtype='f4')[None,:]-(total.shape[2]-1)/2
        radial=np.hypot(x,z)
        for j in range(len(r)):
            band=total[:,j]
            band[:]=np.clip(r[j]-radial,-5,5)+.14*band
    if 0 not in planes:return
    depth=guide['depth']
    a=np.asarray(Image.fromarray(depth).resize(tuple(dims[:2]),Image.Resampling.BILINEAR))
    z=np.pad(a.T[:,::-1],3,mode='edge')
    good=(total.max(2)>.1)&(planes[0]>3)
    if good.sum()<50:return
    surface=(total.shape[2]-1-(total[:,:,::-1]>0).argmax(2)).astype('f4')
    x,y=z[good],surface[good]
    if x.std()<.035 or y.std()<.5:return
    corr=float(np.corrcoef(x,y)[0,1])
    info['depthAgreement']=round(corr,4)
    if corr<.20:return
    # Fit a bounded displacement using a robust interquantile slope.
    slope=min(np.ptp(np.percentile(y,[10,90]))/max(.08,np.ptp(np.percentile(x,[10,90]))),.7*dims[2])
    delta=z*slope+np.median(y-x*slope)-surface
    cap=max(1.,.034*dims[2])
    w=np.clip((planes[0]-2)/5,0,1)*good
    delta=ndi.gaussian_filter(w*np.clip(delta,-cap,cap),1.)
    delta*=.19 if info['roundBody'] or info.get('enclosure') is not None else (.56,.78,.34)[guide.get('variant',0)]
    info['depthApplied']=True
    info['peakShift']=round(float(np.abs(delta).max()),4)
    # Shift the near crossing only. The far surface remains anchored.
    for i in range(0,len(total),12):
        band=total[i:i+12]
        h=surface[i:i+12,:,None]
        ii,jj,kk=np.indices(band.shape,dtype='f4')
        falloff=np.clip(1-np.abs(kk-h)/max(6.,dims[2]*.18),0,1)
        kk-=falloff*delta[i:i+12,:,None]
        band[:]=ndi.map_coordinates(band,[ii,jj,kk],order=1,mode='nearest')

def extend_stripes(obj,v,c):
    """Wrap repeatable row colour only for a supported rotational profile.
    Avoid duplicating localized letters or specular dots on the back."""
    a=np.asarray(obj)
    rows=[]
    for i,row in enumerate(a):
        part=row[row[:,3]>180,:3]
        if len(part)>4:
            rows.append([i,*np.median(part,axis=0)])
    if not rows:return
    rows=np.asarray(rows)
    iy=(v[:,1].max()-v[:,1])/max(np.ptp(v[:,1]),1.e-6)*(len(a)-1)
    for j in range(3):
        rgb=np.interp(iy,rows[:,0],rows[:,j+1])
        c[:,j]=np.rint(.88*rgb+.12*c[:,j])

