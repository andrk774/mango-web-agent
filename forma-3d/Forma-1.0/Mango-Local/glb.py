"""Self-contained glTF 2.0 for the local CPU worker. Only accepts internal Forma results."""
import json,struct,base64
import numpy as np
from native import inspect_glb
from finish import normals

def encode(data,target):
    v=np.asarray(data['positions'],'<f4').reshape(-1,3)
    f=np.asarray(data['triangles'],'<u4').reshape(-1,3)
    atlas=data['atlas']
    remap=np.array(atlas['map'],'<u4')
    idx=np.asarray(atlas['triangles'],'<u4').reshape(-1,3)
    if not np.array_equal(remap[idx],f):raise ValueError('UV mismatch')
    uv=np.array(atlas['uv'],'<f4').reshape(-1,2)
    uv[:,1]=1-uv[:,1]
    norm=normals(v,f)[remap].astype('<f4')
    v=v[remap]
    buf=bytearray()
    views=[];attrs=[];images=[]
    def view(raw):
        views.append(dict(buffer=0,byteOffset=len(buf),byteLength=len(raw)))
        buf.extend(raw)
        buf.extend(b'\0'*(-len(buf)%4))
        return len(views)-1
    def attr(arr,t,kind=5126,**kw):
        attrs.append(dict(bufferView=view(arr.tobytes()),componentType=kind,type=t,count=len(arr),**kw))
        return len(attrs)-1
    fields=dict(POSITION=attr(v,'VEC3',min=v.min(0).tolist(),max=v.max(0).tolist()),NORMAL=attr(norm,'VEC3'),TEXCOORD_0=attr(uv,'VEC2'))
    primitive=dict(attributes=fields,indices=attr(idx.ravel(),'SCALAR',5125),material=0)
    def texture(k):
        png=base64.b64decode(atlas[k].split(',',1)[1],validate=True)
        images.append(dict(bufferView=view(png),mimeType='image/png'))
        return dict(index=len(images)-1)
    mat=dict(pbrMetallicRoughness=dict(baseColorTexture=texture('png'),metallicFactor=.04,roughnessFactor=.65))
    if atlas.get('normal'):mat['normalTexture']=dict(texture('normal'),scale=.55)
    gltf=dict(asset={'version':'2.0','generator':'Mango Forma MCP 1.0'},scene=0,scenes=[dict(nodes=[0])],
              nodes=[dict(mesh=0)],meshes=[dict(primitives=[primitive])],materials=[mat],images=images,
              textures=[dict(source=i) for i in range(len(images))],accessors=attrs,bufferViews=views,
              buffers=[dict(byteLength=len(buf))])
    header=json.dumps(gltf,allow_nan=False,separators=(',',':')).encode()
    header+=b' '*(-len(header)%4)
    with target.open('xb') as out:
        out.write(struct.pack('<4sIII4s',b'glTF',2,len(header)+len(buf)+28,len(header),b'JSON'))
        out.write(header);out.write(struct.pack('<I4s',len(buf),b'BIN\0'));out.write(buf)
    return inspect_glb(target)
