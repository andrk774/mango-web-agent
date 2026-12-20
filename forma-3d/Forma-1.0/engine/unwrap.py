"""Offline UV unwrapping of the current scene, with optional base-colour transfer."""
# The portable interpreter points at the base engine in python313._pth.
# Put the side-by-side update first, including in spawned workers.
if __name__ == '__main__':
    import sys
    from pathlib import Path
    sys.path.insert(0, str(Path(__file__).resolve().parent))
from local_weights import offline
if __name__=='__main__':offline()
import base64, json, sys
from pathlib import Path
from io import BytesIO
from PIL import Image, ImageDraw
import numpy as np
from scipy import ndimage as ndi
import xatlas
from finish import raster

def png(image):
    buf=BytesIO()
    image.save(buf,'PNG',compress_level=3)
    return 'data:image/png;base64,'+base64.b64encode(buf.getvalue()).decode('ascii')

def numbers(data,dims,integer=False):
    a=np.asarray(data)
    if (a.ndim!=1 or a.size%dims or a.size==0 or
        a.dtype.kind not in ('iu' if integer else 'iuf') or not np.isfinite(a).all() or
        np.abs(a).max()>1000000):raise ValueError('Invalid array')
    return a.reshape(-1,dims)

def decode(s):
    if not isinstance(s,str) or not s.startswith('data:image/png;base64,'):raise ValueError('PNG expected')
    with Image.open(BytesIO(base64.b64decode(s.split(',',1)[1],validate=True)),formats=['PNG']) as pic:
        if max(pic.size)>4096:raise ValueError('Large texture')
        return np.asarray(pic.convert('RGBA'))

def bake(texture,used,plane,idx,uv):
    n=len(texture)
    for y,x,i,w in raster(plane,idx,n,n):
        src=np.einsum('ni,nij->nj',w,uv['coords'][i])
        old=uv['image']
        q=np.stack(((1-src[:,1])*old.shape[0]-.5,src[:,0]*old.shape[1]-.5))
        for j in range(4):
            texture[y,x,j]=ndi.map_coordinates(old[:,:,j],q,order=1,mode='nearest')
        used[y,x]=True

def unwrap(data):
    size=data['size']
    padding=data['padding']
    mode=data['mode']
    parts=data['parts']
    if type(size) is not int or size not in (1024,2048,4096):raise ValueError('Bad size')
    if type(padding) is not int or padding not in (2,4,8,16):raise ValueError('Bad padding')
    if mode not in ('primary','secondary') or not isinstance(parts,list) or not 1<=len(parts)<=150:
        raise ValueError('Bad input')
    atlas=xatlas.Atlas()
    records=[]
    parts_to_pack=[]
    max_extent=0.
    faces=vertices=0
    print('Проверка геометрии',flush=True)
    for part in parts:
        v=numbers(part['v'],3).astype(np.float32)
        f=numbers(part['f'],3,True)
        faces+=len(f)
        vertices+=len(v)
        if vertices>700000 or faces>350000 or f.min()<0 or f.max()>=len(v):raise ValueError('Bad geometry size')
        # Restore geometric adjacency across existing UV seams. Re-split the
        # output at the original attribute boundaries so normals stay intact.
        points,inverse=np.unique(v,axis=0,return_inverse=True)
        refs=inverse.ravel()[f].astype(np.uint32)
        if len(points)<3 or np.any(np.diff(np.sort(refs,axis=1),axis=1)==0):raise ValueError('Degenerate triangle')
        if not np.any(np.ptp(points,axis=0)>1e-8):raise ValueError('Invalid bounds')
        # A single scale preserves relative texel densities across parts.
        # Tiny physical units can hit xatlas' absolute area tolerance.
        span=np.ptp(points,axis=0)
        max_extent=max(max_extent,float(span.max()))
        parts_to_pack.append(points-(points.min(0)+span*.5))
        records.append((f,refs))
    for points,(_,refs) in zip(parts_to_pack,records):
        atlas.add_mesh(np.ascontiguousarray(points*(10./max_extent),dtype=np.float32),np.ascontiguousarray(refs))
    del parts_to_pack
    print('Автоматические швы и упаковка островов',flush=True)
    pack=xatlas.PackOptions()
    pack.resolution=size
    pack.padding=padding
    chart=xatlas.ChartOptions()
    chart.max_iterations=1
    atlas.generate(chart_options=chart,pack_options=pack)
    if atlas.atlas_count!=1 or atlas.chart_count<1:raise ValueError('No single atlas')
    layout=Image.new('RGBA',(size,size),(255,255,255,0))
    draw=ImageDraw.Draw(layout)
    result=[]
    images=data.get('images',[])
    if not isinstance(images,list) or len(images)>48:raise ValueError('Bad maps')
    texture=used=None
    if images and mode=='primary':
        print('Перенос базового цвета',flush=True)
        texture=np.zeros((size,size,4),np.uint8)
        used=np.zeros((size,size),bool)
    for i,(f,refs) in enumerate(records):
        mapping,idx,uv=atlas[i]
        if not np.array_equal(mapping[idx],refs) or not np.isfinite(uv).all() or uv.min()<0 or uv.max()>1:
            raise ValueError('Unusable UV')
        page,island=atlas.get_mesh_vertex_assignment(i)
        if not (page[idx]==0).all():raise ValueError('Unassigned faces')
        plane=uv.copy()
        plane[:,1]=1-plane[:,1]
        plane=plane*size-.5
        # Per-chart colour makes islands visible without drawing every inner edge.
        flat=np.rint(plane[idx]).astype(int).reshape(-1,6).tolist()
        # Quantizing the vertices can leave the interior of a slim triangle
        # uncovered. Mark its centroid explicitly on the diagnostic layout.
        centers=np.clip(np.floor(plane[idx].mean(axis=1)+.5),0,size-1).astype(int)
        for tri,label,center in zip(flat,island[idx[:,0]].tolist(),centers.tolist()):
            k=label+23*i
            color=(45+(59*k)%160,88+(47*k)%136,106+(97*k)%140,255)
            draw.polygon(tri,fill=color)
            draw.point(tuple(center),fill=color)
        pairs,order=np.unique(np.stack((idx.ravel(),f.ravel()),axis=1),axis=0,return_inverse=True)
        part=parts[i]
        if 'image' in part and mode=='primary':
            image=part['image']
            if type(image) is not int or not 0<=image<len(images):raise ValueError('Bad map')
            coords=numbers(part['uv'],2).astype(np.float32)
            if f.max()>=len(coords) or coords.min()<-.001 or coords.max()>1.001:raise ValueError('UV tiling')
            bake(texture,used,plane,idx,dict(coords=coords[f],image=decode(images[image])))
        result.append(dict(map=pairs[:,1].tolist(),f=order.ravel().tolist(),
                           uv=uv[pairs[:,0]].astype(float).round(7).ravel().tolist()))
    out=dict(parts=result,layout=png(layout),charts=int(atlas.chart_count),size=size,
             coverage=round(float(atlas.utilization)*100,1),faces=faces)
    if texture is not None:
        if not used.any():raise ValueError('Empty colour')
        nearest=ndi.distance_transform_edt(~used,return_distances=False,return_indices=True)
        out['texture']=png(Image.fromarray(texture[nearest[0],nearest[1]]))
    return out

if __name__=='__main__':
    result=unwrap(json.loads(Path(sys.argv[1]).read_bytes()))
    with Path(sys.argv[2]).open('x',encoding='utf8') as stream:
        json.dump(result,stream,allow_nan=False,separators=(',',':'))

