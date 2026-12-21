"""Run with blender -b --factory-startup --python-exit-code 1 -P Tests/blender_neck.py"""
import bpy, sys
from pathlib import Path
from mathutils import Vector
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'Tools'))
from neck import boundaries, compare, find_ring

def sample(z, change=''):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.object.armature_add()
    rig=bpy.context.object
    rig.data.bones[0].name='neck'
    bpy.ops.object.mode_set(mode='EDIT')
    skull=rig.data.edit_bones.new('head')
    skull.head=(0,0,1)
    skull.tail=(0,0,2)
    skull.parent=rig.data.edit_bones['neck']
    bpy.ops.object.mode_set(mode='OBJECT')
    bpy.ops.mesh.primitive_cylinder_add(vertices=16,radius=.06,depth=.1,location=(0,0,z),end_fill_type='NOTHING')
    obj=bpy.context.object
    mesh=obj.data
    for p in mesh.polygons:
        p.use_smooth=True
    group=obj.vertex_groups.new(name='neck')
    group.add(list(range(len(mesh.vertices))),1.,'REPLACE')
    bpy.context.view_layer.update()
    v=next(v for v in mesh.vertices if abs((obj.matrix_world @ v.co).z)<1e-5)
    if change=='weight':
        obj.vertex_groups.new(name='head').add([v.index],.5,'REPLACE')
    if change=='position': v.co.x+=.002
    if change=='normal':
        mesh.normals_split_custom_set_from_vertices([(0,0,1)]*len(mesh.vertices))
    if change=='morph':
        obj.shape_key_add(name='Basis')
        obj.shape_key_add(name='Blink').data[v.index].co.y+=.001
    mesh.update()
    return boundaries([obj],rig)

body=find_ring(sample(-.05),Vector((0,.06,0)))
assert compare(body,sample(.05))['vertices']==16
for defect, expected in [('weight','weight'),('position','position'),('normal','normal'),('morph','Blink')]:
    try: compare(body,sample(.05,defect))
    except ValueError as e:
        print('Rejected:',e)
        assert expected in str(e) or (defect=='position' and 'candidate' in str(e))
    else: raise AssertionError(defect)
print('Blender seam checks passed')
