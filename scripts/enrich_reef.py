import bpy, math, random
from pathlib import Path
ROOT=Path('/Users/ruben.casas@postman.com/Documents/3d-fish');random.seed(19);reef=bpy.data.objects['LittleOcean_Reef']
def mat(name,color):
 m=bpy.data.materials.new(name);m.diffuse_color=(*color,1);m.use_nodes=True;p=m.node_tree.nodes.get('Principled BSDF');p.inputs['Base Color'].default_value=(*color,1);p.inputs['Roughness'].default_value=.78;return m
pink=mat('BloomPink',(.95,.16,.47));lilac=mat('BloomLavender',(.65,.34,.86));lime=mat('BloomLime',(.68,.78,.15));cream=mat('BloomPeach',(.96,.54,.3));mint=mat('BloomMint',(.19,.84,.62))
def orb(loc,size,ma):
 bpy.ops.mesh.primitive_uv_sphere_add(segments=12,ring_count=8,location=loc);o=bpy.context.object;o.name='CoralBloom';o.parent=reef;o.scale=size;o.data.materials.append(ma)
 for p in o.data.polygons:p.use_smooth=True
for x,y,size,ma in [(-9,1.8,.9,lime),(-6.7,4,.7,lilac),(8.5,1.8,1.1,lilac),(11,2.5,.95,pink),(6.7,5,.75,cream),(-11.5,4,1.2,mint)]:
 for k in range(85):
  a=random.random()*2*math.pi;r=size*math.sqrt(random.random());height=math.sqrt(max(.01,size*size-r*r))*.72;s=random.uniform(.11,.19)
  orb((x+math.cos(a)*r,y+math.sin(a)*r,-3.85+height),(s,s,s*1.35),ma)
 # A thick, organic base supports the colony.
 orb((x,y,-4.03),(size*.83,size*.8,.34),ma)
# Hollow sponge tubes, with a visible inner wall at their open tips.
for x,y,ma in [(-10.5,1,lilac),(9.7,2.8,pink),(7.1,4.4,mint)]:
 for k in range(5):
  radius=random.uniform(.12,.19);height=random.uniform(.6,1.2);px=x+(k-2)*.26;py=y+random.uniform(-.25,.25);vs=[];fs=[];n=20
  for row in range(4):
   rad=radius if row<2 else radius*.68;z=-3.95+(height if row in [1,2] else .1)
   for j in range(n):a=j*2*math.pi/n;vs.append((px+rad*math.cos(a),py+rad*math.sin(a),z))
  for row in range(3):
   for j in range(n):a=row*n+j;b=row*n+(j+1)%n;fs.append((a,b,b+n,a+n))
  mesh=bpy.data.meshes.new('SpongeTube');mesh.from_pydata(vs,[],fs);mesh.update();o=bpy.data.objects.new('SpongeTube',mesh);bpy.context.scene.collection.objects.link(o);o.parent=reef;o.data.materials.append(ma)
  for p in mesh.polygons:p.use_smooth=True
for ma in [pink,lilac,lime,cream,mint]:
 group=[o for o in list(reef.children) if o.type=='MESH' and o.data.materials and o.data.materials[0]==ma]
 if not group:continue
 bpy.ops.object.select_all(action='DESELECT')
 for o in group:o.select_set(True)
 bpy.context.view_layer.objects.active=group[0];bpy.ops.object.join();group[0].name='Environment_'+ma.name
bpy.ops.object.select_all(action='DESELECT');reef.select_set(True)
for o in reef.children:o.select_set(True)
bpy.ops.export_scene.gltf(filepath=str(ROOT/'public/models/reef.glb'),export_format='GLB',use_selection=True,export_yup=True,export_apply=True)
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'public/models/little-ocean.blend'))
print('LUSH_REEF_OK: rounded coral colonies, open sponge tubes, layered coral, kelp, shells and sand.')
