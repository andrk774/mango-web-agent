"""Blender 4.x background worker. Run via FormaLocal.py."""
import bpy, json, sys, math
from pathlib import Path
src,target,limit,uv,views,*options=sys.argv[sys.argv.index('--')+1:]
size,texture,pbr=map(int,options or ['0','1','1'])
src,target=Path(src),Path(target)
bpy.ops.wm.read_factory_settings(use_empty=True)
if src.suffix.lower()=='.glb':bpy.ops.import_scene.gltf(filepath=str(src))
elif src.suffix.lower()=='.obj':bpy.ops.wm.obj_import(filepath=str(src))
elif src.suffix.lower()=='.stl':bpy.ops.wm.stl_import(filepath=str(src))
else:raise ValueError('GLB / OBJ / STL')
objects=[x for x in bpy.context.scene.objects if x.type=='MESH' and x.data.polygons]
if not objects:raise ValueError('Пустая геометрия')
for obj in bpy.context.scene.objects:
    if obj.type!='MESH':obj.hide_render=True
def triangles(o):
    return sum(len(p.vertices)-2 for p in o.data.polygons)
before=sum(map(triangles,objects))
for ob in objects:
    bpy.ops.object.select_all(action='DESELECT')
    ob.select_set(True)
    bpy.context.view_layer.objects.active=ob
    if ob.data.users>1:ob.data=ob.data.copy()
    if int(limit) and before>int(limit) and triangles(ob)>4:
        mod=ob.modifiers.new(name='Mango',type='DECIMATE')
        mod.ratio=min(1.0,max(4/triangles(ob),int(limit)/before))
        bpy.ops.object.modifier_apply(modifier=mod.name)
    if int(uv) and not ob.data.uv_layers:
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.uv.smart_project(island_margin=0.02)
        bpy.ops.object.mode_set(mode='OBJECT')
bpy.ops.object.select_all(action='DESELECT')
for ob in objects:ob.select_set(True)
scene=bpy.context.scene
for mat in bpy.data.materials:
    if not mat.use_nodes:continue
    for node in mat.node_tree.nodes:
        if node.type=='BSDF_PRINCIPLED' and not (texture and pbr):
            for socket in node.inputs:
                if texture and socket.name in ('Base Color','Alpha'):continue
                for link in list(socket.links):mat.node_tree.links.remove(link)
dimensions=[]
if texture:
    for image in bpy.data.images:
        w,h=image.size
        if not (w and h and image.type=='IMAGE'):continue
        if size and max(w,h)>size:
            scale=size/max(w,h)
            image.scale(max(1,round(w*scale)),max(1,round(h*scale)))
            image.pack()
        dimensions.append(dict(before=[w,h],after=list(image.size)))
bpy.ops.export_scene.gltf(filepath=str(target/'result.glb'),export_format='GLB',use_selection=True,export_animations=False,export_cameras=False,export_lights=False)
stats=dict(limit=int(limit),texture=bool(texture),pbr=bool(texture and pbr),size=size,images=dimensions,blender=bpy.app.version_string,objects=len(objects),before=before,after=sum(map(triangles,objects)),uv=sum(bool(o.data.uv_layers) for o in objects),views=[])
if int(views):
    from mathutils import Vector
    pts=[ob.matrix_world@Vector(v) for ob in objects for v in ob.bound_box]
    center=Vector([(min(p[i] for p in pts)+max(p[i] for p in pts))/2 for i in range(3)])
    radius=max((p-center).length for p in pts)
    if radius<1e-7:raise ValueError('Размер модели слишком мал')
    scene.render.engine='CYCLES';scene.cycles.device='CPU';scene.cycles.samples=14;scene.cycles.use_denoising=False
    scene.world=bpy.data.worlds.new('Studio');scene.world.use_nodes=True
    scene.world.node_tree.nodes['Background'].inputs[0].default_value=(1,1,1,1)
    scene.render.resolution_x=scene.render.resolution_y=320;scene.render.resolution_percentage=100
    scene.render.image_settings.file_format='PNG';scene.render.film_transparent=False
    scene.view_settings.view_transform='Standard'
    scene.world.node_tree.nodes['Background'].inputs[1].default_value=0.55
    scene.render.film_transparent=True
    scene.use_nodes=True;nodes=scene.node_tree.nodes;nodes.clear()
    source=nodes.new('CompositorNodeRLayers')
    over=nodes.new('CompositorNodeAlphaOver');over.inputs[1].default_value=(1,1,1,1)
    end=nodes.new('CompositorNodeComposite')
    scene.node_tree.links.new(source.outputs['Image'],over.inputs[2])
    scene.node_tree.links.new(over.outputs[0],end.inputs[0])
    light=bpy.data.lights.new('Key','SUN');light.energy=2.2;light.angle=0.16
    lamp=bpy.data.objects.new('Key',light);scene.collection.objects.link(lamp);lamp.rotation_euler=(0.52,-0.74,0.35)
    cam=bpy.data.cameras.new('Camera');ob=bpy.data.objects.new('Camera',cam);scene.collection.objects.link(ob);scene.camera=ob
    cam.angle=math.radians(30);cam.clip_start=0.001*radius;cam.clip_end=15*radius
    for i,az in enumerate(range(30,360,60)):
        el=20 if i%2==0 else -10
        a,b=map(math.radians,(az,el))
        ob.location=center+4.5*radius*Vector([math.cos(a)*math.cos(b),math.sin(a)*math.cos(b),math.sin(b)])
        ob.rotation_euler=(center-ob.location).to_track_quat('-Z','Y').to_euler()
        name='view%d.png'%(i+1)
        scene.render.filepath=str(target/name)
        bpy.ops.render.render(write_still=True)
        stats['views'].append(dict(file=name,azimuth=az,elevation=el,fov=30))
(target/'report.json').write_text(json.dumps(stats,indent=2),encoding='utf-8')
