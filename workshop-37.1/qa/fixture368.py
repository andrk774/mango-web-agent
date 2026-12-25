"""A miniature GGUF for structural checks only. Never feed this fixture into an inference engine."""
import struct
def binary(blocks=2,dim=128,architecture='qwen2'):
    def string(s):return struct.pack('<Q',len(s))+s.encode()
    data=struct.pack('<4sIQQ',b'GGUF',3,blocks,3)
    data+=string('general.architecture')+struct.pack('<I',8)+string(architecture)
    data+=string(architecture+'.block_count')+struct.pack('<II',4,blocks)
    data+=string(architecture+'.context_length')+struct.pack('<II',4,16384)
    for i in range(blocks):
        data+=string(f'blk.{i}.test')+struct.pack('<IQIQ',1,dim,0,dim*4*i)
    return data+b'\0'*(-len(data)%32+blocks*dim*4)
