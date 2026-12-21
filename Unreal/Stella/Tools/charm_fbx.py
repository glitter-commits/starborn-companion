"""Convert generated GLBs into single static-mesh FBXs in a new folder."""
import bpy,sys
from pathlib import Path
src,dst=map(Path,sys.argv[sys.argv.index('--')+1:])
dst.mkdir(parents=True,exist_ok=True)
for sign in range(12):
    for variant in range(3):
        name=f'SM_Stella_Charm_{sign:02d}_{variant}'
        target=dst/(name+'.fbx')
        if target.exists(): raise RuntimeError(f'Already exists: {target}')
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.ops.import_scene.gltf(filepath=str((src/(name+'.glb')).resolve()))
        parts=[o for o in bpy.context.scene.objects if o.type=='MESH']
        if not parts: raise RuntimeError(name)
        bpy.ops.object.select_all(action='DESELECT')
        for obj in parts:
            world=obj.matrix_world.copy()
            obj.parent=None
            obj.matrix_world=world
            obj.select_set(True)
        bpy.context.view_layer.objects.active=parts[0]
        bpy.ops.object.join()
        obj=bpy.context.object
        obj.name=name
        bpy.ops.object.transform_apply(location=False,rotation=True,scale=True)
        bpy.context.scene.cursor.location=(0,0,0)
        bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
        bpy.ops.export_scene.fbx(filepath=str(target.resolve()),use_selection=True,object_types={'MESH'},
            axis_forward='-Y',axis_up='Z',use_tspace=True,bake_anim=False)
