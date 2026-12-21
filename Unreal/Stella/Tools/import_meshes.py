"""Unreal Editor Python. Requires a validated FBX batch and SKEL_Stella."""
import unreal as u
import os,json
from pathlib import Path
root='/Game/Characters/Stella'
folder=Path(os.environ['STELLA_FBX'])
report=json.loads((folder/'audit.json').read_text(encoding='utf-8'))
names=['SK_Stella_Body']+[f'SK_Stella_Head_{i:02d}' for i in range(1,49)]
if set(report)!=set(names) or any('error' in report[n] or not (folder/(n+'.fbx')).is_file() for n in names):
    raise RuntimeError('Incomplete batch')
if any(report[n].get('neck',{}).get('status')!='passed' for n in names):
    raise RuntimeError('Missing neck validation. Run the current Blender batch tool first.')
skeleton=u.load_asset(root+'/SKEL_Stella')
if not skeleton: raise RuntimeError('Create SKEL_Stella from the body first')
for n in names:
    dest=root if n==names[0] else root+'/Heads'
    path=dest+'/'+n
    if not u.EditorAssetLibrary.does_asset_exist(path):
        task=u.AssetImportTask()
        options=u.FbxImportUI()
        options.set_editor_property('automated_import_should_detect_type',False)
        options.set_editor_property('mesh_type_to_import',u.FBXImportType.FBXIT_SKELETAL_MESH)
        for k,v in dict(import_mesh=True,import_as_skeletal=True,import_animations=False,import_materials=False,
                        import_textures=False,create_physics_asset=False,skeleton=skeleton).items():
            options.set_editor_property(k,v)
        data=options.get_editor_property('skeletal_mesh_import_data')
        data.set_editor_property('import_morph_targets',True)
        data.set_editor_property('normal_import_method',u.FBXNormalImportMethod.FBXNIM_IMPORT_NORMALS_AND_TANGENTS)
        for k,v in dict(filename=str(folder/(n+'.fbx')),destination_path=dest,destination_name=n,
                        options=options,automated=True,replace_existing=False,save=True).items():
            task.set_editor_property(k,v)
        u.AssetToolsHelpers.get_asset_tools().import_asset_tasks([task])
    mesh=u.load_asset(path)
    if not isinstance(mesh,u.SkeletalMesh) or mesh.get_editor_property('skeleton')!=skeleton:
        raise RuntimeError('Unexpected import name or skeleton at '+path)
    if report[n]['extra']: u.log_warning('Assign accessory physics to '+path)
