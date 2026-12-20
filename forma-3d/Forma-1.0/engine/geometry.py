"""Repair duplicate vertex coordinates after Shap-E quantization, conservatively."""
from collections import Counter
import numpy as np

def repair(mesh):
    points = np.array(mesh['positions'], float).reshape(-1, 3)
    faces = np.array(mesh['triangles'], int).reshape(-1, 3)
    unique, first, remap = np.unique(points, axis=0, return_index=True, return_inverse=True)
    if len(first) == len(points):
        return mesh
    new = remap.reshape(-1)[faces]
    a,b,c = new.T
    new = new[(a!=b) & (a!=c) & (b!=c)]
    if not len(new):
        return mesh
    edges = Counter((i,j) for x,y,z in new.tolist() for i,j in ((x,y),(y,z),(z,x)))
    if any(n!=1 or edges[j,i]!=1 for (i,j),n in edges.items()):
        return mesh  # merging would change the topology of a seam
    used, idx = np.unique(new, return_inverse=True)
    colors = np.array(mesh['colors'],int).reshape(-1,3)
    return {**mesh,'positions':unique[used].ravel().tolist(),
            'colors':colors[first[used]].ravel().tolist(),'triangles':idx.ravel().tolist()}
