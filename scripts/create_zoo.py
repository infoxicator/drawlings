"""Build the editable zoo gallery and game GLBs. Pass --render for studio portraits."""
import bpy,json,sys
from pathlib import Path
from mathutils import Vector
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts/zoo'))
from sculpt_animals import PaperAnimal, bake_contact_shading
DATA=json.loads((ROOT/'scripts/zoo/geometry.json').read_text())
DEFS=json.loads((ROOT/'src/zoo-definitions.json').read_text())
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
scene=bpy.context.scene
materials={}
def material(name,color):
 key=name+color
 if key in materials:return materials[key]
 values=[int(color[i:i+2],16)/255 for i in (1,3,5)]
 linear=[v/12.92 if v<.04045 else ((v+.055)/1.055)**2.4 for v in values]
 m=bpy.data.materials.new(name);m.diffuse_color=(*linear,1);m.use_nodes=True
 bsdf=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED');bsdf.inputs['Base Color'].default_value=(*linear,1);bsdf.inputs['Roughness'].default_value=.66
 materials[key]=m;return m

# Rebuild the editable gallery, limiting standalone exports to the selected species.
only=sys.argv[sys.argv.index('--only')+1] if '--only' in sys.argv else None
roots={}
for kind,definition in DEFS.items():
 root=bpy.data.objects.new('Animal_'+kind,None)
 scene.collection.objects.link(root)
 roots[kind]=root
 PaperAnimal(root,kind,definition,DATA[kind]).build()
 bake_contact_shading(root)
 bpy.ops.object.select_all(action='DESELECT');root.select_set(True)
 for o in root.children_recursive:o.select_set(True)
 bpy.context.view_layer.objects.active=root
 if not only or only==kind:bpy.ops.export_scene.gltf(filepath=str(ROOT/'public/models'/f'{kind}.glb'),use_selection=True,export_format='GLB',export_extras=True,export_vertex_color='ACTIVE')
 # Show the game stance in the editable gallery and studio portraits.
 for obj in root.children_recursive:
  keys=getattr(obj.data,'shape_keys',None) if obj.type=='MESH' else None
  if keys and 'WalkingStance' in keys.key_blocks:keys.key_blocks['WalkingStance'].value=1
 for o in [root,*root.children_recursive]:o.hide_render=True
 print('Exported',kind,flush=True)
# Studio lighting makes curvature and the actual model silhouette easy to review.
bpy.ops.mesh.primitive_plane_add(size=200);floor=bpy.context.object;floor.name='Studio floor';floor.location.z=.045;floor.data.materials.append(material('Warm studio','#f1ecdf'))
scene.world.color=(.7,.7,.7);scene.world.use_nodes=True
background=next(n for n in scene.world.node_tree.nodes if n.type=='BACKGROUND');background.inputs['Color'].default_value=(.78,.84,.9,1);background.inputs['Strength'].default_value=.38
for name,loc,power,size in [('Key',(-3,-4,7),460,4),('Fill',(4,-2,4),155,4),('Rim',(1,4,6),470,3)]:
 bpy.ops.object.light_add(type='AREA',location=loc);light=bpy.context.object;light.name=name;light.data.energy=power;light.data.shape='DISK';light.data.size=size;light.rotation_euler=(Vector((0,0,1))-light.location).to_track_quat('-Z','Y').to_euler()
bpy.ops.object.camera_add(location=(3.5,-7.5,3.3));camera=bpy.context.object;camera.name='Animal review camera';camera.rotation_euler=(Vector((0,0,1))-camera.location).to_track_quat('-Z','Y').to_euler();camera.data.type='ORTHO';camera.data.ortho_scale=3.85;scene.camera=camera
scene.render.engine='CYCLES';scene.cycles.samples=12;scene.cycles.use_denoising=True;scene.render.resolution_x=760;scene.render.resolution_y=600;scene.render.resolution_percentage=100
scene.view_settings.view_transform='AgX'
if '--render' in sys.argv:
 for kind,root in roots.items():
  if only and kind!=only:continue
  for o in [root,*root.children_recursive]:o.hide_render=False
  camera.location=(3.0,-5.0,5.0) if kind in ('eagle','butterfly') else (3.5,-7.5,3.3);camera.rotation_euler=(Vector((0,0,1))-camera.location).to_track_quat('-Z','Y').to_euler();scene.render.filepath=str(ROOT/'output/zoo-review'/f'{kind}.png');bpy.ops.render.render(write_still=True)
  for o in [root,*root.children_recursive]:o.hide_render=True
# Save a gallery of editable models, and include the meadow as a hidden collection.
for i,(kind,root) in enumerate(roots.items()):
 for o in [root,*root.children_recursive]:o.hide_render=False
 root.location=(i%4*4-6,i//4*4,0)
bpy.ops.import_scene.gltf(filepath=str(ROOT/'public/models/zoo-habitat.glb'))
for o in bpy.context.selected_objects:o.hide_render=True;o.hide_set(True)
camera.location=(4,-16,11);camera.rotation_euler=(Vector((0,2,1))-camera.location).to_track_quat('-Z','Y').to_euler();camera.data.ortho_scale=18
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'public/models/little-zoo.blend'),compress=True)
print('Reference-based zoo exported and editable Blender gallery saved.',flush=True)
