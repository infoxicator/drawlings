"""Blender --background --python scripts/christmas/build_models.py (after prepare_models.py)."""
import json, math, sys
from pathlib import Path
import bpy, bmesh, numpy as np
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt

ROOT=Path(__file__).resolve().parents[2]
CACHE=ROOT/'tmp/christmas-models'
MODELS=Path(sys.argv[sys.argv.index('--output')+1]) if '--output' in sys.argv else ROOT/'public/models'
MODELS.mkdir(parents=True,exist_ok=True)
definitions=json.loads((ROOT/'output/christmas-sheets/christmas-definitions.json').read_text())
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
materials={}

def material(name,color):
    if name in materials:return materials[name]
    m=bpy.data.materials.new(name);m.use_nodes=True
    rgb=[int(color[i:i+2],16)/255 for i in (1,3,5)]
    linear=[v/12.92 if v<.04045 else ((v+.055)/1.055)**2.4 for v in rgb]
    m.diffuse_color=(*linear,1)
    bsdf=m.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value=m.diffuse_color
    bsdf.inputs['Roughness'].default_value=.69
    materials[name]=m
    return m

def empty(name):
    root=bpy.data.objects.new(name,None);scene.collection.objects.link(root);return root

def export(root,filename):
    bpy.ops.object.select_all(action='DESELECT')
    for obj in [root,*root.children_recursive]:obj.select_set(True)
    bpy.context.view_layer.objects.active=root
    bpy.ops.export_scene.gltf(filepath=str(MODELS/(filename+'.glb')),use_selection=True,export_format='GLB',export_extras=True,export_all_vertex_colors=False)

def section_mesh(kind,d,root,coat,part,panel,atlas):
    name=part['name'];outline=part['outline']
    points=[Vector(p) for p in outline];n=len(points)
    xs,ys=zip(*outline)
    # Constrained triangles retain every concave mitten, antler and feather along the silhouette.
    for j,y in enumerate(np.arange(min(ys),max(ys),.038)):
        points.extend(Vector((x,y)) for x in np.arange(min(xs)+.019*(j%2),max(xs),.04))
    verts,_,faces,_,_,_=delaunay_2d_cdt(points,[],[list(range(n))],2,.000002)
    used=sorted({v for face in faces for v in face});index={old:i for i,old in enumerate(used)}
    faces=[[index[v] for v in face] for face in faces]
    pts=np.array([tuple(verts[v]) for v in used])
    x,z=pts.T;sx,sy,w,h=panel['source'];ax,ay=panel['at']
    px=500+x*1000/3.3;py=320-z*1000/3.3
    row=np.clip(np.rint(py-sy).astype(int),0,h-1);col=np.clip(np.rint(px-sx).astype(int),0,w-1)
    profile=np.load(CACHE/f'{kind}-{name}.npz')
    front=profile['front'][row,col]+.004;back=profile['back'][row,col]-.004
    a,b=len(pts),len(faces)
    depth=np.concatenate([-front,-back]);xx=np.tile(x,2);zz=np.tile(z,2)
    if kind in ('penguin','snowman') and name=='ScarfWrap':
        # The paper band turns up at its ends. Give those ends room to pass
        # around the full width of the 3D neck on their way to the back.
        lateral=np.abs(xx)/max(abs(xx))
        xx+=np.sign(xx)*(.067 if kind=='penguin' else .038)*lateral**6
    if kind=='polarbear' and name=='Nose':
        # Round the front plane of the pad over the muzzle at its centre.
        xx+=.042*(1-np.minimum(1,np.abs(depth)/.14)**2)
    pivot=part['pivot'] or [0,-1]
    origin=np.array([pivot[0],0,pivot[1]+1])
    if kind=='snowyowl' and name.startswith('Wing_'):
        near=name=='Wing_Near';ux,uz=(-.76,.65) if near else (.87,-.49)
        span=(xx-pivot[0])*ux+(zz-pivot[1])*uz
        chord=(xx-pivot[0])*(-uz)+(zz-pivot[1])*ux
        fraction=(span-span.min())/(span.max()-span.min())
        sign=1 if near else -1
        # The drawing supplies the complete feather silhouette. Lift the wrist,
        # roll the leading edge, and turn the primaries down towards their tips.
        # All bends use the original paper coordinates, shared by both UV sets.
        along=chord*(1 if near else -1)
        fullness=np.sin(np.pi*fraction)
        wrist=.25*fullness-.09*fraction**3
        twist=along*(.21-.47*fraction)
        thickness=(.88+.90*fullness)*(depth-(depth[:a]+depth[a:]).mean()/2)
        xyz=np.column_stack((-.06+along-.22*fraction**2,
            -sign*(.04+1.56*fraction),.99+wrist+twist+thickness))
        origin=np.array([-.06,-sign*.09,.97])
    else:xyz=np.column_stack((xx,depth,zz+1))
    boundary={}
    for face in faces:
        for l,r in zip(face,face[1:]+face[:1]):
            key=tuple(sorted((l,r)))
            if key in boundary:del boundary[key]
            else:boundary[key]=(l,r)
    shell=faces+[[v+a for v in reversed(f)] for f in faces]+[[l+a,r+a,r,l] for l,r in boundary.values()]
    mesh=bpy.data.meshes.new(kind+' '+name)
    mesh.from_pydata((xyz-origin).tolist(),[],shell);mesh.update()
    obj=bpy.data.objects.new('Paint_'+kind+'_'+name,mesh)
    scene.collection.objects.link(obj);obj.parent=root;obj.location=origin
    mesh.materials.append(coat)
    # Two UV sets. Paper is invariant under posing; Coat is its affine map inside one isolated tile.
    paper=np.column_stack((px/1000,1-py/640))
    ink=np.column_stack(((ax+px-sx)/atlas['width'],1-(ay+py-sy)/atlas['height']))
    for label,coords in [('Paper',paper),('Coat',ink)]:
        uv=mesh.uv_layers.new(name=label)
        li=np.empty(len(mesh.loops),dtype=np.int32);mesh.loops.foreach_get('vertex_index',li)
        loops=coords[li%a].copy()
        reverse=next((p for p in atlas['panels'] if p.get('reverse') and name in p['names']),None)
        if label=='Coat' and reverse:
            # Back triangles start after the front loops; keep rim UVs continuous on each side.
            use_reverse=li>=a
            loops[use_reverse,0]+=(reverse['at'][0]-ax)/atlas['width']
            loops[use_reverse,1]-=(reverse['at'][1]-ay)/atlas['height']
            # Rim faces must stay inside one tile, including their back vertices.
            rim_start=sum(map(len,shell[:2*b]))
            loops[rim_start:]=coords[li[rim_start:]%a]
        uv.data.foreach_set('uv',loops.astype('f').ravel())
    bm=bmesh.new();bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
    if any(not e.is_manifold for e in bm.edges):raise ValueError(f'Open surface: {kind} {name}')
    bm.to_mesh(mesh);bm.free()
    for face in mesh.polygons:face.use_smooth=True
    obj['paperPart']=name
    if part['pivot']:obj['joint']=name
    if name=='Body' and kind=='gingerbread':
        obj.shape_key_add(name='Rest')
        for sign,keyname in [(1,'Stride A'),(-1,'Stride B')]:
            key=obj.shape_key_add(name=keyname)
            for v in key.data:
                x,y,z=v.co+Vector(origin)
                v.co.z+=sign*x*.16*max(0,min(1,(abs(x)-.25)/.45))
                v.co.y+=sign*x*.22*max(0,1-z*1.8)

def walking_skin(root,kind,atlas):
    # Fuse the two far legs to the body (the sheet includes both near legs in
    # its body contour). Each boolean face retains its own interpolated UVs.
    pieces={o['paperPart']:o for o in root.children}
    body=pieces['Body']
    bpy.context.view_layer.objects.active=body
    for name in ['FarHindLeg','FarFrontLeg']:
        leg=pieces[name]
        mod=body.modifiers.new('Skin joint '+name,'BOOLEAN')
        mod.operation='UNION';mod.solver='EXACT';mod.object=leg
        bpy.ops.object.modifier_apply(modifier=mod.name)
        bpy.data.objects.remove(leg,do_unlink=True)
    del body['paperPart']
    body['paperParts']=['Body','FarHindLeg','FarFrontLeg']
    bm=bmesh.new();bm.from_mesh(body.data)
    if any(not e.is_manifold for e in bm.edges):raise ValueError('Open walking skin '+kind)
    visited=set();stack=[next(iter(bm.verts))]
    while stack:
        vertex=stack.pop()
        if vertex in visited:continue
        visited.add(vertex);stack.extend(e.other_vert(vertex) for e in vertex.link_edges)
    if len(visited)!=len(bm.verts):raise ValueError('Disconnected walking skin '+kind)
    bm.free()
    # Use sheet-panel ownership to give both sides of each hoof the same gait.
    # Depth alone would split a broad hoof down the middle when it swings.
    mesh=body.data;count=len(mesh.loops)
    uv=np.empty((count,2),'f');mesh.uv_layers['Coat'].data.foreach_get('uv',uv.ravel())
    ax=uv[:,0]*atlas['width'];ay=(1-uv[:,1])*atlas['height']
    far=np.zeros(count,dtype=bool)
    for panel in atlas['panels']:
        if 'Leg' not in panel['names'][0]:continue
        left,top=panel['at'];w,h=panel['source'][2:]
        far|=(ax>=left)&(ax<left+w)&(ay>=top)&(ay<top+h)
    indices=np.empty(count,np.int32);mesh.loops.foreach_get('vertex_index',indices)
    sides=np.bincount(indices,weights=np.where(far,-1,1))/np.maximum(1,np.bincount(indices))
    body.shape_key_add(name='Rest')
    # Contralateral feet advance together. Smooth weights across the hips
    # preserve the continuous skin and leave the upper torso at rest.
    for direction,keyname in [(1,'Stride A'),(-1,'Stride B')]:
        key=body.shape_key_add(name=keyname)
        for index,vertex in enumerate(key.data):
            x,y,z=vertex.co+body.location
            near=sides[index]
            leg=1 if x>-.17 else -1
            t=max(0,min(1,(.81-z)/.72))
            swing=direction*leg*near*t*t*(3-2*t)
            vertex.co.x+=swing*(.205 if kind=='reindeer' else .145)
            vertex.co.z+=max(0,swing)*(.085 if kind=='reindeer' else .048)

for i,(kind,d) in enumerate(definitions.items()):
    root=empty('Animal_'+kind)
    atlas=json.loads((CACHE/(kind+'.json')).read_text());parts=atlas.pop('geometry')
    root['drawingPanels']=json.dumps(atlas,separators=(',',':'))
    coat=material(kind+' painted coat','#ffffff')
    image=bpy.data.images.load(str(CACHE/(kind+'.png')));image.pack()
    nodes=coat.node_tree.nodes;links=coat.node_tree.links
    tex=nodes.new('ShaderNodeTexImage');tex.image=image
    uv=nodes.new('ShaderNodeUVMap');uv.uv_map='Coat'
    links.new(uv.outputs['UV'],tex.inputs['Vector'])
    links.new(tex.outputs['Color'],nodes.get('Principled BSDF').inputs['Base Color'])
    for part,panel in zip(parts,atlas['panels']):section_mesh(kind,d,root,coat,part,panel,atlas)
    if kind=='elf':
        # Keep each bell on its boot and the boot on the moving stocking.
        # Shift the local origin so the neutral silhouette still matches the sheet.
        pieces={obj['paperPart']:obj for obj in root.children}
        for side in ('Left','Right'):
            leg,boot,bell=[pieces[side+name] for name in ('Leg','Boot','BootBell')]
            bell.location-=boot.location
            bell.parent=boot
            boot.location-=leg.location
            boot.parent=leg
    if kind in ('reindeer','polarbear'):walking_skin(root,kind,atlas)
    export(root,kind)
    root.location=(i%4*3.75-5.6,i//4*4,0)

# The editable source includes the sleigh in its own group.
exec(compile((Path(__file__).parent/'sleigh.py').read_text(),'sleigh.py','exec'))
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(MODELS/'little-christmas.blend'),compress=True)

# Bake a software-renderer vehicle from the same editable pieces. The player
# steers the entire sleigh as one rigid body. Joining after the source save
# retains the independent rails, velvet, bows and parcels in the .blend.
sleigh.location=(0,0,0)
bpy.ops.object.select_all(action='DESELECT')
pieces=list(sleigh.children)
for piece in pieces:
    if piece.type=='CURVE':
        piece.data.resolution_u=5
        piece.data.bevel_resolution=1
        for spline in piece.data.splines:
            spline.resolution_u=5
    for modifier in piece.modifiers:
        if modifier.type=='BEVEL':
            modifier.segments=min(2,modifier.segments)
    piece.select_set(True)
bpy.context.view_layer.objects.active=pieces[0]
bpy.ops.object.convert(target='MESH')
bpy.ops.object.join()
bpy.context.object.name='Carved sleigh'
export(sleigh,'santa-sleigh-compact')
