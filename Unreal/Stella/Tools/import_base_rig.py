"""Import the supplied complete Stella rig for preview, preserving existing UE assets."""
import os
from pathlib import Path
import unreal as u

root='/Game/Characters/Stella'
name='SK_Stella_Rigged'
path=root+'/'+name
skeleton_path=root+'/SKEL_Stella'
editor=u.EditorAssetLibrary
if not editor.does_asset_exist(path):
    fbx=Path(os.environ['STELLA_RIGGED_FBX'])
    if not fbx.is_file(): raise RuntimeError(str(fbx))
    skeleton=u.load_asset(skeleton_path) if editor.does_asset_exist(skeleton_path) else None
    if skeleton is not None and not isinstance(skeleton,u.Skeleton):
        raise RuntimeError('SKEL_Stella is not a Skeleton')
    options=u.FbxImportUI()
    for k,v in dict(automated_import_should_detect_type=False,mesh_type_to_import=u.FBXImportType.FBXIT_SKELETAL_MESH,
                    import_mesh=True,import_as_skeletal=True,import_animations=False,
                    import_materials=True,import_textures=True,create_physics_asset=True,
                    skeleton=skeleton).items():
        options.set_editor_property(k,v)
    data=options.get_editor_property('skeletal_mesh_import_data')
    data.set_editor_property('import_morph_targets',True)
    data.set_editor_property('normal_import_method',u.FBXNormalImportMethod.FBXNIM_IMPORT_NORMALS_AND_TANGENTS)
    task=u.AssetImportTask()
    for k,v in dict(filename=str(fbx),destination_path=root,destination_name=name,options=options,
                    automated=True,replace_existing=False,save=True).items():
        task.set_editor_property(k,v)
    u.AssetToolsHelpers.get_asset_tools().import_asset_tasks([task])
mesh=u.load_asset(path)
if not isinstance(mesh,u.SkeletalMesh): raise RuntimeError('Full rig import did not produce '+path)
actual=mesh.get_editor_property('skeleton')
if not isinstance(actual,u.Skeleton): raise RuntimeError('Full rig has no skeleton')
if editor.does_asset_exist(skeleton_path):
    if actual != u.load_asset(skeleton_path): raise RuntimeError('Different skeleton; inspect existing assets before renaming')
else:
    if not editor.rename_asset(actual.get_path_name(),skeleton_path):
        raise RuntimeError('Could not name the newly imported skeleton')
    editor.save_loaded_asset(mesh,False)
u.log('Stella base imported. Verify morphs, texture slots and physics in the editor before enabling modular mode.')
