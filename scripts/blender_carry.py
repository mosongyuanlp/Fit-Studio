"""Check Carry.fit.json in a fresh background Blender process. Rigged path first."""
import sys
from pathlib import Path

import bpy


if not bpy.app.background or '--' not in sys.argv:
    raise RuntimeError('See docs/TESTING.md for the background Blender command')
rigged, static = [Path(arg).resolve() for arg in sys.argv[sys.argv.index('--') + 1:]]


def load(path, rig_count):
    assert path.is_file() and path.suffix.lower() == '.glb'
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(path))
    bpy.context.view_layer.update()
    objects = bpy.context.scene.objects
    rigs = [obj for obj in objects if obj.type == 'ARMATURE']
    assert len(rigs) == rig_count
    case, = [obj for obj in objects if obj.get('object') == 'o1' and obj.get('kind') == 'case']
    meshes = [obj for obj in case.children_recursive if obj.type == 'MESH']
    assert meshes and all(obj.find_armature() is None for obj in meshes)
    return case, meshes, rigs


def world_vertices(meshes):
    return [obj.matrix_world @ v.co for obj in meshes for v in obj.data.vertices]


def distance(before, after):
    assert len(before) == len(after)
    return max((a - b).length for a, b in zip(before, after))


case, meshes, _ = load(static, 0)
assert not case.parent
baseline = world_vertices(meshes)
case, meshes, rigs = load(rigged, 2)
initial = world_vertices(meshes)
error = distance(baseline, initial)
assert error < 0.00001, error
print('Static vs rigged case, max difference (mm)', error * 1000)
for name, held in [('p2_Hand_R', False), ('p1_Hand_L', True)]:
    bone, = [b for obj in rigs for b in obj.pose.bones if b.name == name]
    bone.rotation_mode = 'XYZ'
    bone.rotation_euler.x += 0.32
    bpy.context.view_layer.update()
    moved = distance(initial, world_vertices(meshes))
    print(name, 'case movement (mm)', moved * 1000)
    assert (moved > 0.01 if held else moved < 0.00001), moved
print('PASS static placement, two armatures and case follows only p1_Hand_L')
