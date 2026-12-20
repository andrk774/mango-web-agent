"""Feature-preserving local fairing for the welded mesh, before UV generation."""
import numpy as np
from scipy.sparse import coo_matrix

def surface_normals(v,f):
    a,b,c=v[f].transpose(1,0,2)
    return np.cross(b-a,c-a)

def unit(v):
    return v/np.maximum(np.linalg.norm(v,axis=1,keepdims=True),1e-12)

def fair(v,f,iterations=4):
    """Suppress high-frequency normal offsets, retaining broad curvature.
    Freeze open and sharp edges. Keep the vertex order, colours and topology.
    """
    if len(f)<4:return v
    a=f.ravel()
    b=np.roll(f,-1,axis=1).ravel()
    links=coo_matrix((np.ones(len(a),np.float32),(a,b)),shape=(len(v),len(v))).tocsr()
    bad=links-links.T
    freeze=(bad.getnnz(axis=1)>0)|(links.getnnz(axis=1)<3)
    links=links.maximum(links.T)
    degree=np.maximum(links.sum(axis=1).A,1.)
    lengths=np.linalg.norm(v[a]-v[b],axis=1)
    radius=(np.bincount(a,weights=lengths,minlength=len(v)).astype(np.float32)[:,None]/degree)*.35
    radius=np.minimum(radius,float(np.ptp(v,axis=0).max())*.003)
    reference=surface_normals(v,f)
    base_area=np.sum(reference*reference,axis=1)
    points=v.copy()
    for i in range(iterations):
        cur=surface_normals(points,f)
        normal=np.zeros_like(points)
        for ids in f.T:np.add.at(normal,ids,cur)
        normal=unit(normal)
        if i==0:
            # Lock vertices on strong creases and degenerate input faces.
            face=unit(cur)
            for ids in f.T:freeze[ids[(face*normal[ids]).sum(1)<.78]]=True
        laplace=(links@points)/degree-points
        curvature=np.sum(laplace*normal,axis=1,keepdims=True)
        avg=(links@curvature)/degree
        move=.38*(curvature-avg)
        delta=points+normal*move-v
        delta*=np.minimum(1.,radius/np.maximum(np.linalg.norm(delta,axis=1,keepdims=True),1e-12))
        candidate=v+delta
        candidate[freeze]=v[freeze]
        # Reject flips and faces losing more than 80% of projected area.
        for retry in range(4):
            cross=surface_normals(candidate,f)
            invalid=(cross*reference).sum(1)<.20*base_area
            if not invalid.any():break
            candidate[f[invalid].ravel()]=points[f[invalid].ravel()]
        else:break
        points=candidate
    return points if np.isfinite(points).all() else v

