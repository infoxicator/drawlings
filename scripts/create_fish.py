"""Build the shared paper silhouettes as tapered, smoothly lofted Blender models via MCP."""
import bpy, math, json, bmesh
from mathutils import Vector
from mathutils.geometry import tessellate_polygon
from pathlib import Path
ROOT=Path('/Users/ruben.casas@postman.com/Documents/3d-fish')
TYPES=json.loads((ROOT/'scripts/fish-definitions.json').read_text())
scene=bpy.context.scene

def material(name,color):
 m=bpy.data.materials.get(name) or bpy.data.materials.new(name);m.diffuse_color=(*color,1);m.use_nodes=True
 p=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED');p.inputs['Base Color'].default_value=(*color,1);p.inputs['Roughness'].default_value=.87
 return m
paper=material('DrawingPaper',(1,.98,.93))
mouth_inside=material('MouthInterior',(.025,.075,.085))
def mesh_obj(name,verts,faces,parent):
 mesh=bpy.data.meshes.new(name);mesh.from_pydata(verts,[],faces);mesh.update();obj=bpy.data.objects.new(name,mesh);scene.collection.objects.link(obj);obj.data.materials.append(paper);obj.parent=parent
 bm=bmesh.new();bm.from_mesh(mesh);bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=.00001);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(mesh);bm.free();mesh.update()
 for f in mesh.polygons:f.use_smooth=True
 return obj

def uv_planar(obj,pivot=0):
 for layer in list(obj.data.uv_layers):obj.data.uv_layers.remove(layer)
 uv=obj.data.uv_layers.new(name='PaperProjection')
 for loop in obj.data.loops:
  co=obj.data.vertices[loop.vertex_index].co
  uv.data[loop.index].uv=((co.x+pivot)/3.3+.5,(co.z+obj.location.z)/2.112+.5)

def body_depth(t,x,z):
 sections=t['sections'];i=next((i for i,s in enumerate(sections) if s[0]>=x),len(sections)-1)
 a=sections[max(0,i-1)];b=sections[i];u=max(0,min(1,(x-a[0])/max(.000001,b[0]-a[0])))
 top,bottom,depth=[a[k]+(b[k]-a[k])*u for k in (1,2,3)]
 r=(z-(top+bottom)/2)/max(.001,(top-bottom)/2)
 return depth*math.sqrt(max(.02,1-r*r))

def smooth_fin(points,t,idx,side,root,type):
 # Interior triangles follow the curved surface, avoiding warped polygon shading.
 clean=[]
 for p in points:
  if not clean or math.dist(p,clean[-1])>1e-6:clean.append(p)
 if math.dist(clean[0],clean[-1])<1e-6:clean.pop()
 vectors=[Vector((x,0,z)) for x,z in clean]
 tris=tessellate_polygon([vectors]);coords=[];lookup={};faces=[]
 def vertex(p):
  key=(round(p.x,8),round(p.z,8))
  if key not in lookup:lookup[key]=len(coords);coords.append((p.x,p.z))
  return lookup[key]
 for tri in tris:faces.append(tuple(vertex(vectors[p] if isinstance(p,int) else p) for p in tri))
 for level in range(2):
  refined=[]
  for a,b,c in faces:
   def mid(i,j):return vertex(Vector(((coords[i][0]+coords[j][0])/2,0,(coords[i][1]+coords[j][1])/2)))
   ab,bc,ca=mid(a,b),mid(b,c),mid(c,a);refined.extend([(a,ab,ca),(ab,b,bc),(ca,bc,c),(ab,bc,ca)])
  faces=refined
 is_pectoral=idx==t.get('pectoralIndex');pivot=clean[0][0] if idx==0 or is_pectoral else 0
 anchor_z=clean[0][1] if is_pectoral else 0;anchor_y=side*(body_depth(t,pivot,anchor_z)+.008) if is_pectoral else 0
 def distance_to_edge(x,z):
  d=10
  for i,a in enumerate(clean):
   b=clean[(i+1)%len(clean)];dx,dz=b[0]-a[0],b[1]-a[1];q=max(0,min(1,((x-a[0])*dx+(z-a[1])*dz)/max(1e-12,dx*dx+dz*dz)))
   d=min(d,math.hypot(x-a[0]-q*dx,z-a[1]-q*dz))
  return d
 vs=[];n=len(coords)
 for layer in [-1,1]:
  for x,z in coords:
   y=z*1.8 if type=='dolphin' and idx==0 else 0
   if is_pectoral:y=side*(body_depth(t,x,z)+.009+max(0,anchor_z-z)*(.25 if type=='dolphin' else .15))
   thickness=min(.015 if type=='dolphin' else .009,distance_to_edge(x,z)*.35+.0006)
   vs.append((x-pivot,y-anchor_y+layer*thickness,z-anchor_z))
 surface=[tuple(reversed(face)) for face in faces]+[tuple(i+n for i in face) for face in faces]
 # Close the refined boundary, including midpoint vertices introduced by subdivision.
 counts={}
 for f in faces:
  for a,b in zip(f,(*f[1:],f[0])):
   key=tuple(sorted((a,b)));counts[key]=counts.get(key,0)+1
 for (a,b),count in counts.items():
  if count==1:surface.append((a,b,b+n,a+n))
 name=('Paint_Tail_' if idx==0 else 'Paint_Pectoral_' if is_pectoral else 'Paint_Fin_')+type+str(idx)+('_'+str(side) if side else '')
 fin=mesh_obj(name,vs,surface,root);fin.location=(pivot,anchor_y,anchor_z);uv_planar(fin,pivot)

def sculpt_mouth(t,body,root,type):
 m=t['mouth'];x,z,w,h,p=m['x'],m['y'],m['width'],m['height'],m['projection']
 # Carve a shallow actual opening, rather than painting a black spot on the nose.
 bpy.ops.mesh.primitive_uv_sphere_add(segments=48,ring_count=24,location=(x+.055,0,z))
 cutter=bpy.context.object;cutter.name='LittleOcean_MouthCutter';cutter.scale=(.16,w*.95,h*1.08)
 bpy.context.view_layer.objects.active=body
 modifier=body.modifiers.new('Sculpted mouth opening','BOOLEAN');modifier.object=cutter
 modifier.operation=next(i.identifier for i in modifier.bl_rna.properties['operation'].enum_items if i.identifier=='DIFFERENCE')
 bpy.ops.object.modifier_apply(modifier=modifier.name);bpy.data.objects.remove(cutter,do_unlink=True);uv_planar(body)
 # A pair of soft lips follows an oval in the frontal plane, with a slightly fuller lower lip.
 for upper in [True,False]:
  vs=[];fs=[];arcs=48;cross=12
  for i in range(arcs+1):
   angle=(0 if upper else math.pi)+math.pi*i/arcs
   y=w*math.cos(angle);zz=z+h*math.sin(angle);xx=x+p*(.65+.35*abs(math.sin(angle)))
   radius=(.015 if upper else .020)*(.45+.55*abs(math.sin(angle)))
   for j in range(cross):
    q=j*2*math.pi/cross;vs.append((xx+radius*math.cos(q),y+radius*math.sin(q)*math.cos(angle),zz+radius*math.sin(q)*math.sin(angle)))
  for i in range(arcs):
   for j in range(cross):a=i*cross+j;b=i*cross+(j+1)%cross;fs.append((a,b,b+cross,a+cross))
  fs.extend([tuple(range(cross-1,-1,-1)),tuple(range(arcs*cross,(arcs+1)*cross))])
  lip=mesh_obj('Paint_'+('UpperLip_' if upper else 'LowerLip_')+type,vs,fs,root);uv_planar(lip)
 vs=[];fs=[];sides=48
 for ring in range(13):
  r=ring/12
  for j in range(sides):
   a=j*2*math.pi/sides;vs.append((x+p*.65-.10*math.sqrt(max(0,1-r*r)),w*.91*r*math.cos(a),z+h*.95*r*math.sin(a)))
 for i in range(12):
  for j in range(sides):a=i*sides+j;b=i*sides+(j+1)%sides;fs.append((a,a+sides,b+sides,b))
 cavity=mesh_obj('Detail_Mouth_Cavity_'+type,vs,fs,root);cavity.data.materials.clear();cavity.data.materials.append(mouth_inside)

for type,t in TYPES.items():
 previous=bpy.data.objects.get('Fish_'+type)
 if previous:
  for child in list(previous.children):bpy.data.objects.remove(child,do_unlink=True)
  bpy.data.objects.remove(previous,do_unlink=True)
 root=bpy.data.objects.new('Fish_'+type,None);scene.collection.objects.link(root)
 verts=[];faces=[];sides=64
 if type!='jellyfish':
  sections=t['sections']
  for x,top,bottom,depth in sections:
   for j in range(sides):
    phi=2*math.pi*j/sides;verts.append((x,depth*math.cos(phi),(top+bottom)/2+(top-bottom)/2*math.sin(phi)))
  for i in range(len(sections)-1):
   for j in range(sides):a=i*sides+j;b=i*sides+(j+1)%sides;faces.append((a,b,b+sides,a+sides))
  faces.extend([tuple(range(sides-1,-1,-1)),tuple(range((len(sections)-1)*sides,len(sections)*sides))])
 else:
  for i in range(25):
   theta=math.pi*.5*i/24
   for j in range(sides):
    phi=2*math.pi*j/sides;r=math.sin(theta);verts.append((t['width']*r*math.cos(phi),t['depth']*r*math.sin(phi),.12+t['height']*math.cos(theta)))
  for i in range(24):
   for j in range(sides):a=i*sides+j;b=i*sides+(j+1)%sides;faces.append((a,a+sides,b+sides,b))
  faces.append(tuple(range(24*sides,25*sides)))
 body=mesh_obj('Paint_Body_'+type,verts,faces,root);uv_planar(body)
 if type=='jellyfish':
  for idx,points in enumerate(t['tentacles']):
   vs=[];fs=[];segments=8;rad=.025
   for j,(x,z) in enumerate(points):
    for k in range(segments):
     a=k*2*math.pi/segments;vs.append((x+math.cos(a)*rad,math.sin(a)*rad+math.sin(j*.24+idx)*.05,z))
   for j in range(len(points)-1):
    for k in range(segments):a=j*segments+k;b=j*segments+(k+1)%segments;fs.append((a,b,b+segments,a+segments))
   tentacle=mesh_obj('Paint_Tentacle_'+str(idx),vs,fs,root);uv_planar(tentacle)
 else:
  for idx,points in enumerate(t['fins']):
   for side in ([-1,1] if idx==t.get('pectoralIndex') else [0]):smooth_fin(points,t,idx,side,root,type)
 if t.get('mouth'):sculpt_mouth(t,body,root,type)
 # Faces are carried by the drawing itself, so uploaded eyes and smiles remain intact.
 bpy.ops.object.select_all(action='DESELECT');root.select_set(True)
 for o in root.children:o.select_set(True)
 bpy.context.view_layer.objects.active=body
 import io_scene_gltf2
 definition=next(cls.__annotations__['export_format'] for cls in io_scene_gltf2.ExportGLTF2.__mro__ if 'export_format' in getattr(cls,'__annotations__',{}))
 formats=definition.keywords['items'](None,bpy.context)
 binary=next(item[0] for item in formats if 'Binary' in item[1])
 bpy.ops.export_scene.gltf(filepath=str(ROOT/'public/models'/f'{type}.glb'),export_format=binary,use_selection=True,export_yup=True,export_apply=True)
 root.location=(list(TYPES).index(type)*4-4,0,0)
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'public/models/little-ocean.blend'))
print('FISH_EXPORT_OK: five sculpted silhouettes; exact planar UVs, thin curved fins, lateral dolphin flukes, sculpted lip contours and mouth recesses; smooth fin membranes.')
