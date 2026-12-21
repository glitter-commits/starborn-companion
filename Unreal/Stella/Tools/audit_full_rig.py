"""Inspect a supplied base rig in Blender, without changing the input file."""
import bpy, sys, json, math, re
from pathlib import Path
from mathutils import Vector, Quaternion
source, report = map(Path,sys.argv[sys.argv.index('--')+1:])
bpy.ops.wm.read_factory_settings(use_empty=True)
if source.suffix.lower()=='.fbx':
    bpy.ops.import_scene.fbx(filepath=str(source.resolve()))
else:
    bpy.ops.import_scene.gltf(filepath=str(source.resolve()),bone_heuristic='BLENDER',disable_bone_shape=True)
meshes=[o for o in bpy.context.scene.objects if o.type=='MESH']
rigs=[o for o in bpy.context.scene.objects if o.type=='ARMATURE']
assert len(meshes)==len(rigs)==1
obj,rig=meshes[0],rigs[0]
assert obj.find_armature()==rig
bones=rig.data.bones
root=[b.name for b in bones if b.parent is None]
groups={g.index:g.name for g in obj.vertex_groups if g.name in bones}
unweighted=over4=0
error=0.
for v in obj.data.vertices:
    ws=[g.weight for g in v.groups if g.group in groups and g.weight>0]
    unweighted+=not ws
    over4+=len(ws)>4
    if ws: error=max(error,abs(sum(ws)-1))
keys=obj.data.shape_keys.key_blocks
required=['Blink_L','Blink_R','Blink','A','I','U','E','O']
assert all(name in keys for name in required)
def evaluated():
    bpy.context.view_layer.update()
    ev=obj.evaluated_get(bpy.context.evaluated_depsgraph_get())
    mesh=ev.to_mesh()
    try: return [ev.matrix_world@v.co for v in mesh.vertices]
    finally: ev.to_mesh_clear()
for k in keys: k.value=0.
rest=evaluated()
morphs={}
for name in required:
    keys[name].value=1.
    moved=evaluated()
    morphs[name]={'moved_vertices':sum((a-b).length>1e-6 for a,b in zip(rest,moved)),
                  'max_displacement_m':max((a-b).length for a,b in zip(rest,moved))}
    keys[name].value=0.
# Small diagnostic pose (no changes saved). Ensure armature deforms vertices and keeps topology.
for name in ('upperArm.L','lowerArm.L','upperArm.R','lowerArm.R'):
    p=rig.pose.bones[name]
    p.rotation_mode='QUATERNION'
    p.rotation_quaternion=Quaternion(Vector((0,0,1)),math.radians(12 if name.endswith('.L') else -12))
posed=evaluated()
pose_moved=sum((a-b).length>1e-6 for a,b in zip(rest,posed))
finite=all(math.isfinite(x) for v in posed for x in v)
chains={label:sorted(b.name for b in bones if re.fullmatch(pattern,b.name)) for label,pattern in {
    'sleeves':r'Sleeve[LR][0-3]_[1-3]', 'hair':r'Hair(?:Outer|Inner)[LR][1-4]',
    'skirt':r'Skirt[0-9]+_[1-3]', 'tail':r'tail[1-4]'}.items()}
obj.data.calc_loop_triangles()
result=dict(source=source.name,vertices=len(obj.data.vertices),triangles=len(obj.data.loop_triangles),
    root=root,bones=len(bones),unweighted=unweighted,over_four_influences=over4,max_weight_error=error,
    morphs=morphs,pose_moved_vertices=pose_moved,pose_finite=finite,chain_bones=chains,
    materials=[m.name for m in obj.data.materials],
    embedded_images=[im.name for im in bpy.data.images if im.packed_file],actions=[a.name for a in bpy.data.actions])
report.write_text(json.dumps(result,indent=2),encoding='utf-8')
assert root==['hips'] and unweighted==over4==0 and error<1e-4
assert len(bones)==99 and [len(v) for v in chains.values()]==[24,16,15,4]
assert finite and pose_moved>0 and all(v['moved_vertices']>0 for v in morphs.values())
print('Full rig checks passed:',source.name)
