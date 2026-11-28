"""Render front and chase views of a GLB in a disposable Blender process.

blender -b -P scripts/safari/preview.py -- public/models/safari-car.glb /tmp/safari
"""
import sys
from pathlib import Path

import bpy
from mathutils import Vector

asset, prefix = sys.argv[sys.argv.index('--') + 1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(Path(asset).resolve()))
scene = bpy.context.scene
corners = [obj.matrix_world @ Vector(p) for obj in scene.objects if obj.type == 'MESH' for p in obj.bound_box]
lo = Vector(tuple(min(p[i] for p in corners) for i in range(3)))
hi = Vector(tuple(max(p[i] for p in corners) for i in range(3)))
target = (lo + hi) * .5
span = max(hi - lo)
world = bpy.data.worlds.new('Studio')
scene.world = world
world.use_nodes = True
world.node_tree.nodes['Background'].inputs[0].default_value = (.49,.55,.53,1)
world.node_tree.nodes['Background'].inputs[1].default_value = .65
bpy.ops.mesh.primitive_plane_add(size=200, location=(0,0,lo.z-.003))
mat = bpy.data.materials.new('Studio floor')
mat.diffuse_color = (.15,.19,.18,1)
bpy.context.object.data.materials.append(mat)
def area(loc, power, size):
    bpy.ops.object.light_add(type='AREA', location=target+Vector(loc))
    light = bpy.context.object
    light.rotation_euler = (target-light.location).to_track_quat('-Z','Y').to_euler()
    light.data.energy = power
    light.data.shape = 'DISK'
    light.data.size = size
area((3,2,5),400,4)
area((-4,-2,4),450,4)
area((1,-4,3),180,3)
scene.render.engine = 'CYCLES'
scene.cycles.samples = 10
scene.cycles.use_denoising = True
scene.render.resolution_x = 740
scene.render.resolution_y = 620
scene.render.resolution_percentage = 100
bpy.ops.object.camera_add()
camera = bpy.context.object
scene.camera = camera
camera.data.type = 'ORTHO'
camera.data.ortho_scale = span*1.34
for suffix, direction in [('front',(3,4,1.95)),('rear',(2.6,-4,2.4))]:
    camera.location = target + Vector(direction).normalized()*span*3
    camera.rotation_euler = (target-camera.location).to_track_quat('-Z','Y').to_euler()
    scene.render.filepath = str(Path(prefix + '-' + suffix + '.png').resolve())
    bpy.ops.render.render(write_still=True)
