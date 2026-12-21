"""Blender batch conversion. Run with --background --factory-startup --python-exit-code 1."""
import bpy, sys, json, zipfile, tempfile, shutil
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from mathutils import Vector
from neck import boundaries, compare, find_ring
src,dst=map(lambda arg:Path(arg).resolve(),sys.argv[sys.argv.index('--')+1:])
dst.mkdir(parents=True,exist_ok=True)
anchor_file=src/'neck-anchor.json'
anchor=Vector(json.loads(anchor_file.read_text())) if anchor_file.exists() else None
def load(path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    if path.suffix.lower() in ('.glb','.vrm'):
        # VRM is a GLB container. Only glTF skin and shape keys are wanted here.
        with tempfile.TemporaryDirectory() as tmp:
            glb=Path(tmp)/'input.glb'
            shutil.copyfile(path,glb)
            bpy.ops.import_scene.gltf(filepath=str(glb),bone_heuristic='BLENDER',disable_bone_shape=True)
    elif path.suffix.lower()=='.fbx' and not zipfile.is_zipfile(path):
        bpy.ops.import_scene.fbx(filepath=str(path))
    else: raise ValueError('Expected an unpacked FBX, VRM or GLB')
    objects=list(bpy.context.scene.objects)
    rigs=[obj for obj in objects if obj.type=='ARMATURE']
    meshes=[obj for obj in objects if obj.type=='MESH']
    if len(rigs)!=1 or not meshes or any(obj.find_armature()!=rigs[0] for obj in meshes):
        raise ValueError('Expected one armature and only bound mesh parts')
    rig=rigs[0]
    bones={b.name:(b.parent.name if b.parent else None,tuple(x for row in b.matrix_local for x in row)) for b in rig.data.bones}
    if sum(parent is None for parent,_ in bones.values())!=1: raise ValueError('Expected a single root')
    for obj in meshes:
        groups={g.index for g in obj.vertex_groups if g.name in bones}
        if any(not any(g.group in groups and g.weight>0 for g in v.groups) for v in obj.data.vertices):
            raise ValueError('Unweighted vertices in '+obj.name)
    keys=sorted({k.name for obj in meshes if obj.data.shape_keys for k in list(obj.data.shape_keys.key_blocks)[1:]})
    return bones,keys,boundaries(meshes,rig)
def convert(path,name,base,ring):
    bones,keys,loops=load(path)
    if base:
        for bone,(parent,matrix) in base.items():
            if bone not in bones or bones[bone][0]!=parent or max(abs(x-y) for x,y in zip(matrix,bones[bone][1]))>1e-4:
                raise ValueError('Missing or mismatched rest bone '+bone)
        if not keys: raise ValueError('Missing facial shape keys')
        audit=compare(ring,loops)
    else:
        ring=find_ring(loops,anchor)
        audit=compare(ring,[ring])
    target=dst/(name+'.fbx')
    if target.exists(): raise ValueError('Output exists, select a fresh destination')
    ok=bpy.ops.export_scene.fbx(filepath=str(target),object_types={'ARMATURE','MESH'},add_leaf_bones=False,
        use_mesh_modifiers=False,use_armature_deform_only=False,bake_anim=False,apply_unit_scale=True,
        axis_forward='-Y',axis_up='Z',use_tspace=True)
    if 'FINISHED' not in ok: raise ValueError('FBX export failed')
    return bones,ring,{'neck':audit,'source':path.name,'extra':sorted(set(bones)-set(base or bones)),'morphs':keys}
base=ring=None
report={}
for i in range(49):
    name='SK_Stella_Body' if not i else f'SK_Stella_Head_{i:02d}'
    try:
        matches=[p for p in src.glob(name+'.*') if p.suffix.lower() in ('.glb','.vrm','.fbx')]
        if len(matches)!=1: raise ValueError('Missing or ambiguous source')
        if i and not base: raise ValueError('Body validation failed')
        bones,ring,report[name]=convert(matches[0],name,base,ring)
        if not i: base=bones
    except Exception as e: report[name]={'error':str(e)}
(dst/'audit.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
if any('error' in entry for entry in report.values()): raise RuntimeError('See audit.json, batch is incomplete')
