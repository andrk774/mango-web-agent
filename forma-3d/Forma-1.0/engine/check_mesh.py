"""Report disconnected parts, boundary and winding issues in an AI .forma.json."""
from collections import Counter
from pathlib import Path
import json,sys
import numpy as np

def inspect(path):
    d=json.loads(path.read_bytes())
    if d.get('format')!='forma/1':
        raise ValueError('Expected a Shap-E result in forma/1 format')
    v=np.array(d['positions'],float).reshape(-1,3)
    colors=np.asarray(d['colors']).reshape(-1,3)
    f=np.asarray(d['triangles']).reshape(-1,3)
    if not np.isfinite(v).all() or not np.isfinite(colors).all() or not len(f) or len(v)!=len(colors) or not np.issubdtype(f.dtype,np.integer) or f.min()<0 or f.max()>=len(v):
        raise ValueError('Invalid coordinates, colors or face indices')
    a,b,c=v[f].transpose(1,0,2)
    area2=np.linalg.norm(np.cross(b-a,c-a),axis=1)
    volume=float(np.einsum('ij,ij->i',a,np.cross(b,c)).sum()/6)
    edges=Counter()
    direction=Counter()
    parent=list(range(len(v)))
    def find(i):
        while parent[i]!=i:
            parent[i]=parent[parent[i]]
            i=parent[i]
        return i
    for x,y,z in f.tolist():
        for i,j in ((x,y),(y,z),(z,x)):
            key=(min(i,j),max(i,j))
            edges[key]+=1
            direction[key]+=1 if i<j else -1
            parent[find(i)]=find(j)
    parts=Counter(find(i) for i in range(len(v)))
    return dict(name=path.name,vertices=len(v),triangles=len(f),components=len(parts),
                largest_component_vertices=max(parts.values()),
                edge_incidence_errors=sum(n!=2 for n in edges.values()),
                orientation_errors=sum(n!=0 for n in direction.values()),
                zero_area_triangles=int(np.count_nonzero(area2==0)),
                signed_volume_raw=round(volume,8))
if __name__=='__main__':
    for path in (list(map(Path,sys.argv[1:])) or sorted(Path(__file__).parent.glob('*.forma.json'))):
        print(json.dumps(inspect(path),ensure_ascii=False))

