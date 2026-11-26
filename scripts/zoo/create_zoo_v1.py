"""Rebuild the zoo's original Blender models, paper projections and habitat."""
import bpy, math, random, json
from pathlib import Path
from mathutils import Vector
ROOT=Path(__file__).resolve().parents[1]
random.seed(22)
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
M={}
def mat(name,col):
 if name in M:return M[name]
 m=bpy.data.materials.new(name);m.diffuse_color=(*col,1);m.use_nodes=True
 p=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED');p.inputs['Base Color'].default_value=(*col,1);p.inputs['Roughness'].default_value=.85;M[name]=m;return m
paper=mat('Warm paper',(.92,.86,.7));dark=mat('Eyes and hooves',(.055,.075,.06))
roots={};parts=[]
def ell(name,p,s,m=paper):
 bpy.ops.mesh.primitive_uv_sphere_add(segments=16,ring_count=10,location=p);o=bpy.context.object;o.name=name;o.scale=s;o.data.materials.append(m)
 bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
 for f in o.data.polygons:f.use_smooth=True
 if root:o.parent=root
 parts.append(o);return o
def bone(name,a,b,r,m=paper,r2=None):
 d=Vector(b)-Vector(a);bpy.ops.mesh.primitive_cone_add(vertices=12,radius1=r,radius2=r if r2 is None else r2,depth=d.length,location=(Vector(a)+Vector(b))/2);o=bpy.context.object;o.name=name;o.rotation_euler=d.to_track_quat('Z','Y').to_euler();o.data.materials.append(m)
 if root:o.parent=root
 parts.append(o);return o
def hull(points):
 p=sorted(set(points))
 def cross(a,b,c):return (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
 lo=[];hi=[]
 for a in p:
  while len(lo)>1 and cross(lo[-2],lo[-1],a)<=0:lo.pop()
  lo.append(a)
 for a in reversed(p):
  while len(hi)>1 and cross(hi[-2],hi[-1],a)<=0:hi.pop()
  hi.append(a)
 return lo[:-1]+hi[:-1]
def export(root,path):
 bpy.ops.object.select_all(action='DESELECT');root.select_set(True)
 for o in root.children_recursive:o.select_set(True)
 bpy.context.view_layer.objects.active=root
 bpy.ops.export_scene.gltf(filepath=str(path),use_selection=True,export_format='GLB')
defs={}
for idx,kind in enumerate(['zebra','lion','pangolin','elephant','buffalo','rhino','butterfly','eagle']):
 root=bpy.data.objects.new('Animal_'+kind,None);bpy.context.collection.objects.link(root);roots[kind]=root;parts=[]
 flying=kind in ['eagle','butterfly'];big=kind in ['elephant','rhino','buffalo']
 if not flying:
  ell('Paint_Body',(0,0,1),(.72,.32 if not big else .43,.38 if not big else .48))
  for x in [-.48,.48]:
   for y in [-.23,.23]:
    bone('Leg', (x,y,.13),(x,y,.87),.10 if not big else .16)
    ell('Hoof',(x+.025,y,.11),(.13,.12,.1),dark if kind in ['zebra','buffalo'] else paper)
  ell('Paint_Neck',(.58,0,1.2),(.26,.28,.42))
  ell('Paint_Head',(.87,0,1.47),(.32,.27,.29))
  ell('Paint_Muzzle',(1.08,0,1.33),(.23,.22,.17))
  for y in [-.21,.21]:
   ell('Eye',(1.01,y,1.55),(.045,.045,.05),dark)
   ell('Paint_Ear',(.76,y*1.35,1.72),(.10,.075,.19))
  bone('Paint_Tail',(-.65,0,1.1),(-1.03,0,.75),.045,r2=.02)
  if kind=='zebra':
   for x in [-.5,-.3,-.1,.1,.3,.5]:
    o=ell('Stripe',(x,0,1.03),(.055,.326,.375),dark)
   bone('Mane',(.46,0,1.22),(.65,0,1.72),.09,dark)
  if kind=='lion':
   mane=mat('Golden mane',(.46,.22,.075))
   for j in range(12):
    a=j*math.tau/12;ell('Mane',(.67,math.sin(a)*.32,1.44+math.cos(a)*.34),(.23,.16,.18),mane)
   ell('Tail tuft',(-1.03,0,.75),(.12,.08,.10),mane)
  if kind=='elephant':
   for y in [-.34,.34]:ell('Paint_Ear',(.67,y,1.46),(.30,.14,.43))
   for j in range(7):ell('Paint_Trunk',(1.13+.06*math.sin(j*.8),0,1.27-j*.14),(.13-j*.009,.12-j*.008,.14))
   for y in [-.2,.2]:bone('Tusk',(1.04,y,1.22),(1.4,y,1.07),.065,mat('Ivory',(.99,.95,.8)),r2=.005)
  if kind=='rhino':bone('Paint_Horn',(1.19,0,1.47),(1.36,0,1.98),.12,r2=0)
  if kind=='buffalo':
   for side in [-1,1]:
    bone('Horn',(.8,side*.2,1.65),(.7,side*.56,1.77),.095,dark,r2=.06);bone('Horn',(.7,side*.56,1.77),(.89,side*.62,1.98),.06,dark,r2=0)
  if kind=='pangolin':
   # Overlapping rounded scales and a long tapering tail.
   for j in range(8):
    for k in range(5):
     a=(k-2)*.5;ell('Paint_Scale',(-.62+j*.17,math.sin(a)*.34,1.05+math.cos(a)*.37),(.16,.12,.10))
   bone('Paint_LongTail',(-.6,0,1),(-1.5,0,.2),.23,r2=.015)
   bone('Paint_Snout',(1,0,1.4),(1.44,0,1.24),.18,r2=.02)
 else:
  ell('Paint_Body',(0,0,1),(.40 if kind=='eagle' else .1,.18,.15 if kind=='eagle' else .48))
  for side in [-1,1]:
   wing=bpy.data.objects.new('Wing_'+str(side),None);bpy.context.collection.objects.link(wing);wing.parent=root
   if kind=='butterfly':
    for x,z,s in [(side*.48,1.29,(.49,.045,.53)),(side*.39,.72,(.36,.045,.32))]:
     o=ell('Paint_Wing',(x,0,z),s);o.parent=wing
   else:
    o=ell('Paint_Wing',(side*.65,0,1.06),(.61,.12,.24));o.parent=wing
    for j in range(6):
     o=ell('Paint_Feather',(side*(.4+j*.15),0,.87-j*.035),(.12,.08,.29));o.rotation_euler.y=side*-.35;o.parent=wing
  if kind=='eagle':
   ell('Paint_Head',(0,0,1.45),(.21,.18,.25));bone('Beak',(0,-.1,1.52),(.25,-.15,1.42),.10,mat('Beak gold',(.95,.57,.1)),r2=0)
   ell('Eye',(.12,-.16,1.54),(.035,.03,.04),dark)
   for x in [-.15,0,.15]:ell('Paint_Tail',(x,0,.63),(.12,.08,.27))
  else:
   for side in [-1,1]:bone('Antenna',(side*.04,0,1.43),(side*.18,0,1.75),.012,dark)
 bpy.context.view_layer.update()
 shapes=[]
 for o in parts:
  pts=[o.matrix_world@v.co for v in o.data.vertices]
  shapes.append(hull([(round(v.x,5),round(v.z-1,5)) for v in pts]))
  uv=o.data.uv_layers.active or o.data.uv_layers.new(name='PaperProjection')
  for l in o.data.loops:
   v=o.matrix_world@o.data.vertices[l.vertex_index].co;uv.data[l.index].uv=(v.x/3.3+.5,(v.z-1)/2.112+.5)
 defs[kind]={'label':kind.capitalize(),'habitat':'zoo','outline':shapes[0],'fins':shapes[1:],'eye':[1.01,.55,.045] if not flying else [.12,.54,.035],'width':1.5,'height':1,'depth':.4}
 export(root,ROOT/'public/models'/f'{kind}.glb')
 root.hide_render=True;root.hide_viewport=True
root=bpy.data.objects.new('Zoo_Habitat',None);bpy.context.collection.objects.link(root);parts=[]
grass=mat('Meadow',(.30,.55,.23));leaf=mat('Leaves',(.23,.43,.14));bark=mat('Bark',(.34,.22,.12));stone=mat('Stone',(.56,.60,.43))
ell('Meadow',(0,1,-.38),(15,7,.42),grass)
ell('Pond',(5,-.8,.045),(2.3,1.25,.045),mat('Water',(.24,.65,.67)))
for x,y,s in [(-9,3,1.3),(8,4,1.3),(-4,5,1),(3,5,1.2)]:
 bone('Tree trunk',(x,y,0),(x,y,2.5*s),.18*s,bark)
 for dx,dy,z in [(0,0,3),(-.7,0,2.8),(.8,.2,2.9)]:ell('Canopy',(x+dx*s,y+dy,z*s),(1.5*s,.95*s,.55*s),leaf)
for i in range(65):
 x=random.uniform(-13,13);y=random.uniform(-4,5)
 if abs(x)<7 and y<2:continue
 if i%3==0:ell('Rock',(x,y,.14),(.35,.28,.27),stone)
 else:
  for j in range(3):bone('Grass',(x,y,0),(x+(j-1)*.12,y,.3+random.random()*.25),.055,leaf,r2=0)
export(root,ROOT/'public/models/zoo-habitat.glb')
(ROOT/'src/zoo-definitions.json').write_text(json.dumps(defs))
for i,(kind,o) in enumerate(roots.items()):o.hide_render=False;o.hide_viewport=False;o.location=(i%4*3-5,i//4*3-1,0)
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'public/models/little-zoo.blend'))
print('Zoo assets and templates exported')
