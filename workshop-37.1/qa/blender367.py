"""Generate a local test mesh for Blender CLI integration. No scene assets required."""
from pathlib import Path
import sys,bpy
folder=Path(sys.argv[-1])
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.mesh.primitive_uv_sphere_add(segments=48,ring_count=32)
mat=bpy.data.materials.new('PBR')
mat.use_nodes=True
bpy.context.object.data.materials.append(mat)
nodes=mat.node_tree.nodes
for name,color in [('Base Color',(0.85,0.43,0.13,1)),('Roughness',(0.5,0.5,0.5,1))]:
    tex=nodes.new('ShaderNodeTexImage')
    img=bpy.data.images.new(name,width=4096,height=256)
    img.generated_color=color
    img.pack()
    tex.image=img
    mat.node_tree.links.new(tex.outputs[0],nodes.get('Principled BSDF').inputs[name])
bpy.ops.export_scene.gltf(filepath=str(folder/'quality-sample.glb'),export_format='GLB')
