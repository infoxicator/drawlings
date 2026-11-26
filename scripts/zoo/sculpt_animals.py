"""Sculpt in depth from the printable contours. XY on the sheet is immutable.

The bird's wings and butterfly are unposed from the printed view into flight
space. Their paper coordinates are recorded before that transformation.
"""
import bpy
import bmesh
import math
import struct
import tempfile
import zlib
from pathlib import Path
from collections import defaultdict
from mathutils import Vector
from mathutils.bvhtree import BVHTree
import numpy as np

from colour_regions import ColourRegions

# Rear/front sole centres, height of the limb attachments and half stance.
LAND={
    'elephant':(-.94,.055,.69,.30), 'rhino':(-.93,.078,.69,.30),
    'lion':(-.72,.295,.57,.25),'zebra':(-.76,.211,.61,.21),
    'buffalo':(-.98,.17,1.04,.272),'pangolin':(-.39,.51,.39,.225),
}


def smooth(a,b,v):
    t=max(0,min(1,(v-a)/(b-a)))
    return t*t*(3-2*t)


def polygon_mask(points,w,h):
    mask=np.zeros((h,w),dtype=bool)
    edges=defaultdict(list)
    pts=[((x/3.3+.5)*w,(.5-y/2.112)*h) for x,y in points]
    for a,b in zip(pts,pts[1:]+pts[:1]):
        if a[1]>b[1]:a,b=b,a
        for j in range(max(0,math.ceil(a[1]-.5)),min(h,math.ceil(b[1]-.5))):
            edges[j].append(a[0]+(b[0]-a[0])*(j+.5-a[1])/(b[1]-a[1]))
    for j,hits in edges.items():
        hits.sort()
        for lo,hi in zip(hits[::2],hits[1::2]):
            mask[j,max(0,math.ceil(lo-.5)):min(w,math.ceil(hi-.5))]=True
    return mask


def inside(p,poly):
    x,y=p
    return sum((a[1]>y)!=(b[1]>y) and x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0]
               for a,b in zip(poly,poly[1:]+poly[:1]))%2==1


def paint_material(kind,part,base,definition,decorations,lines,eyes):
    """Only print the ink that belongs to this physical piece of the sheet."""
    w,h=1000,640
    rgb=lambda c:tuple(int(c[i:i+2],16) for i in (1,3,5))
    pixels=np.empty((h,w,3),dtype=np.uint8);pixels[:]=rgb(base)
    zz,xx=np.mgrid[:h,:w]
    zz=1+(.5-(zz+.5)/h)*2.112
    xx=((xx+.5)/w-.5)*3.3
    for item in decorations:
        mask=polygon_mask(item['points'],w,h)
        tone=np.array(rgb(definition['palette'][item['color']]),dtype=float)
        if item['name'].startswith('Scale_'):
            inside_color=tone*(.98+.036*math.sin(sum(map(int,item['name'].split('_')[1:]))))
            pixels[mask]=np.clip(tone*.79,0,255)
            inner=mask
            for j in range(4):
                inner=inner&np.roll(inner,1,0)&np.roll(inner,-1,0)&np.roll(inner,1,1)&np.roll(inner,-1,1)
                pixels[inner]=np.clip(inside_color*(.90+j*.036),0,255)
        else:pixels[mask]=tone
    if kind=='buffalo' and part=='Hide':
        # The complete demo coat uses the same region-safe UV as children's ink.
        for item in definition['parts']:
            pixels[polygon_mask(item['points'],w,h)]=rgb(definition['palette'][item['color']])
        hoof=(zz<.118+.012*np.cos(xx*25))
        pixels[hoof]=rgb('#4b3c35')
        lines=definition['details'];eyes=definition['eyes']
    if kind in LAND and (part=='Body' or part.endswith('Leg')):
        # Hoof walls, nail plates and paw creases remain inside the actual printed feet.
        feet=[LAND[kind][0],LAND[kind][1]]
        if part!='Body':
            points=next(p['points'] for p in definition['parts'] if p['name']==part)
            bottom=min(p[1] for p in points)
            tips=[x for x,z in points if z<bottom+.055]
            feet=[(min(tips)+max(tips))*.5]
        for fx in feet:
            toe=xx-fx
            foot=(abs(toe)<.22)&(zz<.23)
            if kind in ('zebra','buffalo'):
                top=.155+.025*np.cos(toe*13)-.028*toe
                pixels[foot&(zz<top)]=rgb('#635753' if kind=='buffalo' else '#525466')
                pixels[foot&(zz<top)&(zz>top-.010)]=rgb('#918477')
            elif kind in ('elephant','rhino'):
                for dx in (-.052,.047,.123):
                    nail=((toe-dx)/.039)**2+((zz-.085)/.045)**2<1
                    pixels[foot&nail]=rgb('#c2c0ad')
            else:
                for dx in (.015,.095):
                    cleft=(abs(toe-dx-.20*(zz-.09))<.005)&(zz<.115)&(zz>.055)
                    pixels[foot&cleft]=rgb('#a88257')
    if kind=='eagle' and part.startswith('Wing_'):
        # Fine shafts fan towards the traced feather tips, inside each inked wing.
        near=part=='Wing_Near'
        ax,az=(-.11,1.09) if near else (.22,.82)
        tips=[(-.86,1.91),(-1.12,1.84),(-1.26,1.63),(-1.27,1.40),(-1.18,1.17),(-1.03,.99),(-.86,.85)] if near else [(1.23,.58),(1.18,.42),(1.09,.27),(.87,.16),(.61,.16),(.41,.21)]
        for tx,tz in tips:
            dx,dz=tx-ax,tz-az
            u=((xx-ax)*dx+(zz-az)*dz)/(dx*dx+dz*dz)
            distance=abs((xx-ax)*dz-(zz-az)*dx)/math.hypot(dx,dz)
            blend=np.clip(1-distance/.014,0,1)*np.clip((u-.28)*4,0,1)*np.clip((1-u)*5,0,1)*.23
            pixels[:]=(pixels*(1-blend[...,None])+np.array(rgb('#364f74'))*blend[...,None]).astype(np.uint8)

    def disc(x,y,rx,ry,color):
        left,right=max(0,int(x-rx-2)),min(w,int(x+rx+3))
        top,bottom=max(0,int(y-ry-2)),min(h,int(y+ry+3))
        yy,xx=np.mgrid[top:bottom,left:right]
        d=np.sqrt(((xx+.5-x)/rx)**2+((yy+.5-y)/ry)**2)
        a=np.clip((1-d)*min(rx,ry)+.5,0,1)[:,:,None]
        pixels[top:bottom,left:right]=pixels[top:bottom,left:right]*(1-a)+np.array(rgb(color))*a
    # A restrained value shift follows the coat down into the belly.
    shade=(.93+.09*np.clip((zz-.16)/1.57,0,1))[...,None]
    pixels[:]=np.clip(pixels*shade,0,255)
    for line in lines:
        pts=[((x/3.3+.5)*w,(.5-y/2.112)*h) for x,y in line['points']]
        radius=max(.8,line['width']*w/3.3*.5)
        for a,b in zip(pts,pts[1:]):
            count=max(1,math.ceil(math.dist(a,b)*1.5))
            for i in range(count+1):
                t=i/count
                disc(a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,radius,radius,'#425052')
    for e in eyes:
        x=(e['x']/3.3+.5)*w;y=(.5-e['y']/2.112)*h
        rx=e['rx']*w/3.3;ry=e['ry']*h/2.112
        disc(x,y,rx,ry,'#333c3e')
        disc(x-rx*.28,y-ry*.33,rx*.24,rx*.24,'#fff9e6')
    name=kind+' / '+part
    m=bpy.data.materials.new(name);m.use_nodes=True
    bsdf=m.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Roughness'].default_value=.87
    bsdf.inputs['Specular IOR Level'].default_value=.18
    def chunk(tag,data):
        return struct.pack('>I',len(data))+tag+data+struct.pack('>I',zlib.crc32(tag+data)&0xffffffff)
    raw=b''.join(b'\x00'+row.tobytes() for row in pixels)
    png=b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',w,h,8,2,0,0,0))+chunk(b'IDAT',zlib.compress(raw))+chunk(b'IEND',b'')
    with tempfile.TemporaryDirectory() as directory:
        path=Path(directory)/'coat.png';path.write_bytes(png)
        image=bpy.data.images.load(str(path));image.name=name;image.pack()
    tex=m.node_tree.nodes.new('ShaderNodeTexImage');tex.image=image
    m.node_tree.links.new(tex.outputs['Color'],bsdf.inputs['Base Color'])
    if kind=='buffalo' and part=='Hide':
        uv=m.node_tree.nodes.new('ShaderNodeUVMap');uv.uv_map='Drawing'
        m.node_tree.links.new(uv.outputs['UV'],tex.inputs['Vector'])
    return m


class PaperAnimal:
    def __init__(self,root,kind,definition,data):
        self.root,self.kind,self.d,self.data=root,kind,definition,data
        self.parts={p['name']:p for p in definition['parts']}
        self.merged={'lion':{'Face':'Mane','Nose':'Mane'},'zebra':{'Muzzle':'Body'},'buffalo':{'Muzzle':'Body','Cape':'Body'},'eagle':{'Ruff':'Body'}}.get(kind,{})
        self.regions=ColourRegions(kind,definition,self.merged)
        self.relief=np.zeros((384,600),dtype=float)

        self.joints={};self.surfaces={};self.meshes=[]
        self.materials={}
        self.far_depth={}
        self.bone('Rest',(0,0,0))
        self.land=kind in LAND
        if self.land:
            self.legs()
            neck={'elephant':(.41,1.38),'rhino':(.43,1.17),'lion':(.33,1.16),'zebra':(.56,1.37),'pangolin':(.86,.69),'buffalo':(.48,1.24)}[kind]
            self.bone('LookHead',(neck[0],0,neck[1]),'Rest')
            if kind=='elephant':self.bone('TrunkTip',(.94,0,1.01),'LookHead')
            if kind=='pangolin':self.bone('TailBase',(-.53,0,.50),'Rest')
        elif kind=='eagle':self.bone('LookHead',(.29,0,1.12),'Rest')
        self.decorations=defaultdict(list)
        self.lines=defaultdict(list)
        self.eyes=defaultdict(list)
        for p in definition['parts']:
            if p['name'] in self.merged:
                self.decorations[self.merged[p['name']]].append(p)
            if p['name'].startswith('Scale_'):
                self.decorations['Body'].append(p)
                mask=polygon_mask(p['points'],600,384)
                for inset in range(6):
                    self.relief[mask]+=.004
                    mask=mask&np.roll(mask,1,0)&np.roll(mask,-1,0)&np.roll(mask,1,1)&np.roll(mask,-1,1)
            if p['name'].startswith('Pattern_'):
                x=sum(x for x,y in p['points'])/len(p['points'])
                y=sum(y for x,y in p['points'])/len(p['points'])
                self.decorations[self.visible_part(x,y)].append(p)
        for l in definition['details']:
            x,y=l['points'][len(l['points'])//2];self.lines[self.visible_part(x,y)].append(l)
        for e in definition['eyes']:
            self.eyes[self.visible_part(e['x'],e['y'])].append(e)

    def visible_part(self,x,y):
        for name,p in reversed(self.parts.items()):
            if not name.startswith(('Pattern_','Scale_')) and inside((x,y),p['points']):return self.merged.get(name,name)
        return 'Body'

    def bone(self,name,position,parent=None,extras=None):
        self.joints[name]=(position,parent,extras or {})

    def legs(self):
        rear,front,hip,stance=LAND[self.kind]
        self.limbs=[]
        for i in range(4):
            p=self.parts['FarHindLeg' if i%2==0 else 'FarFrontLeg']['points']
            if self.kind=='buffalo':
                leg=('NearHindLeg','NearFrontLeg','FarHindLeg','FarFrontLeg')[i]
                pts=self.parts[leg]['points']
                base=min(v[1] for v in pts)
                xs=[x for x,z in pts if z<base+.055]
                x=(min(xs)+max(xs))/2
            elif i<2:
                x=rear if i==0 else front
                pts=[v for v in self.parts['Body']['points'] if abs(v[0]-x)<.25]
            else:
                minimum=min(v[1] for v in p)
                tips=[v[0] for v in p if v[1]<minimum+.07]
                x=(min(tips)+max(tips))/2;pts=p
            floor=min(v[1] for v in pts)+1
            y=(-1 if i<2 else 1)*stance
            h,k,a=[f'Walk{joint}_{self.kind}_{i}' for joint in ['Hip','Knee','Ankle']]
            ankle=floor+.075
            upper=(hip-ankle)*.52;lower=hip-ankle-upper
            self.bone(h,(x,y,hip),'Rest',dict(upperLength=upper,lowerLength=lower,footHeight=.075))
            self.bone(k,(x,y,hip-upper),h);self.bone(a,(x,y,ankle),k)
            self.limbs.append((x,hip,upper,ankle,h,k,a))

    def leg_weights(self,i,z):
        x,hip,upper,ankle,h,k,a=self.limbs[i]
        thigh=smooth(hip+.22,hip-.10,z)
        shin=smooth(hip-upper+.095,hip-upper-.095,z)
        foot=smooth(ankle+.075,ankle-.018,z)
        return {'Rest':1-thigh,h:thigh*(1-shin),k:thigh*shin*(1-foot),a:thigh*shin*foot}

    def material(self,name,color):
        key=name if name=='Hide' or self.decorations[name] or self.lines[name] or self.eyes[name] else color
        if key not in self.materials:
            self.materials[key]=paint_material(self.kind,name,color,self.d,self.decorations[name],self.lines[name],self.eyes[name])
        return self.materials[key]

    def support(self,name,x,z,side=-1):
        tree=self.surfaces.get(name)
        if not tree:return 0
        loc=tree.ray_cast(Vector((x,side*3,z)),Vector((0,-side,0)))[0]
        return abs(loc.y) if loc else 0

    def mesh(self,name,spec,vertices,weights,paper,faces,face_regions=None):
        color=self.d['palette'][spec['color']]
        mesh=bpy.data.meshes.new(name)
        mesh.from_pydata(vertices,[],faces);mesh.update()
        obj=bpy.data.objects.new('Paint_'+name,mesh);bpy.context.scene.collection.objects.link(obj)
        obj.parent=self.root
        mat=self.material(name,color);mesh.materials.append(mat)
        # The source projection is authoritative on all visible coloured surfaces.
        uv=mesh.uv_layers.new(name='Paper')
        for loop in mesh.loops:uv.data[loop.index].uv=paper[loop.vertex_index]
        region=name if name in self.regions.ids else None
        drawn=mesh.uv_layers.new(name='Drawing')
        projections={}
        visible_ink=None
        if face_regions:
            # On the visible flank the entire welded skin is one drawing surface.
            # A crease can belong to a leg in 3D and to the chest on the sheet.
            # Keep the projection there. Extend regional colour on occluded skin.
            tree=BVHTree.FromPolygons(vertices,faces)
            ids={self.regions.ids[n] for n in set(face_regions)}
            visible_ink=[]
            for (x,y,z),(u,v) in zip(vertices,paper):
                loc=tree.ray_cast(Vector((x,-2,z)),Vector((0,1,0)))[0]
                region_id=self.regions.regions[min(255,max(0,int((1-v)*256))),min(399,max(0,int(u*400)))]
                visible_ink.append(loc is not None and abs(loc.y-y)<.018 and region_id in ids)
        if face_regions:
            for region_name in set(face_regions):
                projections[region_name]=self.regions.project_region(region_name,paper)
        if region:
            mapped=self.regions.project_region(region,paper)
        else:mapped=paper
        for face in mesh.polygons:
            if face_regions:
                region=face_regions[face.index]
                mapped=projections[region]
            indices=list(face.vertices)
            local=[mapped[i] for i in indices]
            if region and any(mapped[i]!=paper[i] for i in indices):
                local=self.regions.triangle_safe(region,local)
            if visible_ink:
                local=[paper[i] if visible_ink[i] else coord for i,coord in zip(indices,local)]
            for loop,coord in zip(face.loop_indices,local):drawn.data[loop].uv=coord
        mesh.uv_layers.active_index=0
        groups={}
        for i,influences in enumerate(weights):
            for joint,weight in influences.items():
                if weight<.00001:continue
                if joint not in groups:groups[joint]=obj.vertex_groups.new(name=joint)
                groups[joint].add([i],weight,'REPLACE')
        bm=bmesh.new();bm.from_mesh(mesh)
        bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=.000008)
        if self.land and name in ('Body','FarHindLeg','FarFrontLeg','Mane','Face'):
            # Polish depth alone; the sheet contour and every UV stay fixed.
            for _ in range(3):
                bmesh.ops.smooth_vert(bm,verts=list(bm.verts),factor=.38,use_axis_x=False,use_axis_y=True,use_axis_z=False)
        bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(mesh);bm.free()
        for f in mesh.polygons:f.use_smooth=True
        self.meshes.append(obj)
        if name in ('Body','Mane','Face'):self.surfaces[name]=BVHTree.FromPolygons(vertices,faces)

    def lion_head(self):
        # A single surface for the cheek, ear, ruff and muzzle. Their borders
        # constrain the triangulation and are also the borders of the printed ink.
        from mathutils.geometry import delaunay_2d_cdt
        names=('Mane','Face','Nose')
        knots=[];loops=[];sources=[]
        for name in names:
            points=self.parts[name]['points']
            first=len(knots)
            knots.extend(Vector((x,y+1)) for x,y in points)
            loops.append(list(range(first,len(knots))))
            src=next(m for m in self.data['meshes'] if m['name']=='Paint_'+name)
            sources.append(BVHTree.FromPolygons(src['vertices'],src['faces']))
        for x in np.arange(-.16,1.30,.032):
            for z in np.arange(.47,2.0,.032):knots.append(Vector((x,z)))
        points,_,triangles,_,_,owners=delaunay_2d_cdt(knots,[],loops,0,.000005)
        used=[t for t,labels in zip(triangles,owners) if labels]
        ids=sorted({i for tri in used for i in tri});remap={v:i for i,v in enumerate(ids)}
        faces=[tuple(remap[i] for i in tri) for tri in used]
        edges=defaultdict(int)
        for tri in faces:
            for a,b in zip(tri,tri[1:]+tri[:1]):edges[tuple(sorted((a,b)))]+=1
        boundary={i for edge,count in edges.items() if count==1 for i in edge}
        vertices=[];paper=[]
        for side in [-1,1]:
            for idx,i in enumerate(ids):
                x,z=points[i]
                radii=[]
                for tree in sources:
                    hit=tree.ray_cast(Vector((x,-2,z)),Vector((0,1,0)))[0]
                    radii.append(abs(hit.y) if hit else 0)
                a,b,c=radii
                a*=1.27+.055*math.sin(9*math.atan2(z-1.31,x-.60))
                b*=1.06
                overlap=max(0,.07-abs(a-b))
                radius=max(a,b,c)+overlap*overlap/.28
                torso=self.support('Body',x,z)
                radius=max(radius,torso+.029 if torso else 0)
                if idx in boundary:radius=torso+.029 if torso else 0
                vertices.append((x,side*radius,z));paper.append((.5+x/3.3,.5+(z-1)/2.112))
        n=len(ids)
        faces+= [tuple(n+i for i in reversed(tri)) for tri in faces]
        faces.extend((a,b,n+b,n+a) for (a,b),count in edges.items() if count==1)
        self.mesh('Mane',{'color':'mane'},vertices,[{'LookHead':1}]*len(vertices),paper,faces)

    def land_piece(self,name,spec):
        points=spec['vertices'];n=len(points)//2;raw=spec['faces']
        near,front,hip,stance=LAND[self.kind]
        half=max(abs(p[1]) for p in points)
        for side in ([-1,1] if spec['mirror'] else [-1]):
            verts=[];weights=[];paper=[]
            for j,(x,y,z) in enumerate(points):
                paper.append((.5+x/3.3,.5+(z-1)/2.112))
                w={'Rest':1}
                if name=='Body':
                    i=0 if abs(x-near)<abs(x-front) else 1
                    center=near if i==0 else front
                    limb=smooth(hip+.18,hip-.13,z)*(1-smooth(.18,.37,abs(x-center)))
                    # The near leg blends into its shoulder. Its far wall turns
                    # into the belly, leaving actual space between all four feet.
                    width=half
                    if self.kind=='elephant':width*=1-.77*smooth(.61,1.04,x)
                    if self.kind=='rhino':width*=1-.52*smooth(.64,1.31,x)
                    if self.kind=='zebra':width*=1-.40*smooth(.46,1.18,x)
                    if self.kind=='pangolin':width*=.4+.6*smooth(-1.42,-.43,x)*(1-.72*smooth(.80,1.40,x))
                    haunch=math.exp(-((x-near)/.29)**2-((z-hip-.12)/.32)**2)
                    shoulder=math.exp(-((x-front)/.25)**2-((z-hip-.20)/.30)**2)
                    width*=.95+.12*haunch+.11*shoulder
                    thickness=(1-limb)*width+limb*({'elephant':.155,'rhino':.15,'buffalo':.13,'zebra':.095,'lion':.118,'pangolin':.105}[self.kind])
                    profile=abs(y)/half
                    lower=smooth(.36,.13,z)*limb
                    thickness*=1+lower*(.17-.23*math.exp(-((z-.194)/.050)**2))
                    if self.kind=='pangolin':
                        px=min(599,max(0,int((.5+x/3.3)*600)))
                        py=min(383,max(0,int((.5-(z-1)/2.112)*384)))
                        thickness+=self.relief[py,px]
                    grooves=sum(math.exp(-((x-center-dx)/.013)**2) for dx in (.015,.095))
                    thickness-=.017*grooves*smooth(.17,.08,z)*limb
                    y=math.copysign(thickness*profile**.94,y)-stance*limb
                    w=self.leg_weights(i,z)
                    influence=1-smooth(.21,.40,abs(x-center))
                    w={k:v*influence for k,v in w.items()}
                    w['Rest']+=1-influence
                elif name in ('FarHindLeg','FarFrontLeg'):
                    i=2 if name=='FarHindLeg' else 3
                    y=stance+(y-self.far_depth[name])*(.86+.14*smooth(.25,.12,z))
                    w=self.leg_weights(i,z)
                elif name in ('Ear','FarEar'):
                    depth=self.support('Body',x,z,1 if name=='FarEar' else side)
                    anchor=max(.18 if self.kind in ('zebra','rhino') else .24,depth)
                    rel=abs(points[j%n][1]-points[j%n+n][1])*.5
                    y=(1 if name=='FarEar' else side)*(anchor+.016+rel*(.42 if j<n else -.45))
                elif name=='Face':
                    # The visible face is the outer skin of the cheek. Keep it
                    # above the mane/armour wherever the paper shapes overlap.
                    support=max(self.support('Mane',x,z),self.support('Body',x,z))
                    y=(-1 if j<n else 1)*(max(abs(y)*1.02,support+.004)+.14*abs(y))
                elif name=='Tail':
                    w={'TailBase':1}
                if name not in ('Tail','FarHindLeg','FarFrontLeg'):
                    neck=self.joints['LookHead'][0][0]
                    head=smooth(neck-.22,neck+.28,x)
                    if name=='Body':head*=smooth(hip-.05,hip+.42,z) if self.kind!='pangolin' else smooth(.65,1.0,x)
                    if name in ('Mane','Ear','FarEar','Face','Nose','Horn','HornNear','HornFar'):
                        head=1 if name!='Mane' or self.kind=='lion' else head
                    w={k:v*(1-head) for k,v in w.items()}
                    w['LookHead']=head
                    if self.kind=='elephant' and name=='Body':
                        curl=smooth(.94,1.39,x)
                        w={k:v*(1-curl) for k,v in w.items()};w['TrunkTip']=curl
                    if self.kind=='pangolin' and name=='Body':
                        tail=1-smooth(-.82,-.35,x)
                        w={k:v*(1-tail) for k,v in w.items()};w['TailBase']=tail
                verts.append((x,y,z));weights.append(w)
            self.mesh(name,spec,verts,weights,paper,raw)

    def flyer(self,name,spec):
        pts=spec['vertices'];n=len(pts)//2
        wing=name.startswith('Wing_')
        bird=self.kind=='eagle'
        def body(x,y,z):
            if bird:
                dx,dz=x+.02,z-.93
                return (.925*dx+.380*dz,y*(.89+.11*smooth(.63,1.22,z)),1.04-.380*dx+.925*dz)
            return ((z-1)*.83,-x,1.04-y+.046*x*x)
        if wing:
            sign=1 if name in ('Wing_Near','Wing_Right','Wing_LowerRight') else -1
            if bird:
                near=name=='Wing_Near'
                ux,uz=(-.63,.777) if near else (.924,-.383)
                vx,vz=(.777,.63) if near else (.383,.924)
                px,pz=spec['pivot']
                span=[(x-px)*ux+(z-pz)*uz for x,y,z in pts]
                low,high=min(span),max(span)
                joint='Wing_'+('Near' if near else 'Far')
                wrist='FlightWrist_'+('Near' if near else 'Far')
                self.bone(joint,(.038,-sign*.12,1.115),'Rest',{'flapSide':sign})
                self.bone(wrist,(-.013,-sign*.87,1.148),joint,{'flapSide':sign})
            else:
                joint=name
                self.bone(joint,body(spec['pivot'][0],0,spec['pivot'][1]),'Rest',{'flapSide':sign})
        verts=[];weights=[];paper=[]
        for j,(x,y,z) in enumerate(pts):
            paper.append((.5+x/3.3,.5+(z-1)/2.112))
            w={'Rest':1}
            if bird and wing:
                t=(span[j]-low)/(high-low)
                chord=(x-px)*vx+(z-pz)*vz
                shell=(pts[j%n+n][1]-pts[j%n][1])*.5
                v=(.102+.80*chord-.055*t,-sign*(.043+1.52*t),1.075+.072*math.sin(math.pi*t)+.075*chord+(.54 if j<n else -.54)*shell)
                blend=smooth(.40,.62,t)
                w={joint:1-blend,wrist:blend}
            else:
                v=body(x,y,z)
                if wing:w={joint:1}
                elif name=='Tail':w={'TailBase':1}
                elif bird:
                    look=smooth(.06,.50,x)*smooth(.89,1.20,z)
                    w={'Rest':1-look,'LookHead':look}
            verts.append(v);weights.append(w)
        self.mesh(name,spec,verts,weights,paper,spec['faces'])

    def buffalo(self):
        skin=self.data['skin']
        paper=[];weights=[]
        for x,y,z in skin['vertices']:
            paper.append((.5+x/3.3,.5+(z-1)/2.112))
            i=(0 if x<-.33 else 1)+(0 if y<0 else 2)
            leg=self.leg_weights(i,z)
            # Inside the chest and pelvis, share more load with the stationary spine.
            lateral=smooth(.10,.24,abs(y))
            influence=1-smooth(.67,1.24,z)*(1-lateral)
            head=smooth(.45,.77,x)*smooth(.61,1.01,z)
            w={k:v*influence*(1-head) for k,v in leg.items()}
            w['Rest']+=(1-influence)*(1-head);w['LookHead']=head
            weights.append(w)
        self.mesh('Hide',{'color':'body'},skin['vertices'],weights,paper,skin['faces'],skin['regions'])
        self.surfaces['Body']=BVHTree.FromPolygons(skin['vertices'],skin['faces'])
        for spec in self.data['meshes']:
            name=spec['name'][6:]
            if name not in ('Tail','HornNear','HornFar','Ear'):continue
            if name=='Tail':
                root=max(spec['vertices'],key=lambda v:v[0]);self.bone('TailBase',(root[0],0,root[2]),'Rest')
                self.land_piece(name,spec)
            elif name=='Ear':
                self.land_piece(name,spec)
            else:
                points=spec['vertices'];n=len(points)//2
                near=name=='HornNear';side=-1 if near else 1
                root=min(points,key=lambda v:v[2])
                depth=self.support('Body',root[0],root[2]+.025,side)
                verts=[];uv=[]
                for j,(x,y,z) in enumerate(points):
                    relief=abs(points[j%n][1]-points[j%n+n][1])*.5
                    travel=smooth(root[2],root[2]+.22,z)
                    center=side*(depth-.03+.25*travel)
                    verts.append((x,center+(-1 if j<n else 1)*relief,z))
                    uv.append((.5+x/3.3,.5+(z-1)/2.112))
                self.mesh(name,spec,verts,[{'LookHead':1}]*len(verts),uv,spec['faces'])
        self.armature()

    def build(self):
        if self.kind=='buffalo':
            self.buffalo()
            return
        # The source far legs carry drawing-space offsets for their original pose.
        for spec in self.data['meshes']:
            name=spec['name'].removeprefix('Paint_')
            if name.startswith('Far') and name.endswith('Leg'):
                depths=[v[1] for v in spec['vertices']]
                self.far_depth[name]=(min(depths)+max(depths))*.5
            if name=='Tail':
                tip=max(spec['vertices'],key=lambda p:p[0])
                self.bone('TailBase',tuple(tip) if self.land else (-.42,0,1.04),'Rest')
            if name.startswith(('Pattern_','Scale_')) or name in self.merged:
                # The outer antenna dots are physical tips, not floating wing inlays.
                continue
            if self.kind=='lion' and name=='Mane':self.lion_head()
            elif self.land:self.land_piece(name,spec)
            else:self.flyer(name,spec)
        if self.kind=='butterfly':self.antennae()
        self.armature()

    def antennae(self):
        for i,line in enumerate(self.d['details'][:2]):
            points=line['points']
            verts=[];paper=[];faces=[]
            for j,(x,y) in enumerate(points):
                radius=.009+.007*(j/(len(points)-1))**6
                for k in range(8):
                    t=k*math.tau/8
                    verts.append((y*.83,-x+radius*math.cos(t),1.10+.17*j/len(points)+radius*math.sin(t)))
                    paper.append((.5+x/3.3,.5+y/2.112))
                if j:
                    for k in range(8):
                        a=(j-1)*8+k;b=(j-1)*8+(k+1)%8
                        faces.append((a,b,b+8,a+8))
            self.mesh('Antenna'+str(i),{'color':'ink'},verts,[{'Rest':1}]*len(verts),paper,faces)
            tip=self.parts['Pattern_'+str(10+i)]
            poly=tip['points'];cx=sum(x for x,y in poly)/len(poly);cy=sum(y for x,y in poly)/len(poly)
            vertices=[];uv=[];faces=[]
            for row,(scale,lift) in enumerate([(.01,-.025),(.83,-.018),(1,0),(.81,.018),(.01,.025)]):
                for j,(x,y) in enumerate(poly):
                    xx=cx+(x-cx)*scale;yy=cy+(y-cy)*scale
                    vertices.append((yy*.83,-xx,1.263+lift));uv.append((.5+xx/3.3,.5+yy/2.112))
                    if row:
                        a=(row-1)*len(poly)+j;b=(row-1)*len(poly)+(j+1)%len(poly)
                        faces.append((a,b,b+len(poly),a+len(poly)))
            self.mesh('FeelerTip'+str(i),{'color':'spot'},vertices,[{'Rest':1}]*len(uv),uv,faces)

    def armature(self):
        data=bpy.data.armatures.new('Reference skeleton')
        rig=bpy.data.objects.new('Rig_'+self.kind,data);bpy.context.scene.collection.objects.link(rig);rig.parent=self.root
        bpy.context.view_layer.objects.active=rig;rig.select_set(True);bpy.ops.object.mode_set(mode='EDIT')
        for name,(position,parent,_) in self.joints.items():
            bone=data.edit_bones.new(name);bone.head=position;bone.tail=Vector(position)+Vector((0,0,.10))
            if parent:bone.parent=data.edit_bones[parent]
        bpy.ops.object.mode_set(mode='OBJECT')
        for name,(_,_,extras) in self.joints.items():
            for k,v in extras.items():data.bones[name][k]=v
        for mesh in self.meshes:
            mesh.parent=rig
            mod=mesh.modifiers.new('Pose without moving paper UVs','ARMATURE');mod.object=rig


def bake_contact_shading(root):
    """Bake short-range ambient occlusion into vertices for inexpensive mobile lighting."""
    from mathutils.bvhtree import BVHTree
    bpy.context.view_layer.update()
    objects=[o for o in root.children_recursive if o.type=='MESH']
    vertices=[];faces=[]
    for o in objects:
        offset=len(vertices)
        vertices.extend(o.matrix_world@v.co for v in o.data.vertices)
        faces.extend(tuple(offset+i for i in face.vertices) for face in o.data.polygons)
    tree=BVHTree.FromPolygons(vertices,faces)
    hemisphere=[]
    for k in range(14):
        c=(k+.5)/14
        r=math.sqrt(1-c)
        hemisphere.append((r*math.cos(k*2.39996),r*math.sin(k*2.39996),math.sqrt(c)))
    for o in objects:
        mesh=o.data
        colors=mesh.color_attributes.new(name='Ambient contact',type='BYTE_COLOR',domain='POINT')
        for v in mesh.vertices:
            n=v.normal
            tangent=n.orthogonal().normalized();bitangent=n.cross(tangent)
            point=o.matrix_world@v.co+n*.007
            occ=0
            for x,y,z in hemisphere:
                _,_,_,d=tree.ray_cast(point,tangent*x+bitangent*y+n*z,.23)
                if d is not None:occ+=(1-d/.23)**2
            ambient=1-.47*occ/len(hemisphere)
            colors.data[v.index].color=(ambient,ambient**1.04,ambient**1.085,1)
