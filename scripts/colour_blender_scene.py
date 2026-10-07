import bpy, json, math
from pathlib import Path
from mathutils import Vector
ROOT=Path('/Users/drawlings-project-files/Documents/3d-fish');scene=bpy.context.scene
# Replace only this app's previous display residents; preserve other scene objects.
for obj in list(bpy.data.objects):
 if obj.name.startswith('Resident_'):bpy.data.objects.remove(obj,do_unlink=True)
samples=json.loads((ROOT/'output/blender-textures/samples.json').read_text())
positions=[(-5.3,0,1.6),(-2,1,2.5),(2.2,0,.8),(6,1,2.1),(-5,2,-1.0),(-.6,2,-.6),(4,1,-1.4),(6.4,2,3)]
for i,fish in enumerate(samples):
 source=bpy.data.objects['Fish_'+fish['type']];root=source.copy();root.name='Resident_'+fish['name'];root.hide_viewport=False;root.hide_render=False;root.parent=None;scene.collection.objects.link(root);root.location=positions[i];root.scale=((1.7 if fish['type']=='dolphin' else 1.6 if i==0 else 1.2),)*3
 if fish['type']!='jellyfish' and i%2:root.rotation_euler.z=math.pi
 im=bpy.data.images.load(str(ROOT/'output/blender-textures'/f"{fish['id']}.png"),check_existing=True);im.reload();im.pack();ma=bpy.data.materials.new('Artwork_'+fish['name']);ma.use_nodes=True;p=next(n for n in ma.node_tree.nodes if n.type=='BSDF_PRINCIPLED');p.inputs['Roughness'].default_value=.9;tex=ma.node_tree.nodes.new('ShaderNodeTexImage');tex.image=im;ma.node_tree.links.new(tex.outputs['Color'],p.inputs['Base Color'])
 for child in list(source.children):
  o=child.copy();o.name='Resident_'+fish['name']+'_'+child.name;o.parent=root;o.hide_render=False;o.hide_viewport=False;scene.collection.objects.link(o)
  if child.name.startswith(('Paint_','Mouth_')):o.data=child.data.copy();o.data.materials.clear();o.data.materials.append(ma)
 original=root.location.copy()
 for frame,dx,dz in [(1,0,0),(90,1.3,.3),(180,0,0)]:
  root.location=original+Vector((dx,0,dz));root.keyframe_insert('location',frame=frame)
 root.location=original
# Hide library models and the untouched startup cube in the final display; keep them editable.
for name in ['Fish_tropical','Fish_angel','Fish_puffer','Fish_dolphin','Fish_jellyfish']:
 root=bpy.data.objects[name];root.hide_render=True;root.hide_viewport=True
 for o in root.children:o.hide_render=True;o.hide_viewport=True
cube=bpy.data.objects.get('Cube')
if cube:cube.hide_render=True;cube.hide_viewport=True
scene.frame_start=1;scene.frame_end=180;scene.frame_set(1)
world=scene.world;world.use_nodes=True;next(n for n in world.node_tree.nodes if n.type=='BACKGROUND').inputs['Color'].default_value=(.007,.018,.085,1);next(n for n in world.node_tree.nodes if n.type=='BACKGROUND').inputs['Strength'].default_value=.65
# A lit, ready-to-edit camera view of the complete personalised aquarium.
cam=scene.camera;cam.location=(0,-23,2);cam.rotation_euler=(Vector((0,1,-.2))-cam.location).to_track_quat('-Z','Y').to_euler();cam.data.lens=36
# Retain the scene's configured view transform and look.
scene.view_settings.exposure=.1
scene.render.resolution_x=1600;scene.render.resolution_y=1000;scene.render.resolution_percentage=100;scene.cycles.samples=24
for area in bpy.context.screen.areas:
 if area.type=='VIEW_3D':
  space=area.spaces.active
  camera_view=next(i.identifier for i in space.region_3d.bl_rna.properties['view_perspective'].enum_items if i.identifier=='CAMERA')
  material_view=next(i.identifier for i in space.shading.bl_rna.properties['type'].enum_items if i.identifier=='MATERIAL')
  space.region_3d.view_perspective=camera_view;space.shading.type=material_view;space.overlay.show_overlays=False;area.spaces.active.shading.use_scene_world=True;area.spaces.active.shading.use_scene_lights=True
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'public/models/little-ocean.blend'))
print('COLOURED_BLEND_OK: eight unique packed artwork textures, personalised resident models, reef, camera, lighting and swimming keyframes. Original source models retained but hidden.')
