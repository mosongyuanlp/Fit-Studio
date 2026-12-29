"""Run from Blender in background factory mode with --python-exit-code 1.
Use the rigged export of the shipped Two_Characters example, with both actors.
"""
from pathlib import Path
import sys
import bpy

filepath = Path(sys.argv[sys.argv.index('--') + 1]).resolve()
if not bpy.app.background:
    raise RuntimeError('Run only in a new background Blender process')
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(filepath))
bpy.context.view_layer.update()
scene = bpy.context.scene
rigs = [obj for obj in scene.objects if obj.type == 'ARMATURE']
assert len(rigs) == 2, 'Expected two independent armatures'
heads = {
    key: next(obj for obj in scene.objects
              if obj.type == 'MESH' and obj.name.startswith(key + '_Head_'))
    for key in ['p1', 'p2']
}

def sample(key):
    mesh = heads[key].evaluated_get(bpy.context.evaluated_depsgraph_get())
    return (mesh.matrix_world @ mesh.data.vertices[30].co).copy()

checked = set()
for rig in rigs:
    bone = next(b for b in rig.pose.bones if b.name.endswith('_Neck'))
    key = bone.name.split('_')[0]
    other = 'p2' if key == 'p1' else 'p1'
    checked.add(key)
    initial, still = sample(key), sample(other)
    bone.rotation_mode = 'XYZ'
    bone.rotation_euler.x += 0.21
    bpy.context.view_layer.update()
    moved, drift = (sample(key) - initial).length, (sample(other) - still).length
    print(key, 'movement (m)', round(moved, 6), 'other drift (m)', drift)
    assert moved > 0.001 and drift < 0.00001
assert checked == {'p1', 'p2'}
print('PASS: two independent heads')
