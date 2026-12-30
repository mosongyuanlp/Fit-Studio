"""Check the rigged Staging.fit.json export with Blender in background mode."""
import sys
from pathlib import Path

import bpy


if not bpy.app.background or '--' not in sys.argv:
    raise RuntimeError('See docs/TESTING.md for the background Blender command')
source = Path(sys.argv[sys.argv.index('--') + 1]).resolve()
if source.suffix.lower() != '.glb' or not source.is_file():
    raise RuntimeError('Expected the rigged staging GLB')

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(source))
bpy.context.view_layer.update()
scene = bpy.context.scene
rigs = [o for o in scene.objects if o.type == 'ARMATURE']
assert len(rigs) == 2
props = [o for o in scene.objects if o.get('object') in ('o1', 'o2')]
assert len(props) == 2 and {o.get('kind') for o in props} == {'case', 'bench'}
assert any(o.name == 'Ground' for o in scene.objects)

for prop in props:
    meshes = [o for o in prop.children_recursive if o.type == 'MESH']
    assert meshes and not prop.parent
    assert all(o.find_armature() is None for o in meshes)
    # Blender is Z up and works in metres. Tolerate one millimetre of error.
    low = min((o.matrix_world @ v.co).z for o in meshes for v in o.data.vertices)
    assert abs(low) < .001, (prop.name, low)
    print('PROP', prop.name, prop.get('kind'), tuple(prop.matrix_world.translation))

before = [p.matrix_world.copy() for p in props]
for rig in rigs:
    bone = next(b for b in rig.pose.bones if b.name.endswith('Elbow_L'))
    bone.rotation_mode = 'XYZ'
    bone.rotation_euler.x += .2
    rig.location[0] += .5
bpy.context.view_layer.update()
assert before == [p.matrix_world for p in props]
print('PASS 2 armatures, independent grounded bench and case, floor')
