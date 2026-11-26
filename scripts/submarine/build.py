"""Blender background build. Arguments after -- are the painted UV map and GLB path."""
import bpy, math, sys
from pathlib import Path
from mathutils import Vector
from math import sin,cos,pi
texture,output=sys.argv[sys.argv.index('--')+1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
def mat(name,color,metal=0,rough=.35,glow=0):
    m=bpy.data.materials.new(name);m.use_nodes=True;p=m.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value=(*color,1);p.inputs['Metallic'].default_value=metal;p.inputs['Roughness'].default_value=rough
    if glow:p.inputs['Emission Color'].default_value=(*color,1);p.inputs['Emission Strength'].default_value=glow
    return m
paint=mat('Baked satin enamel',(1,.53,.08),.3,.31)
img=paint.node_tree.nodes.new('ShaderNodeTexImage');img.image=bpy.data.images.load(texture);img.image.pack();paint.node_tree.links.new(img.outputs['Color'],paint.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
# glTF exports both maps alongside the albedo UV island.
shader=paint.node_tree.nodes['Principled BSDF']
for file,role in [('pelagic-normal.jpg','Normal'),('pelagic-roughness.jpg','Roughness')]:
    tex=paint.node_tree.nodes.new('ShaderNodeTexImage');tex.image=bpy.data.images.load(str(Path(texture).with_name(file)))
    tex.image.colorspace_settings.name='Non-Color';tex.image.pack()
    if role=='Normal':
        bump=paint.node_tree.nodes.new('ShaderNodeNormalMap');bump.inputs['Strength'].default_value=.68
        paint.node_tree.links.new(tex.outputs['Color'],bump.inputs['Color'])
        paint.node_tree.links.new(bump.outputs['Normal'],shader.inputs['Normal'])
    else:paint.node_tree.links.new(tex.outputs['Color'],shader.inputs['Roughness'])
amber=mat('Ochre ceramic',(.92,.43,.039),.36);cream=mat('Ivory enamel',(.85,.76,.55),.22)
steel=mat('Gunmetal',(.047,.078,.086),.76,.29);silver=mat('Turned titanium',(.46,.54,.52),.78,.23)
glass=mat('Smoked observation glass',(.025,.25,.32),.65,.13);brass=mat('Marine bronze',(.64,.35,.105),.74,.28)
lamp=mat('Headlight',(.99,.89,.58),.18,.19,2.3);mint=mat('Starboard lamp',(.08,.94,.66),.15,.2,2);red=mat('Port lamp',(1,.13,.055),.15,.2,2)
def finish(o,name,material):
    o.name=name;o.data.materials.append(material)
    for f in o.data.polygons:f.use_smooth=True
    return o
def sphere(name,p,s,m):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=36,ring_count=20,location=p);o=finish(bpy.context.object,name,m);o.scale=s;return o
def rod(a,b,r,m,name='Tube'):
    v=Vector(b)-Vector(a);bpy.ops.mesh.primitive_cylinder_add(vertices=16,radius=r,depth=v.length,location=(Vector(a)+Vector(b))/2);o=finish(bpy.context.object,name,m);o.rotation_euler=v.to_track_quat('Z','Y').to_euler();return o
def tor(name,p,r,t,m,axis=(0,1,0)):
    bpy.ops.mesh.primitive_torus_add(major_segments=48,minor_segments=10,major_radius=r,minor_radius=t,location=p);o=finish(bpy.context.object,name,m);o.rotation_euler=Vector(axis).to_track_quat('Z','Y').to_euler();return o
# Bow points along Blender +Y (glTF -Z). Hull stations are elliptical, with a flat stern transom.
sections=[(1.22,.035,.03),(1.18,.24,.21),(1.06,.48,.41),(.87,.61,.48),(.54,.70,.54),(.05,.715,.56),(-.50,.68,.52),(-.83,.59,.47),(-1.02,.47,.38),(-1.08,.40,.32)]
verts=[];faces=[];uv=[];n=64
for j,(y,rx,rz) in enumerate(sections):
    for i in range(n+1):
        a=2*pi*i/n;verts.append((rx*sin(a),y,-rz*cos(a)));uv.append(((1.22-y)/2.3,i/n))
        if i and j:
            k=len(verts)-1;faces.append((k-n-2,k-n-1,k,k-1))
mesh=bpy.data.meshes.new('Pressure hull');mesh.from_pydata(verts,[],faces);mesh.update()
o=bpy.data.objects.new('Pressure hull',mesh);bpy.context.collection.objects.link(o);finish(o,'Panelled pressure hull',paint)
layer=mesh.uv_layers.new()
for loop in mesh.loops:layer.data[loop.index].uv=uv[loop.vertex_index]
# The large viewport has an inset gasket and structural ribs.
sphere('Bridge gasket',(0,.45,.32),(.565,.63,.46),steel)
sphere('Panoramic bridge',(0,.47,.36),(.545,.606,.465),glass)
for x in [-.23,.23]:
    pts=[]
    for i in range(17):
        a=.20+i*(pi-.40)/16;pts.append((x,.47+.56*cos(a),.35+.432*sin(a)))
    for a,b in zip(pts,pts[1:]):rod(a,b,.021,cream)
sphere('Top hatch',(0,-.22,.53),(.31,.30,.078),steel);tor('Hatch rim',(0,-.22,.565),.24,.022,brass,(0,0,1))
rod((-.26,-.38,.44),(-.26,-.38,.80),.045,steel);sphere('Aerial beacon',(-.26,-.38,.82),(.065,.065,.081),mint)
sphere('Aft bulkhead',(0,-1.06,0),(.425,.072,.34),steel)
# Bolt-on serial plate with its own non-mirrored UV island.
stern=mat('Stern identification enamel',(.73,.5,.16),.28,.43)
ink=stern.node_tree.nodes.new('ShaderNodeTexImage');ink.image=bpy.data.images.load(str(Path(texture).with_name('pelagic-plate.png')));ink.image.pack()
stern.node_tree.links.new(ink.outputs['Color'],stern.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
corners=[(-.334,-1.145,-.135),(.334,-1.145,-.135),(.334,-1.145,.215),(-.334,-1.145,.215)]
m=bpy.data.meshes.new('Stern plate');m.from_pydata(corners,[],[(0,1,2,3)]);m.update()
panel=bpy.data.objects.new('Serial plate',m);bpy.context.collection.objects.link(panel);finish(panel,'Serial plate',stern)
uv=m.uv_layers.new()
for loop in m.loops:uv.data[loop.index].uv=[(0,0),(1,0),(1,1),(0,1)][loop.vertex_index]
for i in range(3):
    z=-.17-i*.039;rod((-.215,-1.12,z),(.215,-1.12,z),.011,silver)
# Exposed cooling lines follow the rear cowling down to each engine.
for side in [-1,1]:
    path=[(side*.29,-.24,.48),(side*.42,-.45,.415),(side*.48,-.68,.31),(side*.48,-.86,.21),(side*.58,-.85,.10)]
    for a,b in zip(path,path[1:]):rod(a,b,.027,brass)
for side in [-1,1]:
    x=side*.68
    sphere('Engine nacelle',(x,-.30,-.19),(.24,.72,.255),amber)
    for y in [-.58,-.29]:
        tor('Pod retaining band',(x,y,-.19),.238,.022,silver)
    tor('Duct outside',(x,-.93,-.19),.248,.06,steel)
    tor('Duct machined lip',(x,-.986,-.19),.249,.016,silver)
    bpy.ops.object.empty_add(type='PLAIN_AXES',location=(x,-.983,-.19));hub=bpy.context.object;hub.name='Impeller_'+('L' if side<0 else 'R')
    for i in range(5):
        a=i*2*pi/5;blade=sphere('Propeller vane',(0,0,0),(.061,.024,.113),brass);blade.parent=hub;blade.location=(.127*sin(a),0,.127*cos(a));blade.rotation_euler=(.3,a+.29,0)
    sphere('Hub cap',(x,-1.01,-.19),(.062,.048,.062),silver)
    for y in [-.68,.53]:rod((side*.42,y,-.37),(side*.54,y,-.67),.045,silver)
    rod((side*.54,-.95,-.66),(side*.54,.78,-.66),.062,steel)
    rod((side*.54,.78,-.66),(side*.54,1,-.53),.06,steel)
    for y in [-.44,-.1]:
        xx=side*(.65 if y<-.4 else .69)
        tor('Porthole surround',(xx,y,.12),.13,.029,brass,(side,0,0));sphere('Side port',(xx,y,.12),(.031,.121,.121),glass)
    sphere('Running lamp',(x,-.68,.075),(.073,.09,.043),red if side<0 else mint)
    sphere('Lamp barrel',(side*.48,.81,-.11),(.18,.23,.17),steel)
    sphere('Lamp lens',(side*.48,1,-.11),(.12,.048,.12),lamp)
    for i in range(5):
        y=-.74+.11*i;rod((side*.51,y,.354),(side*.47,y,.405),.022,steel)
# Batch fixed components by material; rotating impellers keep their pivots.
for parent in [None]+[o for o in list(bpy.context.scene.objects) if o.type=='EMPTY']:
    for material in list(bpy.data.materials):
        group=[o for o in bpy.context.scene.objects if o.type=='MESH' and o.parent==parent and o.data.materials[0]==material]
        if len(group)>1:
            bpy.ops.object.select_all(action='DESELECT')
            for o in group:o.select_set(True)
            bpy.context.view_layer.objects.active=group[0];bpy.ops.object.join()
bpy.ops.export_scene.gltf(filepath=output,export_format='GLB',export_yup=True)
