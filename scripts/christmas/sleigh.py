"""Carved sleigh with curled brass runners. Local forward is Blender +Y (game -Z)."""
sleigh=empty('Santa Sleigh')
red=material('Cranberry lacquer','#ad2038')
gold=material('Hammered brass','#edb54d')
pine=material('Velvet seat','#14584d')
cream=material('Ivory piping','#fff1cb')
gold.node_tree.nodes.get('Principled BSDF').inputs['Metallic'].default_value=.48

def block(name,center,scale,mat,bevel=.04):
    bpy.ops.mesh.primitive_cube_add(size=1,location=center)
    o=bpy.context.object;o.name=name;o.dimensions=scale
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    mod=o.modifiers.new('Soft corners','BEVEL');mod.width=bevel;mod.segments=4
    o.modifiers.new('Polished face normals','WEIGHTED_NORMAL')
    o.data.materials.append(mat);o.parent=sleigh;return o

def tube(name,points,r,mat):
    c=bpy.data.curves.new(name,'CURVE');c.dimensions='3D';c.resolution_u=12;c.bevel_depth=r;c.bevel_resolution=4;c.use_fill_caps=True
    s=c.splines.new('BEZIER');s.bezier_points.add(len(points)-1)
    for bp,p in zip(s.bezier_points,points):
        bp.co=p;bp.handle_left_type=bp.handle_right_type='AUTO'
    o=bpy.data.objects.new(name,c);scene.collection.objects.link(o);o.parent=sleigh;c.materials.append(mat)

for side in [-1,1]:
    x=.47*side
    coords=[(-1.15,.13),(-.9,.09),(.63,.09),(1.16,.19),(1.38,.46),(1.32,.58),(1.21,.53)]
    tube('Scroll runner',[(x,y,z) for y,z in coords],.048,gold)
    for y in [-.69,.58]:tube('Runner bracket',[(x,y-.16,.11),(x,y,.17),(x,y+.08,.43)],.038,gold)
    profile=[(-1.02,.94),(-.96,1.15),(-.78,1.12),(-.54,.86),(-.28,.72),(.28,.69),(.64,.79),(.89,1.00),(1.01,1.0),(.99,.8),(.82,.46),(.53,.38),(-.79,.38),(-.94,.47)]
    vertices=[(x+delta,y,z) for delta in [-.045,.045] for y,z in profile]
    n=len(profile);faces=[tuple(reversed(range(n))),tuple(range(n,2*n))]+[(j,(j+1)%n,(j+1)%n+n,j+n) for j in range(n)]
    mesh=bpy.data.meshes.new('Carved side');mesh.from_pydata(vertices,[],faces);mesh.materials.append(red)
    o=bpy.data.objects.new('Lacquered side',mesh);scene.collection.objects.link(o);o.parent=sleigh
    bevel=o.modifiers.new('Soft edges','BEVEL');bevel.width=.032;bevel.segments=4
    o.modifiers.new('Normals','WEIGHTED_NORMAL')
    tube('Gilded rail',[(x,y,z+.02) for y,z in profile[:10]],.031,gold)
    tube('Painted flourish',[(x+side*.05,y,z) for y,z in [(-.8,.83),(-.69,.87),(-.65,.74),(-.46,.58),(.10,.53),(.52,.58),(.76,.71)]],.016,cream)
block('Footwell',(0,0,.44),(.92,1.68,.16),red)
block('Seat cushion',(0,-.17,.60),(.87,.52,.16),pine,.075)
block('Upholstered back',(0,-.47,.78),(.9,.16,.51),pine,.075).rotation_euler.x=-.14
block('Front apron',(0,.81,.68),(.92,.16,.46),red,.08)
for j,(x,y,z,col) in enumerate([(-.18,-.76,.68,'#33816b'),(.20,-.74,.72,'#f0bc56'),(-.08,-.76,.96,'#c74354')]):
    size=.31 if j!=1 else .39
    block('Wrapped gift',(x,y,z),(size,size,size),material('Parcel '+col,col))
    block('Ribbon across',(x,y,z),(size+.008,.052,size+.008),cream,.009)
    block('Ribbon length',(x,y,z),(.05,size+.013,size+.013),gold,.009)
# The chase camera looks over a gilded tailgate, a tied velvet sack and the parcels.
block('Carved tailgate',(0,-.92,.68),(.93,.12,.54),red,.09)
tube('Tailgate crown',[(-.48,-.93,.98),(-.28,-.97,.94),(0,-.99,1.01),(.28,-.97,.94),(.48,-.93,.98)],.026,gold)
for angle in [0,math.pi/3,2*math.pi/3]:
    dx=.115*math.cos(angle);dz=.115*math.sin(angle)
    tube('Brass snow crystal',[(-dx,-.991,.69-dz),(dx,-.991,.69+dz)],.012,cream)
for x in [-.37,.37]:
    tube('Rear scroll',[(x,-.994,.74),(x*.85,-.994,.79),(x*.57,-.994,.71),(x*.39,-.994,.68)],.013,gold)
def ellipsoid(name,center,radii,mat):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=28,ring_count=18,location=center)
    o=bpy.context.object;o.name=name;o.scale=radii;o.parent=sleigh;o.data.materials.append(mat)
    for f in o.data.polygons:f.use_smooth=True
    return o
velvet=material('Wine velvet','#95364c')
ellipsoid('Velvet toy sack',(-.22,-.70,1.01),(.29,.25,.35),velvet)
ellipsoid('Gathered sack top',(-.25,-.70,1.31),(.12,.12,.13),velvet)
tube('Gold drawstring',[(-.35,-.70,1.24),(-.24,-.81,1.24),(-.14,-.70,1.24),(-.25,-.59,1.24),(-.35,-.70,1.24)],.015,gold)
for i in [-1,1]:
    tube('Tassel cord',[(-.23,-.81,1.24),(-.23+i*.065,-.89,1.20),(-.23+i*.09,-.91,1.10)],.009,gold)
    ellipsoid('Gold tassel',(-.23+i*.09,-.91,1.07),(.026,.026,.048),gold)
export(sleigh,'santa-sleigh')
sleigh.location=(0,-3,0)
