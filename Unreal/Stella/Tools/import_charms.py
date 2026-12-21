"""Create missing static mesh assets from the generated FBXs, preserving artist edits."""
import os
from pathlib import Path
import unreal as u
folder=Path(os.environ['STELLA_CHARM_FBX'])
dest='/Game/Characters/Stella/Charms'
for sign in range(12):
    for variant in range(3):
        name=f'SM_Stella_Charm_{sign:02d}_{variant}'
        path=dest+'/'+name
        if not u.EditorAssetLibrary.does_asset_exist(path):
            filename=folder/(name+'.fbx')
            if not filename.is_file(): raise RuntimeError(str(filename))
            task=u.AssetImportTask()
            options=u.FbxImportUI()
            for k,v in dict(automated_import_should_detect_type=False,mesh_type_to_import=u.FBXImportType.FBXIT_STATIC_MESH,
                            import_mesh=True,import_as_skeletal=False,import_animations=False,import_materials=True,import_textures=False).items():
                options.set_editor_property(k,v)
            options.static_mesh_import_data.set_editor_property('combine_meshes',True)
            options.static_mesh_import_data.set_editor_property('auto_generate_collision',False)
            for k,v in dict(filename=str(filename),destination_path=dest,destination_name=name,options=options,automated=True,replace_existing=False,save=True).items():
                task.set_editor_property(k,v)
            u.AssetToolsHelpers.get_asset_tools().import_asset_tasks([task])
        if not isinstance(u.load_asset(path),u.StaticMesh): raise RuntimeError(path)
