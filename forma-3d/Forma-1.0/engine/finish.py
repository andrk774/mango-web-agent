"""Local geometric cleanup, silhouette alignment and UV baking. No third-party service."""
import base64
from io import BytesIO
from pathlib import Path
import numpy as np
from scipy import ndimage as ndi
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from PIL import Image, ImageOps

def foreground(path,cutout=True,limit=1024,openings=False):
    with Image.open(path,formats=['PNG','JPEG','WEBP']) as src:
        if max(src.size)>6000 or src.width*src.height>16777216:raise ValueError('Oversized image')
        image=ImageOps.exif_transpose(src).convert('RGBA')
    image.thumbnail((limit,limit),Image.Resampling.LANCZOS)
    pixels=np.array(image)
    if cutout and pixels[:,:,3].min()>245:
        rgb=pixels[:,:,:3].astype(np.int16)
        edge=np.concatenate((rgb[0],rgb[-1],rgb[:,0],rgb[:,-1]))
        bg=np.median(edge,axis=0)
        if np.percentile(np.abs(edge-bg),80)<23:
            match=np.max(np.abs(rgb-bg),axis=-1)<32
            border=np.zeros_like(match)
            border[[0,-1]]=True
            border[:,[0,-1]]=True
            bgmask=ndi.binary_propagation(border & match,mask=match)
            if openings and .05<bgmask.mean()<.99:
                # An optional stricter background test for gaps surrounded by
                # foreground. Preserve transparent inputs and fine speckles.
                delta=np.max(np.abs(rgb-bg),axis=-1)
                flat=(delta<=11)&~bgmask
                components,count=ndi.label(flat)
                if count:
                    area=np.bincount(components.ravel())
                    core=(delta<=5)&ndi.binary_erosion(flat,iterations=2)
                    hits=np.bincount(components[core],minlength=len(area))
                    accept=(area>=max(20,flat.size*.00006))&(hits>.26*area)
                    accept[0]=False
                    bgmask|=accept[components]
            if .05<bgmask.mean()<.99:
                pixels[:,:,3]=np.round(ndi.gaussian_filter((~bgmask).astype(float),.65)*255).astype(np.uint8)
    ys,xs=np.where(pixels[:,:,3]>32)
    if len(xs)<9:raise ValueError('Empty image')
    obj=Image.fromarray(pixels).crop((xs.min(),ys.min(),xs.max()+1,ys.max()+1))
    # A rectangular object can lose its entire transparent border during cropping.
    obj.info['isolated']=bool(pixels[:,:,3].min()<128)
    return obj

def has_mask(obj):
    return obj.info.get('isolated',False) or obj.getextrema()[3][0]<128

def unit(x):
    return x/np.maximum(np.linalg.norm(x,axis=-1,keepdims=True),1e-10)

def normals(v,f):
    n=np.zeros_like(v)
    a,b,c=v[f].transpose(1,0,2)
    cross=np.cross(b-a,c-a)
    for ids in f.T:np.add.at(n,ids,cross)
    return unit(n)

def tidy(v,f,c,remove=True,recovered=False):
    rows,cols=f.ravel(),np.roll(f,-1,axis=1).ravel()
    graph=coo_matrix((np.ones(len(rows),np.float32),(rows,cols)),shape=(len(v),len(v))).tocsr()
    graph=graph.maximum(graph.T)
    parts,labels=connected_components(graph,directed=False)
    count=np.bincount(labels)
    keep=np.ones(len(v),bool)
    if remove:
        minimum=max(20,.015*len(v)) if not recovered else max(12,.0008*len(v))
        keep=(count[labels]>=minimum)|(labels==count.argmax())
    # Low shrinkage Taubin smoothing. Never smooth unrelated islands together.
    degree=np.maximum(graph.sum(axis=1).A,1)
    for s in [.42,-.44]*3:v=v+s*(graph@v/degree-v)
    keep_f=keep[f].all(1)
    return v[keep],(np.cumsum(keep,dtype=np.int32)-1)[f[keep_f]],c[keep],int(parts-len(np.unique(labels[keep])))

def raster(uv,faces,width,height):
    """Scan triangles in bounded tiles, yielding texel coordinates and barycentrics."""
    coords=uv[faces]
    low=np.maximum(np.ceil(coords.min(1)).astype(np.int32),0)
    high=np.minimum(np.floor(coords.max(1)).astype(np.int32),[width-1,height-1])
    sizes=np.maximum(0,high-low+1)
    counts=sizes[:,0]*sizes[:,1]
    total=np.cumsum(counts,dtype=np.int64)
    if not len(total) or total[-1]>max(250000000,width*height*120):raise ValueError('Atlas too dense')
    offsets=total-counts
    for start in range(0,int(total[-1]),180000):
        rng=np.arange(start,min(int(total[-1]),start+180000))
        i=np.searchsorted(total,rng,side='right')
        j=rng-offsets[i]
        x=low[i,0]+j%sizes[i,0]
        y=low[i,1]+j//sizes[i,0]
        a,b,c=coords[i].transpose(1,0,2)
        bx,by=(b-a).T;cx,cy=(c-a).T
        px=x-a[:,0];py=y-a[:,1]
        area=bx*cy-by*cx
        ok=np.abs(area)>1e-9
        area[~ok]=1
        v=(px*cy-py*cx)/area;w=(py*bx-px*by)/area;u=1-v-w
        ok&=(v>=-1e-6)&(w>=-1e-6)&(u>=-1e-6)
        if ok.any():
            yield y[ok],x[ok],i[ok],np.stack((u[ok],v[ok],w[ok]),1).astype(np.float32)

def depth_map(uv,z,f,width,height):
    depth=np.full((height,width),-1e6,np.float32)
    for y,x,i,b in raster(uv,f,width,height):
        np.maximum.at(depth,(y,x),(z[f[i]]*b).sum(1))
    return depth

def sample(channel,xy,order=1):
    return ndi.map_coordinates(channel,xy[:,::-1].T,order=order,mode='nearest')

def centered(points,n,margin=.85):
    lo,hi=points.min(0),points.max(0)
    scale=(n-1)*margin/max(float(max(hi-lo)),1e-8)
    return (lo+hi)*.5,scale

def remap(points,center,scale,n):
    return (points-center)*np.array([scale,-scale],np.float32)+(n-1)/2

def distance(mask):
    return (ndi.distance_transform_edt(mask)-ndi.distance_transform_edt(~mask)).astype(np.float32)

def score(a,b):
    return (a & b).sum()/max(1,(a | b).sum())

def align(v,f,obj,n=256):
    """Fit a bounded smooth 2D flow to the observed contour, retaining depth."""
    from skimage.registration import optical_flow_tvl1
    p=v[:,:2]
    center,scale=centered(p,n)
    uv=remap(p,center,scale,n)
    original=depth_map(uv,v[:,2],f,n,n)>-1e5
    target=photo_canvas(obj,n)[...,3]>.5
    if target.mean()<.02:return v
    a=np.clip(distance(original)/25.,-1,1)
    b=np.clip(distance(target)/25.,-1,1)
    flow=optical_flow_tvl1(a,b,attachment=13,tightness=.26,num_warp=6,num_iter=8,prefilter=True)
    shift=ndi.gaussian_filter(flow,sigma=(0,6,6))
    # Bound the spatial derivative to avoid folding local regions.
    dy,dx=np.gradient(shift,axis=(1,2))
    peak=float(np.sqrt((dx**2+dy**2).sum(0)).max())
    shift*=min(1.,.72/max(peak,.001),.095*n/max(float(np.abs(shift).max()),.001))
    movement=np.column_stack([sample(u,uv) for u in shift[::-1]])
    new=v.copy()
    new[:,:2]+=movement*np.array([1.,-1.])/scale
    changed=depth_map(uv+movement,v[:,2],f,n,n)>-1e5
    return new if score(changed,target)>score(original,target)+.005 else v

def align_hd(v,f,obj):
    """Fit large displacements first. Check each candidate with the final framing."""
    n=512
    target=photo_canvas(obj,n)[...,3]>.5
    def overlap(points):
        p=points[:,:2]
        center,scale=centered(p,n)
        xy=remap(p,center,scale,n)
        return score(depth_map(xy,points[:,2],f,n,n)>-1e5,target)
    best=v
    quality=overlap(v)
    for size in (256,512):
        adjusted=align(best,f,obj,size)
        if adjusted is best:continue
        candidate=overlap(adjusted)
        if candidate>quality:
            best,quality=adjusted,candidate
    return best

def photo_canvas(obj,n):
    layer=Image.new('RGBA',(n,n))
    size=np.maximum(1,np.rint(np.array(obj.size)*(.85*n/max(obj.size))).astype(int))
    obj=obj.resize(tuple(size),Image.Resampling.LANCZOS)
    layer.paste(obj,((n-obj.width)//2,(n-obj.height)//2))
    return np.asarray(layer,dtype=np.float32)/255.

# For an orthographic camera, column 0 is the horizontal axis and column 2 is depth.
AXES={'front':(0,1,2,1),'right':(2,-1,0,1),'back':(0,-1,2,-1),'left':(2,1,0,-1)}
class View:
    def __init__(self,side,obj,v,f,n=768,detail=False):
        self.axis,self.sign,self.depth,self.facing=AXES[side]
        self.size=n
        # Keep the depth test compact. Sample colour at the original image scale.
        self.edge=distance(photo_canvas(obj,n)[:,:,3]>.5)
        self.rgb=np.asarray(obj.convert('RGB'))
        self.detail=detail
        self.gain=1.
        if detail:
            from detail import source_rgb
            self.rgb=source_rgb(obj,n*2)
        elif n>768 and max(obj.size)<512:
            # Blend very small sources before magnification. Normalise by
            # alpha so transparent pixels cannot bleed into the silhouette.
            alpha=np.asarray(obj.getchannel('A'),dtype=np.float32)/255.
            sigma=.55 if max(obj.size)<256 else .35
            smoothed=ndi.gaussian_filter(self.rgb*alpha[:,:,None],(sigma,sigma,0))
            self.rgb=smoothed/np.maximum(ndi.gaussian_filter(alpha,sigma),1e-6)[:,:,None]
        dims=np.array(self.rgb.shape[1::-1],np.float32)
        self.step=dims/np.asarray(obj.size,np.float32)*(max(obj.size)/(n*.85))
        self.mid=(dims-1)*.5
        self.center,self.scale=centered(self.plane(v),n)
        z=v[:,self.depth]*self.facing
        zbuf=depth_map(self.project(v),z,f,n,n)
        self.zbuf=ndi.maximum_filter(zbuf,size=3)
    def plane(self,points):
        return np.column_stack((points[:,self.axis]*self.sign,points[:,1]))
    def project(self,points):
        return remap(self.plane(points),self.center,self.scale,self.size)
    def read(self,xyz,norm):
        p=self.project(xyz)
        visible=np.clip((norm[:,self.depth]*self.facing-.03)/.34,0,1)
        gap=(sample(self.zbuf,p,0)-xyz[:,self.depth]*self.facing)*self.scale*768/self.size
        visible*=np.clip((10-gap)/6.,0,1)
        visible*=np.clip(sample(self.edge,p)*768/self.size/(5. if self.detail else 9.),0,1)
        src=(p-(self.size-1)*.5)*self.step+self.mid
        color=np.column_stack([sample(c,src) for c in self.rgb.transpose(2,0,1)]).astype(np.float32)/255
        return np.clip(color*self.gain,0,1),visible

def balance(views,xyz,norm):
    """Fit bounded exposure ratios only where adjacent cameras see the same surface."""
    if len(views)<2:return
    step=max(1,len(xyz)//30000)
    samples=[view.read(xyz[::step],norm[::step]) for view in views]
    rows=[];offsets=[]
    for i,(a,wa) in enumerate(samples):
        for j in range(i+1,len(samples)):
            b,wb=samples[j]
            av=a.mean(axis=1);bv=b.mean(axis=1)
            good=(wa>.6)&(wb>.6)&(av>.08)&(bv>.08)&(av<.92)&(bv<.92)
            # Reject texture mismatches and differently coloured surfaces.
            good&=np.abs(a/(av[:,None]+.01)-b/(bv[:,None]+.01)).max(axis=1)<.10
            if good.sum()<32:continue
            ratios=np.log(av[good]/bv[good])
            median=np.median(ratios)
            if np.median(np.abs(ratios-median))>.075:continue
            row=np.zeros(len(views));row[j]=1;row[i]=-1
            rows.append(row);offsets.append(np.clip(median,-.14,.14))
    if rows:
        gains=np.linalg.lstsq(np.array(rows)[:,1:],offsets,rcond=None)[0]
        for view,x in zip(views[1:],gains):view.gain=float(np.clip(np.exp(x),.88,1.14))

def shade(xyz,norm,c,views):
    if not views:return c
    total=np.zeros_like(c)
    weight=np.zeros_like(c[:,0])
    coverage=np.zeros_like(weight)
    for view in views:
        rgb,w=view.read(xyz,norm)
        coverage+=w
        if len(views)>1:
            # Prefer the more frontal camera at seams. Do not project through the mesh.
            w=w*np.square(np.clip(norm[:,view.depth]*view.facing,0,1))
        total+=w[:,None]*rgb;weight+=w
    cap=.995 if views[0].detail else .94
    mix=np.clip(coverage*cap,0,cap)[:,None]
    return c*(1-mix)+total/np.maximum(weight[:,None],1e-7)*mix

def bleed(texture,valid,tile=768,pad=48):
    """Nearest chart padding with a bounded working set on large UVs."""
    h,w=valid.shape
    for y in range(0,h,tile):
        for x in range(0,w,tile):
            y0,x0=max(0,y-pad),max(0,x-pad)
            local=valid[y0:y+tile+pad,x0:x+tile+pad]
            if local.all() or not local.any():continue
            iy,ix=ndi.distance_transform_edt(~local,return_distances=False,return_indices=True)
            target=texture[y:y+tile,x:x+tile]
            area=np.s_[y-y0:y-y0+target.shape[0],x-x0:x-x0+target.shape[1]]
            target[:]=texture[iy[area]+y0,ix[area]+x0]

def pack_uv(v,f,norm,colors,views,resolution,detail=False):
    import xatlas
    atlas=xatlas.Atlas()
    atlas.add_mesh(np.ascontiguousarray(v,np.float32),np.ascontiguousarray(f,np.uint32))
    pack=xatlas.PackOptions()
    pack.padding=20 if resolution==8192 else 10 if resolution==4096 else 5
    pack.resolution=resolution
    chart=xatlas.ChartOptions()
    chart.max_iterations=1
    if len(f)>140000:
        # Bound chart growth on high-resolution, nearly planar surfaces.
        a,b,c=v[f].transpose(1,0,2)
        area=.5*float(np.linalg.norm(np.cross(b-a,c-a),axis=1).sum())
        chart.max_chart_area=area*min(.055,7500/len(f))
        del a,b,c
    atlas.generate(chart_options=chart,pack_options=pack)
    mapping,idx,uv=atlas[0]
    # UV origin at bottom left. Atlas rows and PNG coordinates start at the top.
    n=resolution
    plane=uv.copy();plane[:,1]=1-plane[:,1];plane=plane*n-.5
    pos=mapping[idx]
    texture=np.zeros((n,n,3),np.uint8)
    valid=np.zeros((n,n),bool)
    for y,x,i,b in raster(plane,idx,n,n):
        ids=pos[i]
        def interp(q):return np.einsum('nk,nkj->nj',b,q[ids])
        rgb=shade(interp(v),unit(interp(norm)),interp(colors),views)
        texture[y,x]=(rgb.clip(0,1)*255+.5).astype(np.uint8)
        valid[y,x]=True
    if not valid.any():raise ValueError('Empty texture')
    # Fill outside the charts with nearest colors to avoid seams under mipmapping.
    if n>=4096:
        bleed(texture,valid)
    else:
        nearest=ndi.distance_transform_edt(~valid,return_distances=False,return_indices=True)
        texture=texture[nearest[0],nearest[1]]
        del nearest
    buf=BytesIO()
    Image.fromarray(texture).save(buf,format='PNG',compress_level=3)
    output=dict(size=n,charts=int(atlas.chart_count),map=mapping.ravel().tolist(),
                triangles=idx.ravel().tolist(),uv=np.round(uv.astype(float),7).ravel().tolist(),
                png='data:image/png;base64,'+base64.b64encode(buf.getvalue()).decode('ascii'))

    if detail:
        from detail import surface_map
        normal=surface_map(texture,valid)
        output["normalSize"]=len(normal)
        buf=BytesIO()
        Image.fromarray(normal).save(buf,format="PNG",compress_level=3)
        output["normal"]="data:image/png;base64,"+base64.b64encode(buf.getvalue()).decode("ascii")
    return output

def enhance(mesh,photos=None,resolution=1024,clean=True,progress=print,refine=False,detail=False,relief=0):
    """Preserve welded geometry separately from UV seams for diagnostics and printing."""
    if resolution not in (0,1024,2048,4096,8192):raise ValueError('Unsupported texture size')
    v=np.asarray(mesh['positions'],np.float32).reshape(-1,3)
    f=np.asarray(mesh['triangles'],np.int32).reshape(-1,3)
    c=np.asarray(mesh['colors'],np.float32).reshape(-1,3)/255
    if mesh.get('colorEncoding')!='srgb':c=np.where(c<.0031308,12.92*c,1.055*np.power(c,1/2.4)-.055)
    progress('Подготовка поверхности')
    v,f,c,removed=tidy(v,f,c,remove=clean,recovered=mesh.get('recovered',False))
    photos=photos or {}
    if not mesh.get('recovered') and 'front' in photos and has_mask(photos['front']) and (len(photos)==1 or mesh.get('source','').startswith(('TripoSR','Hunyuan','TripoSG'))):
        progress('Расчёт соответствия исходному контуру')
        fit=align_hd if mesh.get('grid')==320 else align
        v=fit(v,f,photos['front'])
    if refine:
        from refinement import fair
        progress('Расчёт сглаживания с сохранением граней')
        v=fair(v,f)
    if detail and len(photos)==1 and 'front' in photos and has_mask(photos['front']):
        from detail import fit_contour
        progress('Расчёт точного контура')
        v=fit_contour(v,f,photos['front'])
    n=normals(v,f)
    views=[View(k,o,v,f,n=2048 if resolution==8192 else 1536 if resolution==4096 else 768,detail=detail) for k,o in photos.items()]
    if detail:balance(views,v,n)
    before=len(f)
    peak=0.
    if relief and views:
        from relief import emboss
        progress('Расчёт геометрического рельефа')
        budget=mesh.get('novel',{}).get('faceBudget',320000)
        v,f,c,peak=emboss(v,f,c,views,relief,cap=budget)
        n=normals(v,f)
    if views and ('силуэты' in mesh.get('source','').lower() or mesh.get('source','').startswith(('Hunyuan','TripoSG'))):
        # Extend observed colours over the top and bottom caps of a visual hull.
        from scipy.spatial import cKDTree
        seen=np.zeros(len(v),bool)
        for view in views:seen|=view.read(v,n)[1]>.45
        if seen.any() and not seen.all():
            known=shade(v,n,c,views)
            nearest=cKDTree(v[seen]).query(v[~seen],k=1)[1]
            c[~seen]=known[seen][nearest]
    color=shade(v,n,c,views)
    result={**mesh,'refined':refine,'colorEncoding':'srgb','removed':removed,
            'positions':np.round(v.astype(float),7).ravel().tolist(),
            'triangles':f.ravel().tolist(),'colors':np.rint(color.clip(0,1)*255).astype(np.uint8).ravel().tolist()}
    if resolution:
        progress('Подготовка UV-развёртки и текстуры')
        result['atlas']=pack_uv(v,f,n,c,views,resolution,detail)
    if detail:result['detail']=True
    if len(views)>1:result['viewGains']=[round(view.gain,3) for view in views]
    if relief:
        result['relief']=dict(strength=relief,extra=len(f)-before,relativePeak=peak)
    return result
