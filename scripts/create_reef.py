import bpy, math, random
from pathlib import Path
from mathutils import Vector
ROOT=Path('/Users/ruben.casas@postman.com/Documents/3d-fish');random.seed(42)
scene=bpy.context.scene
previous=bpy.data.objects.get('LittleOcean_Reef')
if previous:
 for obj in list(previous.children):bpy.data.objects.remove(obj,do_unlink=True)
 bpy.data.objects.remove(previous,do_unlink=True)
reef=bpy.data.objects.new('LittleOcean_Reef',None);scene.collection.objects.link(reef)
def material(name,color):
 m=bpy.data.materials.new(name);m.diffuse_color=(*color,1);m.use_nodes=True;p=m.node_tree.nodes.get('Principled BSDF');p.inputs['Base Color'].default_value=(*color,1);p.inputs['Roughness'].default_value=.9;return m
sand=material('GoldenSand',(.57,.41,.23));rock=material('ReefRock',(.15,.28,.3));pink=material('RoseCoral',(.93,.24,.51));purple=material('LilacCoral',(.52,.32,.78));yellow=material('LemonCoral',(.98,.72,.22));orange=material('FireCoral',(.95,.3,.16));mint=material('MintCoral',(.24,.76,.64));green=material('SeaGrass',(.16,.48,.25))
def orb(name,p,scale,mat):
 bpy.ops.mesh.primitive_uv_sphere_add(segments=16,ring_count=10,location=p);o=bpy.context.object;o.name=name;o.scale=scale;o.parent=reef;o.data.materials.append(mat)
 for f in o.data.polygons:f.use_smooth=True
 return o

def tube(name,points,radius,mat):
 c=bpy.data.curves.new(name,'CURVE');c.dimensions='3D';c.resolution_u=5;c.bevel_depth=radius;c.bevel_resolution=2;s=c.splines.new('BEZIER');s.bezier_points.add(len(points)-1)
 for b,p in zip(s.bezier_points,points):b.co=p;b.handle_left_type='AUTO';b.handle_right_type='AUTO'
 o=bpy.data.objects.new(name,c);scene.collection.objects.link(o);o.parent=reef;o.data.materials.append(mat);return o

def branching(start,direction,length,radius,level,mat):
 a=Vector(start);d=Vector(direction).normalized();b=a+d*length;mid=a+d*length*.5+Vector((random.uniform(-.13,.13),random.uniform(-.13,.13),0));tube('BranchCoral',[a,mid,b],radius,mat)
 orb('CoralTip',b,(radius*1.1,)*3,mat)
 if level:
  for sign in [-1,1]:branching(b,(sign*random.uniform(.4,.85),random.uniform(-.32,.32),random.uniform(.45,.9)),length*.63,radius*.67,level-1,mat)

# Rolling sand, open in the middle for swimming fish.
verts=[];faces=[];nx,ny=100,55
for j in range(ny+1):
 for i in range(nx+1):
  x=-23+46*i/nx;y=-12+30*j/ny;z=-4.6+.16*math.sin(x*.34+y*.2)+.08*math.sin(y*.8+x*.15);verts.append((x,y,z))
for j in range(ny):
 for i in range(nx):a=j*(nx+1)+i;faces.append((a,a+1,a+nx+2,a+nx+1))
mesh=bpy.data.meshes.new('SandDunes');mesh.from_pydata(verts,[],faces);mesh.update();o=bpy.data.objects.new('SandDunes',mesh);scene.collection.objects.link(o);o.parent=reef;o.data.materials.append(sand)
for f in mesh.polygons:f.use_smooth=True
for x,y,scale in [(-10,3,1.4),(-8,5,.9),(-12,6,1.6),(9,3,1.6),(11,5,1.4),(7,6,.9),(-6,8,.7),(5,9,.7)]:
 orb('ReefBoulder',(x,y,-4.15),(scale,scale*.78,scale*.65),rock)
 for k in range(5):
  px=x+random.uniform(-.9,.9);py=y+random.uniform(-.6,.6);branching((px,py,-3.8),(random.uniform(-.2,.2),0,1),random.uniform(.65,1.2)*scale,.065*scale,2,[pink,purple,orange][k%3])
 # Anemone garden: thick soft arms with luminous tips.
 ax=x+.6
 for k in range(15):
  ang=k*2.4;dx=math.cos(ang)*random.uniform(.15,.6);dy=math.sin(ang)*.5;h=random.uniform(.35,.85)
  tube('Anemone',[(ax+dx,py+dy,-3.9),(ax+dx*.9,py+dy,-3.9+h*.6),(ax+dx*1.6,py+dy*1.3,-3.9+h)],.055,yellow if x<0 else mint)
 # Folded plate corals.
 for k in range(4):
  plate=orb('PlateCoral',(x-.5+k*.14,y-.7,-3.9+k*.3),(scale*.65,scale*.58,.14),purple if x<0 else pink);plate.rotation_euler.y=.12
for x in [-12,-10,-7,7,10,12]:
 for k in range(9):
  base=x+random.uniform(-.6,.6);depth=random.uniform(2,7);height=random.uniform(1.4,3.2);bend=random.uniform(-.6,.6);vs=[]
  for j in range(13):
   t=j/12;cx=base+bend*t+math.sin(t*3.5+k)*.1;w=.08*(1-t)**.6
   vs.extend([(cx-w,depth+math.sin(t*3)*.1,-4.4+height*t),(cx+w,depth+math.sin(t*3)*.1,-4.4+height*t)])
  fs=[(j*2,j*2+1,j*2+3,j*2+2) for j in range(12)];m=bpy.data.meshes.new('KelpBlade');m.from_pydata(vs,[],fs);m.update();o=bpy.data.objects.new('KelpBlade',m);scene.collection.objects.link(o);o.parent=reef;o.data.materials.append(green)
# A few small pebbles and shells across the foreground.
for k in range(36):
 x=random.uniform(-13,13);y=random.uniform(-2,9);s=random.uniform(.05,.18);orb('Pebble',(x,y,-4.4),(s*1.4,s,s*.5),rock)
for x,y,ma in [(-4,-1,purple),(5,0,yellow),(-7,0,pink)]:
 for k in range(9):
  a=(k-4)*.16;tube('ShellRidge',[(x+math.sin(a)*.1,y-.3,-4.35),(x+math.sin(a)*.65,y,-4.04),(x+math.sin(a)*.8,y+.5,-4.32)],.07,ma)
# Export only the reef, converting curves to mesh and joining by material for fast rendering.
bpy.ops.object.select_all(action='DESELECT')
for o in list(reef.children):o.select_set(True)
bpy.context.view_layer.objects.active=reef.children[0]
bpy.ops.object.convert(target='MESH')
children=list(reef.children)
for ma in [sand,rock,pink,purple,yellow,orange,mint,green]:
 children=list(reef.children)
 group=[o for o in children if o.type=='MESH' and o.data.materials and o.data.materials[0]==ma]
 if not group:continue
 bpy.ops.object.select_all(action='DESELECT')
 for o in group:o.select_set(True)
 bpy.context.view_layer.objects.active=group[0];bpy.ops.object.join();group[0].name='Environment_'+ma.name
bpy.ops.object.select_all(action='DESELECT');reef.select_set(True)
for o in reef.children:o.select_set(True)
bpy.ops.export_scene.gltf(filepath=str(ROOT/'public/models/reef.glb'),export_format='GLB',use_selection=True,export_yup=True,export_apply=True)
# Save a useful, lit source scene for editing in Blender.
scene.world=bpy.data.worlds.new('DeepBlueWater');scene.world.color=(.02,.045,.13)
bpy.ops.object.camera_add(location=(0,-23,2));cam=bpy.context.object;cam.name='AquariumCamera';cam.rotation_euler=(Vector((0,1,-.3))-cam.location).to_track_quat('-Z','Y').to_euler();cam.data.lens=37;scene.camera=cam
for p,energy,color,size in [((0,-5,8),1800,(.6,.87,1),12),((-8,-3,3),800,(.35,1,.85),8),((8,2,4),1500,(1,.56,.7),8)]:
 bpy.ops.object.light_add(type='AREA',location=p);l=bpy.context.object;l.data.energy=energy;l.data.color=color;l.data.shape='DISK';l.data.size=size;l.rotation_euler=(Vector((0,2,-2))-l.location).to_track_quat('-Z','Y').to_euler()
scene.render.engine='CYCLES';scene.cycles.samples=32;scene.render.resolution_x=1600;scene.render.resolution_y=1000;scene.render.resolution_percentage=100
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'public/models/little-ocean.blend'))
print('REEF_EXPORT_OK: reef.glb + little-ocean.blend. Original Blender scene preserved.')
