import bpy
from pathlib import Path
scene=bpy.context.scene;root=Path('/Users/drawlings-project-files/Documents/3d-fish')
old_samples=scene.cycles.samples;old_percentage=scene.render.resolution_percentage
scene.cycles.samples=12;scene.cycles.use_denoising=True;scene.render.resolution_percentage=60;scene.render.image_settings.file_format=next(i.identifier for i in scene.render.image_settings.bl_rna.properties['file_format'].enum_items if i.identifier=='PNG');scene.render.filepath=str(root/'output/verification/blender-aquarium.png')
bpy.ops.render.render(write_still=True)
scene.cycles.samples=old_samples;scene.render.resolution_percentage=old_percentage
print('BLENDER_RENDER_OK:',scene.render.filepath,'packed artwork images:',sum(bool(i.packed_file) for i in bpy.data.images),'residents:',sum(o.name.startswith('Resident_') and o.type=='EMPTY' for o in scene.objects))
