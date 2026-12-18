"""Reproduce orthographic silhouette IoU for Forma's exported rear-handle GLBs.
Run with one or more locally exported GLB paths. No model weights required.
Only supports Forma's own baked, tightly-packed, indexed static exports.
"""
import json
from pathlib import Path
import struct,sys
import numpy as np
from scipy import ndimage as ndi
from finish import foreground,photo_canvas,centered,remap,depth_map,score

def load(path):
    data=path.read_bytes()
    if data[:4]!=b'glTF':raise ValueError('Expected GLB')
    n=struct.unpack_from('<I',data,12)[0]
    spec=json.loads(data[20:20+n])
    def read(index):
        a=spec['accessors'][index]
        block=spec['bufferViews'][a['bufferView']]
        offset=28+n+block.get('byteOffset',0)+a.get('byteOffset',0)
        dtype={5126:'<f4',5125:'<u4',5123:'<u2'}[a['componentType']]
        return np.frombuffer(data,dtype,offset=offset,count=a['count']*{'SCALAR':1,'VEC3':3}[a['type']])
    p=spec['meshes'][0]['primitives'][0]
    return read(p['attributes']['POSITION']).reshape(-1,3),read(p['indices']).reshape(-1,3)

def measurements(v,f,n=448):
    folder=Path(__file__).resolve().parents[1]/'examples'/'rear'
    for name,angle in [('front',0),('check60',60),('right',90),('check120',120),('holdout',135),('back',180)]:
        rad=np.radians(angle)
        c,s=np.float32(np.cos(rad)),np.float32(np.sin(rad))
        xy=np.stack((v[:,0]*c-v[:,2]*s,v[:,1]),axis=1)
        q=remap(xy,*centered(xy,n),n)
        pred=depth_map(q,v[:,2]*c+v[:,0]*s,f,n,n)>-1e5
        actual=photo_canvas(foreground(folder/(name+'.png')),n)[...,3]>.5
        gap=ndi.binary_fill_holes(actual)^actual
        diff=ndi.binary_fill_holes(pred)^pred
        yield angle,score(actual,pred),score(gap,diff) if gap.any() else None

if __name__=='__main__':
    for name in sys.argv[1:]:
        v,f=load(Path(name))
        print(Path(name).name,len(f),'triangles')
        for angle,mask,gap in measurements(v,f):
            print(angle,'silhouette %.2f%%'%(100*mask),'opening %.2f%%'%(100*gap) if gap is not None else '')
