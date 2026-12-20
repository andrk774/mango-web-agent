"""Procedural single-image benchmarks. Orthographic projections from a known mesh.
Only front.png is visible to reconstruction. Remaining images are test targets.
"""
from pathlib import Path
import numpy as np
from PIL import Image
from skimage.measure import marching_cubes
from finish import depth_map,foreground,photo_canvas,centered,remap,score

def shape(name):
    n=176
    axis=np.linspace(-.58,.58,n,dtype=np.float32)
    x,y,z=axis[:,None,None],axis[None,:,None],axis[None,None,:]
    r=np.hypot(x,z)
    if name=='pawn':
        # Turned playing piece with sphere, collar and undercut.
        contour=np.array([[-.50,.240],[-.481,.274],[-.430,.274],[-.413,.258],[-.407,.235],[-.390,.232],
            [-.385,.252],[-.351,.236],[-.320,.194],[-.292,.171],[-.205,.146],[-.110,.123],
            [.027,.106],[.060,.118],[.069,.161],[.094,.183],[.127,.17],[.142,.121],[.19,.103]])
        core=np.interp(axis,contour[:,0],contour[:,1]).astype('f4')[None,:,None]-r
        sdf=np.maximum(np.minimum(core,np.minimum(y+.50,.192-y)),.187-np.hypot(r,y-.31))
    elif name=='case':
        # Rounded rectangular enclosure with a small handle above the body.
        def box(cx,cy,cz,sx,sy,sz,radius):
            return radius-np.sqrt(np.maximum(abs(x-cx)-sx,0)**2+
              np.maximum(abs(y-cy)-sy,0)**2+np.maximum(abs(z-cz)-sz,0)**2)
        body=box(0,-.07,0,.354,.319,.131,.071)
        handle=np.minimum(box(0,.316,0,.142,.103,.011,.047),-box(0,.310,0,.104,.068,.108,.021))
        sdf=np.maximum(body,handle)
    else:raise ValueError(name)
    v,f,*_=marching_cubes(sdf,0,allow_degenerate=False)
    return (v/(n-1)-.5)*1.16,f

def render(v,f,angle,name,n=416):
    a=np.deg2rad(angle)
    c,s=np.cos(a),np.sin(a)
    rot=np.array([[c,0,-s],[0,1,0],[s,0,c]],'f4')
    p=v@rot.T
    xy=p[:,:2]*[n*.81,-n*.81]+(n-1)*.5
    z=depth_map(xy,p[:,2],f,n,n)
    mask=z>-1e5
    g,h=np.gradient(z*n*.81)
    intensity=(.66+.34*(1-.55*g-.55*h)/np.sqrt(1+g*g+h*h)).clip(.4,1.18)
    yy,xx=np.mgrid[:n,:n]
    y=-(yy-(n-1)*.5)/(n*.81)
    rgb=np.zeros((n,n,4),'uint8')
    rgb[mask]=[32,114,120,255] if name=='pawn' else [178,67,42,255]
    bands=(abs(y+.456)<.01)|(abs(y-.098)<.007)|(abs(y+.345)<.004)|(abs(y-.188)<.003)
    if name=='case':bands=(abs(y-.235)<.01)|(abs(y+.34)<.012)
    rgb[mask&bands]=[255,198,90,255]
    rgb[...,:3]=(rgb[...,:3]*intensity[:,:,None]).clip(0,255)
    return Image.fromarray(rgb)

def measure(mesh,folder,n=320):
    v=np.asarray(mesh['positions'],'f4').reshape(-1,3)
    f=np.asarray(mesh['triangles'],'i4').reshape(-1,3)
    overlaps=[]
    for angle in (0,45,90,135,180,225,270,315):
        rad=np.radians(angle)
        c,s=np.float32(np.cos(rad)),np.float32(np.sin(rad))
        xy=np.stack((v[:,0]*c-v[:,2]*s,v[:,1]),axis=1)
        q=remap(xy,*centered(xy,n),n)
        pred=depth_map(q,v[:,2]*c+v[:,0]*s,f,n,n)>-1e5
        actual=photo_canvas(foreground(folder/('front.png' if not angle else str(angle)+'.png')),n)[...,3]>.5
        overlaps.append(round(100*float(score(actual,pred)),3))
    return overlaps

if __name__=='__main__':
    import sys
    for name in ('pawn','case'):
        folder=Path(sys.argv[1])/name
        folder.mkdir(exist_ok=True,parents=True)
        v,f=shape(name)
        for angle in range(0,360,45):
            render(v,f,angle,name).save(folder/('front.png' if not angle else str(angle)+'.png'))

