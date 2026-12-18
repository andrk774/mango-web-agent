"""Build-time only. Convert the two pinned local models to numeric arrays.
Requires the ONNX protobuf schema for conversion, no ONNX runtime in Forma.
"""
from pathlib import Path
import hashlib,json,struct,sys
import numpy as np
def pack(folder,target):
    try:from onnx import onnx_ml_pb2 as pb
    except ImportError:import onnx_ml_pb2 as pb
    def read(name,digest):
        data=(folder/name).read_bytes()
        if hashlib.sha256(data).hexdigest()!=digest:raise ValueError('Wrong source model')
        return data
    target.mkdir(exist_ok=True,parents=True)
    graph=pb.ModelProto.FromString(read('u2netp.onnx','309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8')).graph
    arrays={v.name:np.frombuffer(v.raw_data,'<f4').reshape(list(v.dims)) for v in graph.initializer}
    nodes={n.output[0]:n for n in graph.node}
    def parent(s):return nodes[s].input[0]
    ops=[]
    live={graph.input[0].name,*arrays}
    for n in graph.node:
        out=n.output[0]
        op=n.op_type
        args=list(n.input)
        param=0
        if op=='Resize':
            # Recover the target shape tensor from Concat, Cast, Concat,
            # Unsqueeze, Gather and Shape in the pinned export.
            ref=nodes[args[-1]].input[-1]
            for _ in range(5):ref=parent(ref)
            args=[args[0],ref]
        elif op=='Conv':
            props={a.name:list(a.ints) for a in n.attribute}
            param=props['dilations'][0]
            assert props['strides']==[1,1] and props['pads']==[param*(arrays[args[1]].shape[-1]//2)]*4
        elif op not in ('Concat','MaxPool','Relu','Add','Sigmoid'):continue
        if op=='Concat' and args[0] not in live:continue
        assert all(k in live for k in args), (op,args)
        ops.append([op,args,out,param])
        live.add(out)
        if out==graph.output[0].name:break
    assert ops[-1][2]==graph.output[0].name
    arrays['ops']=np.frombuffer(json.dumps(ops,separators=(',',':')).encode(),'u1')
    np.savez_compressed(target/'matte.npz',**arrays)
    raw=read('depth.safetensors','3152477ce0d8d6978d76b995120de97cb5b928701fd0f817769f59e249a16b70')
    n=struct.unpack_from('<Q',raw)[0]
    weights={}
    for k,s in json.loads(raw[8:8+n]).items():
        if k=='__metadata__':continue
        assert s['dtype']=='F32'
        a,b=s['data_offsets']
        arr=np.frombuffer(raw,'<f4',(b-a)//4,offset=8+n+a).reshape(s['shape'])
        if arr.ndim>=2 and arr.size>=16384 and arr.size%64==0:
            blocks=arr.reshape(-1,64)
            scale=np.maximum(np.abs(blocks).max(1)/127,1.e-9)
            weights[k+'.scale']=scale.astype('f2')
            weights[k]=np.rint(blocks/scale[:,None]).astype('i1').reshape(arr.shape)
        else:weights[k]=arr
    np.savez_compressed(target/'depth.npz',**weights)
    for name in ['matte.npz','depth.npz']:
        data=(target/name).read_bytes()
        print(name,len(data),hashlib.sha256(data).hexdigest())
if __name__=='__main__':pack(*map(Path,sys.argv[1:]))

