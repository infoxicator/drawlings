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
from mathutils.kdtree import KDTree
import numpy as np

from colour_regions import ColourRegions
from drawing_atlas import DrawingAtlas
from face_sculpt import Sections, WIDTHS
from walking_skin import walking_skin

# Rear/front sole centres, height of the limb attachments and half stance.
LAND={
    'elephant':(-.94,.055,.69,.30), 'rhino':(-.93,.078,.69,.30),
    'lion':(-.865,.305,.80,.225),'zebra':(-.76,.211,.61,.21),
    'buffalo':(-.98,.17,1.04,.272),'pangolin':(-.39,.51,.39,.225),
}

# Fractions of standing leg height from socket to elbow/stifle and from
# wrist/hock to sole, followed by the two joint offsets along the body.
# Fore and hind proportions are authored independently for each silhouette.
LEG_SECTIONS={
    'elephant':((.42,.21,.048,.035),(.37,.26,.035,.021)),
    'rhino':((.40,.26,.085,.052),(.36,.28,.051,.030)),
    'buffalo':((.38,.32,.115,.071),(.33,.33,.062,.035)),
    'lion':((.48,.28,.143,.072),(.38,.22,.081,.036)),
    'zebra':((.36,.37,.116,.079),(.33,.34,.073,.042)),
    'pangolin':((.40,.22,.114,.066),(.38,.19,.096,.041)),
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


def mane_locks(x,z):
    """Broad locks sweep back from the crown and down from the cheeks."""
    relief=0.
    for root_x,root_z,tip_x,tip_z,bend,width in (
        (.65,1.85,.14,1.69,.065,.10),(.49,1.69,-.04,1.43,.09,.10),
        (.39,1.54,-.08,1.17,.065,.12),(.49,1.41,.025,.97,.055,.115),
        (.59,1.32,.24,.77,-.015,.11),(.69,1.24,.43,.75,-.045,.09)):
        t=np.clip((root_x-x)/(root_x-tip_x),0,1)
        center=root_z+(tip_z-root_z)*t+4*bend*t*(1-t)
        envelope=4*t*(1-t)
        relief+=envelope*np.exp(-((z-center)/(width*(.55+.45*envelope)))**2)
    return relief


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
    if kind=='lion' and part=='Mane':
        locks=mane_locks(xx,zz)
        light=np.clip((zz-.76)/1.1,0,1)
        pixels[:]=np.clip(pixels*(.84+.19*light+.095*locks)[...,None]
                          +np.array([4,7,1])*locks[...,None],0,255)
    if kind=='lion' and part=='NosePad':
        u=(1.23-xx)/.055
        v=(zz-1.161)/.027
        nostril=np.exp(-((u-.63)/.19)**2-((v-.08-.33*(u-.63))/.22)**2)
        pixels[:]=np.clip(pixels*(1+.12*np.clip(v,-1,1)-.58*nostril)[...,None],0,255)
    if kind=='buffalo' and part=='Hide':
        # The complete demo coat uses the same region-safe UV as children's ink.
        covered=np.zeros((h,w),dtype=bool)
        for item in definition['parts']:
            if item['name'] in ('Ear','HornNear','HornFar','Tail'):continue
            mask=polygon_mask(item['points'],w,h)
            pixels[mask]=rgb(definition['palette'][item['color']]);covered|=mask
        # Extrude the edge swatch for filtered texture samples on grazing angles.
        for _ in range(9):
            grown=covered.copy()
            for dy,dx in [(1,0),(-1,0),(0,1),(0,-1)]:
                take=np.roll(covered,(dy,dx),axis=(0,1))&~grown
                pixels[take]=np.roll(pixels,(dy,dx),axis=(0,1))[take]
                grown|=take
            covered=grown
        hoof=(zz<.118+.012*np.cos(xx*25))
        pixels[hoof]=rgb('#4b3c35')
        eyes=definition['eyes']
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
        self.atlas=DrawingAtlas(self.parts)
        self.merged={'lion':{'Nose':'Face','Chin':'Face','WhiskerPad':'Face','EarCup':'Face','TailTuft':'Tail'},'zebra':{'Muzzle':'Body'},'pangolin':{'Face':'Body'},'buffalo':{'Muzzle':'Body','Cape':'Body'},'eagle':{'Ruff':'Body'}}.get(kind,{})
        self.sections={name:(Sections(self.parts[name]['points']),np.asarray(values).T)
                       for (animal,name),values in WIDTHS.items() if animal==kind}
        self.regions=ColourRegions(kind,definition,self.merged)
        self.relief=np.zeros((384,600),dtype=float)

        self.joints={};self.surfaces={};self.surface_normals={};self.meshes=[]
        self.materials={}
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
            if p['name'] in self.merged and not (kind=='lion' and p['name']=='Nose'):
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
            # The 3D socket is above the rib cage even when the printed far
            # foot reaches forward. Bind each joint where it lies on the limb.
            socket=self.limbs[i%2][0] if i>=2 else x
            walking_ankle=self.limbs[i%2][3] if i>=2 and self.kind!='buffalo' else ankle
            sole=socket if self.kind!='buffalo' else x
            fore=i%2==1
            upper_part,distal_part,proximal_offset,distal_offset=LEG_SECTIONS[self.kind][int(fore)]
            span=hip-walking_ankle
            upper_drop=span*upper_part
            distal_drop=span*distal_part
            sign=-1 if fore else 1
            knee_x=sole+sign*span*proximal_offset
            distal_x=sole-sign*span*distal_offset
            distal_z=walking_ankle+distal_drop
            distal=f"Walk{'Carpus' if fore else 'Hock'}_{self.kind}_{i}"
            extra=dict(upperLength=upper_drop,lowerLength=span-upper_drop,footHeight=.075,
                       proximalLength=math.hypot(knee_x-socket,upper_drop),
                       middleLength=math.hypot(distal_x-knee_x,span-upper_drop-distal_drop),
                       distalLength=math.hypot(sole-distal_x,distal_drop))
            self.bone(h,(socket,y,hip),'Rest',extra)
            self.bone(k,(knee_x,y,hip-upper_drop),h)
            self.bone(distal,(distal_x,y,distal_z),k)
            self.bone(a,(sole,y,walking_ankle),distal)
            self.limbs.append((x,hip,upper,ankle,h,k,a))

    def leg_weights(self,i,z):
        x,hip,upper,ankle,h,k,a=self.limbs[i]
        if i>=2 and self.kind!='buffalo':upper,ankle=self.limbs[i%2][2:4]
        fore=i%2==1
        upper_part,distal_part,_,_=LEG_SECTIONS[self.kind][int(fore)]
        span=hip-ankle
        proximal_z=hip-span*upper_part
        distal_z=ankle+span*distal_part
        # Keep short legs' blend bands proportional so the wrist cannot
        # borrow the elbow's weights or rotate the planted sole.
        band=min(.082,span*.11)
        thigh=smooth(hip+.22,hip-.10,z)
        shin=smooth(proximal_z+band,proximal_z-band,z)
        cannon=smooth(distal_z+band,distal_z-band,z)
        foot=smooth(ankle+min(.065,band),ankle-.018,z)
        distal=f"Walk{'Carpus' if fore else 'Hock'}_{self.kind}_{i}"
        return {'Rest':1-thigh,h:thigh*(1-shin),k:thigh*shin*(1-cannon),
                distal:thigh*shin*cannon*(1-foot),a:thigh*shin*cannon*foot}

    def material(self,name,color,drawn=False):
        key=name if name=='Hide' or self.decorations[name] or self.lines[name] or self.eyes[name] else color
        if key not in self.materials:
            self.materials[key]=paint_material(self.kind,name,color,self.d,self.decorations[name],self.lines[name],self.eyes[name])
        if drawn and name!='Hide':
            if (key,'Drawing') not in self.materials:
                m=self.materials[key].copy()
                uv=m.node_tree.nodes.new('ShaderNodeUVMap');uv.uv_map='Drawing'
                tex=next(node for node in m.node_tree.nodes if node.type=='TEX_IMAGE')
                m.node_tree.links.new(uv.outputs['UV'],tex.inputs['Vector'])
                self.materials[(key,'Drawing')]=m
            return self.materials[(key,'Drawing')]
        return self.materials[key]

    def support(self,name,x,z,side=-1):
        tree=self.surfaces.get(name)
        if not tree:return 0
        loc=tree.ray_cast(Vector((x,side*3,z)),Vector((0,-side,0)))[0]
        return abs(loc.y) if loc else 0

    def mesh(self,name,spec,vertices,weights,paper,faces,face_regions=None):
        color=spec.get('swatch') or self.d['palette'][spec['color']]
        mesh=bpy.data.meshes.new(name)
        mesh.from_pydata(vertices,[],faces);mesh.update()
        obj=bpy.data.objects.new('Paint_'+name,mesh);bpy.context.scene.collection.objects.link(obj)
        obj.parent=self.root
        source=spec.get('source',name)
        fitted=name=='MuzzleFront' or name.startswith(('Eye','Pinna','Nostril','NosePad','NoseTip')) or (self.kind=='butterfly' and (name=='Head' or name.startswith('Antenna')))
        snout={'lion':('Face','Face',.69),'zebra':('Body','Muzzle',.94),'pangolin':('Body','Face',.96)}.get(self.kind)
        face_coat=snout and (name==snout[0] or self.kind=='pangolin' and name.startswith('Eye'))
        mat=self.material(source,color,fitted or face_coat);mesh.materials.append(mat)
        # The source projection is authoritative on all visible coloured surfaces.
        uv=mesh.uv_layers.new(name='Paper')
        reference=paper
        if fitted or name=='FarEar':
            reference=[]
            for x,y,z in vertices:
                if self.kind=='butterfly':px,pz=-y,1+x/.83
                elif self.kind=='eagle':
                    norm=.925**2+.38**2
                    px=(.925*x-.38*(z-1.04))/norm-.02
                    pz=(.38*x+.925*(z-1.04))/norm+.93
                else:px,pz=x,z
                reference.append((.5+px/3.3,.5+(pz-1)/2.112))
        for loop in mesh.loops:uv.data[loop.index].uv=reference[loop.vertex_index]
        region=spec.get('region',source)
        if region not in self.regions.ids:region=None
        mesh.uv_layers.new(name='Drawing')
        mesh.uv_layers.new(name='Crayon')
        mesh.attributes.new('paper_panel','INT','FACE')
        drawn=mesh.uv_layers['Drawing']
        crayon=mesh.uv_layers['Crayon']
        panel_ids=mesh.attributes['paper_panel']
        def panel_for(region_name):
            return self.atlas.panel(n for n in self.parts if self.merged.get(n,n)==region_name)
        ordinary_panel=panel_for(region) if region and not fitted else 0
        lion_flank=None
        if self.kind=='lion' and (name=='Face' or name.startswith('Pinna')):
            if not hasattr(self,'head_ink'):
                pieces=('Body','Face','Mane','Nose','Chin','WhiskerPad','EarCup')
                self.head_ink=ColourRegions('lion',self.d,{piece:'Head' for piece in pieces})
            lion_flank=self.head_ink.project_region('Head',reference,inset=True)
        projections={}
        visible_ink=None
        if face_regions:
            # On the visible flank the entire welded skin is one drawing surface.
            # A crease can belong to a leg in 3D and to the chest on the sheet.
            # Keep the projection there. Extend regional colour on occluded skin.
            tree=BVHTree.FromPolygons(vertices,faces)
            joined_names={n:'Hide' for n in set(face_regions)}
            joined_names.update({n:'Hide' for n,target in self.merged.items() if target=='Body'})
            # The revised sheets have narrow, individually drawn lower legs.
            # Measure the gutter in actual drawing pixels so the edge samples
            # interior pencil without stretching a small mark across the leg.
            size=(1000,640) if self.d.get('modelVersion',1)>=3 else None
            hide=ColourRegions(self.kind,self.d,joined_names,size=size)
            joined_panel=self.atlas.panel(joined_names)
            region_panels={n:panel_for(n) for n in sorted(set(face_regions))}
            flank=hide.project_region('Hide',paper,inset=True)
            visible_ink=[]
            for (x,y,z),(u,v) in zip(vertices,paper):
                loc=tree.ray_cast(Vector((x,-2,z)),Vector((0,1,0)))[0]
                visible_ink.append(loc is not None and abs(loc.y-y)<.018)
        if face_regions:
            for region_name in set(face_regions):
                projections[region_name]=self.regions.project_region(region_name,paper,inset=True)
        if region:
            # Extend interior ink around the ridge where the two flanks meet.
            mapped=self.regions.project_region(region,paper,inset=name in ('Body','Mane','Face','Head','Beak','Horn'))
        else:mapped=paper
        if face_coat:
            # The sagittal seam projects to the very edge of the outline.
            # Carry the coloured cheek over the ridge, including between
            # slightly different printed contours of the muzzle and head.
            regions=ColourRegions(self.kind,self.d,{'WhiskerPad':'Face','Chin':'Face','EarCup':'Face'} if self.kind=='lion' else None)
            cheek=regions.project_region(snout[1],paper,inset=True)
            mapped=[q if x>snout[2] and abs(y)<.15 and math.dist(p,q)<.019
                    else m for (x,y,z),p,q,m in zip(vertices,paper,cheek,mapped)]
            if self.kind=='pangolin':
                # The scale hood overlaps the printed cheek in profile. Its
                # far outline mustn't run back down the middle of the snout.
                mapped=[q if x>1.055 and z<.773 and abs(y)<.19 else m
                        for (x,y,z),q,m in zip(vertices,cheek,mapped)]
        if face_regions and face_coat:
            projections['Body']=mapped
        if name.startswith('Eye'):ordinary_panel=panel_for(region)
        if self.kind=='lion' and name=='NosePad':ordinary_panel=self.atlas.panel(['Nose'])
        for face in mesh.polygons:
            panel=ordinary_panel
            if face_regions:
                region=face_regions[face.index]
                mapped=projections[region]
                panel=region_panels[region]
            indices=list(face.vertices)
            local=[mapped[i] for i in indices]
            if region and any(mapped[i]!=paper[i] for i in indices):
                local=self.regions.triangle_safe(region,local)
            if visible_ink and sum(visible_ink[i] for i in indices)>=len(indices)/2:
                panel=joined_panel
                local=[flank[i] for i in indices]
                if any(flank[i]!=paper[i] for i in indices):
                    local=hide.triangle_safe('Hide',local)
            if lion_flank and face.center.y<-.055:
                local=[lion_flank[i] for i in indices]
            if face_coat and not name.startswith('Eye') and face.center.x>snout[2] and abs(face.center.y)<.19:panel=0
            panel_ids.data[face.index].value=panel
            for loop,i,coord in zip(face.loop_indices,indices,local):
                drawn.data[loop].uv=coord
                crayon.data[loop].uv=paper[i] if panel else coord
        mesh.uv_layers.active_index=0
        groups={}
        for i,influences in enumerate(weights):
            for joint,weight in influences.items():
                if weight<.00001:continue
                if joint not in groups:groups[joint]=obj.vertex_groups.new(name=joint)
                groups[joint].add([i],weight,'REPLACE')
        bm=bmesh.new();bm.from_mesh(mesh)
        if not face_regions:bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=.000008)
        if self.land and not face_regions and name in ('Body','Mane','Face'):
            # Polish depth alone; the sheet contour and every UV stay fixed.
            for _ in range(3):
                bmesh.ops.smooth_vert(bm,verts=list(bm.verts),factor=.38,use_axis_x=False,use_axis_y=True,use_axis_z=False)
        if self.kind=='lion' and name in ('Mane','Face'):
            supports=['Body'] if name=='Mane' else ['Mane','ManeLocks']
            for v in bm.verts:
                x,y,z=v.co
                coat=max(self.support(part,x,z) for part in supports)
                if coat:v.co.y=math.copysign(max(abs(y),coat+.014),y)
        bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
        if 'outward' in spec:
            normal=sum((f.normal*f.calc_area() for f in bm.faces),Vector())
            if normal.dot(Vector(spec['outward']))<0:bmesh.ops.reverse_faces(bm,faces=list(bm.faces))
        bm.to_mesh(mesh);bm.free()
        for f in mesh.polygons:f.use_smooth=True
        self.meshes.append(obj)
        if name in ('Body','Mane','ManeLocks','Face','Hide','Beak','MuzzleFront'):self.surfaces[name]=BVHTree.FromPolygons([v.co for v in mesh.vertices],[list(f.vertices) for f in mesh.polygons])
        if name in ('Body','Mane','Face','Hide','Beak') and self.kind!='butterfly':
            # The two drawn flanks have long, thin triangles where they
            # turn toward the nose. Average over a physical distance there
            # so the lighting follows the cheek instead of the tessellation.
            polygons=list(mesh.polygons)
            tree=KDTree(len(polygons))
            samples=[(f.normal.copy(),f.area) for f in polygons]
            for f in polygons:tree.insert(f.center,f.index)
            tree.balance()
            points=KDTree(len(mesh.vertices));normals=[]
            radius=.064 if self.kind in ('pangolin','eagle') else .092
            for v in mesh.vertices:
                n=v.normal.copy();x,y,z=v.co
                if face_regions or x>.22 and z>.36:
                    avg=Vector()
                    for _,idx,d in tree.find_range(v.co,radius):
                        other,area=samples[idx]
                        avg+=other*(area*(1-(d/radius)**2)**2*max(0,n.dot(other)))
                    if avg.length_squared:
                        n=n.lerp(avg.normalized(),.89 if face_regions else .92*smooth(.22,.48,x)).normalized()
                    center=.165*smooth(.91,1.48,x) if self.kind=='elephant' else 0
                    if n.x>.35:n.y*=smooth(0,.095,abs(y-center));n.normalize()
                points.insert(v.co,v.index);normals.append(n)
            points.balance();self.surface_normals[name]=(points,normals)
            mesh.normals_split_custom_set_from_vertices(normals)
        elif name=='MuzzleFront' or name.startswith(('Eye','Nostril','NoseTip','NosePad')):
            receiver='Face' if self.kind=='lion' else 'Hide' if self.kind=='buffalo' else 'Body'
            tree,skin_normals=self.surface_normals[receiver]
            normals=[]
            for v in mesh.vertices:
                neighbors=tree.find_n(v.co,4)
                skin=sum((skin_normals[i]/max(.00001,d*d) for _,i,d in neighbors),Vector()).normalized()
                normals.append(v.normal.lerp(skin,.32 if name=='NosePad' else .87).normalized())
            mesh.normals_split_custom_set_from_vertices(normals)
        return obj

    def face_width(self,name,x,z):
        section,widths=self.sections[name]
        return section.radius(x,z,widths)

    def eyes_in_relief(self,source):
        # Keep the iris in its exact paper position. A small convex temple
        # faces the flight/walking direction so the same ink reads head-on.
        eye=self.d['eyes'][0]
        cx,cz=eye['x'],1+eye['y']
        rx,rz=eye['rx'],eye['ry']
        to_model=self.eagle_profile if self.kind=='eagle' else lambda x,z:(x,z)
        lift={'buffalo':1.25,'eagle':1.18,'pangolin':1.06}.get(self.kind,.85)*rx
        for side in (-1,1):
            vertices=[];paper=[];faces=[]
            for j in range(64):
                a=j*math.tau/64;u=math.cos(a);v=math.sin(a)
                def point(r):
                    px,pz=cx+rx*u*r,cz+rz*v*r
                    x,z=to_model(px,pz)
                    return x,z,self.support(source,x,z,side),px,pz
                # Stop the surrounding coat before reaching the silhouette.
                limit=1
                for radius in np.linspace(1,2.7,24):
                    if point(radius)[2]<.005:break
                    limit=radius
                for ring in range(17):
                    r=max(.001,ring/8) if ring<=8 else 1+(limit-1)*(ring-8)/8
                    x,z,depth,px,pz=point(r)
                    if depth<=0:raise ValueError(f'{self.kind}: eye outside cheek')
                    fade=1-smooth(1,limit,r) if limit>1 else 1
                    brow=lift*(1.16-.78*u*min(1,r))*fade
                    dome=.008*max(0,1-r*r)
                    vertices.append((x,side*(depth+brow+dome+.0015),z))
                    paper.append((.5+px/3.3,.5+(pz-1)/2.112))
                    if ring:
                        i=j*17+ring;k=((j+1)%64)*17+ring
                        faces.append((i-1,k-1,k,i))
            spec={'color':'body','source':source,'region':'Body' if source=='Hide' else source,'outward':(1,side,0)}
            self.mesh('Eye'+('Near' if side<0 else 'Far'),spec,vertices,[{'LookHead':1}]*len(vertices),paper,faces)

    def nose_detail(self,name,source,center,width,height,swatch,shade=1.,triangle=False):
        # Fit a small pad or nostril to the actual forward-facing skin. The
        # sample coat has a swatch; a child's version uses the underlying ink.
        vertices=[];paper=[];faces=[]
        for ring in range(9):
            r=max(.0001,ring/8)
            for j in range(48):
                angle=j*math.tau/48;u,v=r*math.cos(angle),r*math.sin(angle)
                y=center[0]+width*u*((.89+.32*v) if triangle else 1)
                z=center[1]+height*v+(.18*height*abs(u) if triangle else -.20*height*u*(1 if center[0]>0 else -1))
                if self.kind=='elephant':
                    # Cast onto the upturned tip, clear of the forehead behind it.
                    x=1.465+.026*v
                    hit=self.surfaces[source].ray_cast(Vector((x,y,3)),Vector((0,0,-1)))[0]
                else:hit=self.surfaces[source].ray_cast(Vector((2.5,y,z)),Vector((-1,0,0)))[0]
                if hit is None:raise ValueError(f'{self.kind} {name}: missing face surface at {(y,z)}')
                x,z=hit.x,hit.z
                relief=.006+.019*(1-r*r) if triangle else .005*math.exp(-((r-.80)/.16)**2)
                if name=='NosePad':
                    d=((abs(u)-.63)/.19)**2+((v-.08-.33*(abs(u)-.63))/.22)**2
                    relief=.010+.007*(1-r*r)-.002*math.exp(-d)
                if self.kind=='elephant':vertices.append((x,y,z+.003+relief))
                else:vertices.append((x+.003+relief,y,z))
                if name=='NosePad':
                    # Both halves wrap the single nose on the paper.
                    px=1.23-.055*abs(u);pz=1.161+.027*v
                else:px,pz=x,z
                paper.append((.5+px/3.3,.5+(pz-1)/2.112))
                if ring:
                    i=(ring-1)*48+j;k=(ring-1)*48+(j+1)%48
                    faces.append((i,k,k+48,i+48))
        if name=='NosePad':
            # Continue the front pad around both sides of the muzzle using
            # the actual nose outline from the sheet. Keep its profile ink
            # visible above the whisker pads, including their rounded rims.
            section=Sections(self.parts['Nose']['points'],vertical=True)
            for side in (-1,1):
                start=len(vertices)
                for row in range(25):
                    z=section.lo+.00002+(section.hi-section.lo-.00004)*row/24
                    lo,hi=section.limits(z)
                    for col in range(25):
                        x=lo+(hi-lo)*col/24
                        cheek=max(self.support(part,x,z,side) for part in ('Face','MuzzleFront'))
                        vertices.append((x,side*(cheek+.004),z))
                        # The perimeter itself can be coloured with a pencil.
                        px=lo+(hi-lo)*(.012+.976*col/24)
                        paper.append((.5+px/3.3,.5+(z-1)/2.112))
                        if row and col:
                            i=start+row*25+col
                            faces.append((i-26,i-25,i,i-1))
        joint='TrunkTip' if self.kind=='elephant' else 'LookHead'
        spec={'swatch':swatch,'region':source if source!='Hide' else 'Body',
              'outward':(0,0,1) if self.kind=='elephant' else (1,0,0)}
        obj=self.mesh(name,spec,vertices,[{joint:1}]*len(vertices),paper,faces)
        obj['surfaceShade']=shade

    def face_details(self):
        source={'lion':'Face','buffalo':'Hide'}.get(self.kind,'Body')
        self.eyes_in_relief(source)
        if self.kind=='lion':
            self.lion_ears()
            self.lion_muzzle()
            self.nose_detail('NosePad',source,(0,1.166),.129,.050,'#765550',triangle=True)
        elif self.kind=='pangolin':
            self.nose_detail('NoseTip',source,(0,.494),.050,.029,'#726152',triangle=True)
        else:
            nares={'rhino':(.157,.936,.040,.025,'#716f73'),
                   'zebra':(.105,1.205,.031,.025,'#827770'),
                   'elephant':(.033,1.345,.019,.018,'#748e8f')}
            if self.kind in nares:
                offset,z,width,height,swatch=nares[self.kind]
                for sign in (-1,1):
                    lateral=sign*offset+(.165 if self.kind=='elephant' else 0)
                    self.nose_detail('Nostril'+('Near' if sign<0 else 'Far'),source,
                                     (lateral,z),width,height,swatch,.72)

    def lion_muzzle(self):
        # The side drawing has one smile. Unfold it onto the two whisker pads
        # using a frontal grid so the lip can turn under the nose continuously.
        curve=np.asarray(self.d['details'][0]['points'])[::-1]
        tree=self.surfaces['Face']
        vertices=[];paper=[];faces=[];rows=[]
        for z in np.linspace(.947,1.221,41):
            row=[]
            for y in np.linspace(-.232,.232,77):
                hit=tree.ray_cast(Vector((2,y,z)),Vector((-1,0,0)))[0]
                if hit is None or hit.x<1.005:
                    row.append(None)
                    continue
                across=abs(y)
                px=1.220-.82*across
                lip=np.interp(across,[0,.012,.048,.094,.145,.20,.232],
                              [1.128,1.088,1.056,1.043,1.044,1.052,1.055])
                delta=z-lip
                px-=.087*smooth(.004,.053,abs(delta))
                printed=np.interp(px,curve[:,0],curve[:,1])+1
                pz=printed+.051*math.tanh(delta/.051)
                border=max(smooth(.176,.232,across),smooth(1.204,1.221,z),1-smooth(.947,.980,z))
                px+=border*(hit.x-px);pz+=border*(z-pz)
                row.append(len(vertices))
                vertices.append((hit.x+.010,y,z))
                paper.append((.5+px/3.3,.5+(pz-1)/2.112))
            if rows:
                for i in range(len(row)-1):
                    face=(rows[-1][i],rows[-1][i+1],row[i+1],row[i])
                    if None not in face:faces.append(face)
            rows.append(row)
        self.mesh('MuzzleFront',{'source':'Face','color':'body','outward':(1,0,0)},
                  vertices,[{'LookHead':1}]*len(vertices),paper,faces)

    def lion_ears(self):
        for side in (-1,1):
            vertices=[];faces=[];paper=[]
            # A rolled pinna with a recessed inner cup, set into the ruff.
            for ring,(radius,forward) in enumerate([(.001,-.09),(.74,-.054),(1,.015),
                                                    (.95,.06),(.76,.068),(.62,.029),(.001,.017)]):
                for j in range(48):
                    a=j*math.tau/48
                    u=radius*math.cos(a);v=radius*math.sin(a)
                    x=.435+.86*forward-.115*u
                    y=side*(.460+.61*forward+.137*u+.040*v)
                    z=1.595+.155*v
                    vertices.append((x,y,z))
                    ink_x=.397-.121*u
                    ink_z=1.56+.127*v
                    paper.append((.5+ink_x/3.3,.5+(ink_z-1)/2.112))
                    if ring:
                        i=(ring-1)*48+j;k=(ring-1)*48+(j+1)%48
                        faces.append((i,k,k+48,i+48))
            self.mesh('Pinna'+('Near' if side<0 else 'Far'),{'color':'body','source':'Face'},
                      vertices,[{'LookHead':1}]*len(vertices),paper,faces)

    def horn(self,name,spec):
        section=Sections(self.parts[name]['points'],vertical=True)
        buffalo=self.kind=='buffalo'
        side=-1 if name=='HornNear' else 1
        if buffalo:
            root=min(spec['vertices'],key=lambda p:p[2])
            attachment=self.support('Body',root[0],root[2]+.025,side)-.015
        vertices=[];paper=[];faces=[]
        for ring in range(51):
            t=ring/50
            z=section.lo+.00001+t*(section.hi-section.lo-.00002)
            lo,hi=section.limits(z)
            radius=min((hi-lo)*.90,.178)*(1-.84*smooth(.32,1,t))
            center=0
            if buffalo:
                center=side*(attachment+.285*math.sin(1.76*t)+.023*t)
                radius=.076*(1-t)**.67*math.sqrt(min(1.,t/.095))
            for j in range(48):
                a=j*math.tau/48
                x=(hi+lo)*.5+(hi-lo)*.5*math.cos(a)
                vertices.append((x,center+radius*math.sin(a),z))
                paper.append((.5+x/3.3,.5+(z-1)/2.112))
                if ring:
                    i=(ring-1)*48+j;k=(ring-1)*48+(j+1)%48
                    faces.append((i,k,k+48,i+48))
        faces.extend((tuple(range(47,-1,-1)),tuple(range(50*48,51*48))))
        self.mesh(name,spec,vertices,[{'LookHead':1}]*len(vertices),paper,faces)

    def lion_head(self,name,spec):
        # Sculpt the neck ruff and the skull as independent closed surfaces.
        # The cheek can project forward around the ruff when seen head-on.
        vertices=[];paper=[]
        for x,y,z in spec['vertices']:
            paper.append((.5+x/3.3,.5+(z-1)/2.112))
            radius=self.face_width(name,x,z) if abs(y)>1e-6 else 0
            if name=='Mane':
                edge=min(1,abs(y)/.24)
                radius*=edge*(2-edge)*(1+.095*mane_locks(x,z))
                # Sweep a shallow part across the crown, fading at the paper contour.
                sweep=.57+.80*(z-1.70)+.095*math.copysign(1,y)
                part=math.exp(-((x-sweep)/.12)**2-((z-1.74)/.14)**2)
                radius*=1-.13*part
                # Narrow the collar behind each ear, then fan out below it.
                radius*=1-.23*math.exp(-((x-.47)/.21)**2-((z-1.60)/.15)**2)
                # Let the printed fringe drape onto the shoulder. If these
                # tips close at the centreline, the torso hides the outer
                # tufts and their ink appears to be a second mane on the ribs.
                shoulder=self.support('Body',x,z)
                if shoulder:radius=max(radius,shoulder+.012+.065*edge)
            elif radius:
                cheek=math.exp(-((x-.78)/.22)**2-((z-1.23)/.19)**2)
                pad=math.exp(-((x-1.12)/.14)**2-((z-1.065)/.09)**2)
                radius*=1+.12*cheek+.29*pad
            if name=='Face':
                # The cheek is in front of the ruff on the sheet. Seat its
                # rim in the fur so cheek marks stay on the moving cheek.
                ruff=max(self.support('Mane',x,z),self.support('ManeLocks',x,z))
                if ruff:radius=max(radius,ruff+.012+.045*min(1,abs(y)/.24))
            vertices.append((x,math.copysign(radius,y),z))
        self.mesh(name,spec,vertices,[{'LookHead':1}]*len(vertices),paper,spec['faces'])
        if name=='Mane':
            self.lion_mane_tufts(spec)

    def lion_mane_tufts(self,spec):
        # Root each tapered lock inside the collar. The tips turn back and
        # out around the cheeks and down the chest, following the printed ruff.
        locks=[
            ((.57,.10,1.77),(.40,.19,1.91),(.15,.29,1.78),.131,.069),
            ((.50,.31,1.69),(.34,.49,1.78),(.10,.53,1.60),.128,.070),
            ((.50,.39,1.48),(.36,.58,1.57),(.09,.626,1.40),.144,.086),
            ((.56,.40,1.37),(.39,.585,1.39),(.13,.61,1.15),.152,.081),
            ((.60,.365,1.23),(.45,.546,1.17),(.26,.52,.94),.138,.082),
            ((.61,.29,1.10),(.52,.42,1.03),(.44,.35,.81),.111,.066)]
        vertices=[];paper=[];faces=[]
        for side in (-1,1):
            for root,control,tip,width,depth in locks:
                a,b,c=[Vector((x-.085,(y-.035)*side,z)) for x,y,z in (root,control,tip)]
                start=len(vertices)
                for row in range(19):
                    t=row/18;s=1-t
                    center=s*s*a+2*s*t*b+t*t*c
                    tangent=(s*(b-a)+t*(c-b)).normalized()
                    outward=Vector((.12,side*abs(center.y),center.z-1.32)).normalized()
                    across=tangent.cross(outward).normalized()
                    normal=across.cross(tangent)
                    taper=max(.001,math.sin(math.pi*t)**.80*(1.16-.70*t))
                    for col in range(24):
                        angle=math.tau*col/24
                        p=center+taper*(width*math.cos(angle)*across+depth*math.sin(angle)*normal)
                        vertices.append(tuple(p));paper.append((.5+p.x/3.3,.5+(p.z-1)/2.112))
                        if row:
                            i=start+(row-1)*24+col;j=start+(row-1)*24+(col+1)%24
                            faces.append((i,j,j+24,i+24))
                faces.extend((tuple(start+i for i in range(23,-1,-1)),tuple(start+18*24+i for i in range(24))))
        # Tuck projecting tips back to the clipped edges of the ink silhouette.
        outline=np.asarray(self.parts['Mane']['points'])+[0,1]
        polygon=outline.tolist()
        edges=np.roll(outline,-1,axis=0)-outline
        lengths=np.maximum((edges*edges).sum(axis=1),1e-12)
        for i,(x,y,z) in enumerate(vertices):
            if inside((x,z),polygon):continue
            t=np.clip(((np.array([x,z])-outline)*edges).sum(axis=1)/lengths,0,1)
            nearest=outline+edges*t[:,None]
            x,z=nearest[np.argmin(((nearest-[x,z])**2).sum(axis=1))]
            vertices[i]=(x,y,z);paper[i]=(.5+x/3.3,.5+(z-1)/2.112)
        self.mesh('ManeLocks',{**spec,'source':'Mane'},vertices,[{'LookHead':1}]*len(vertices),paper,faces)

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
                    if 'Body' in self.sections:
                        start=self.sections['Body'][1][0,0]
                        blend=smooth(start,start+.18,x)*(1-limb)
                        radius=self.face_width('Body',x,z) if profile>.00001 else 0
                        y=y*(1-blend)+math.copysign(radius,y)*blend
                    if self.kind=='elephant':
                        y+=.165*smooth(.91,1.48,x)
                elif name in ('Ear','FarEar'):
                    depth=self.support('Body',x,z,1 if name=='FarEar' else side)
                    anchor=max(.18 if self.kind in ('zebra','rhino') else .24,depth)
                    rel=abs(points[j%n][1]-points[j%n+n][1])*.5
                    y=(1 if name=='FarEar' else side)*(anchor+.016+rel*(.42 if j<n else -.45))
                    if self.kind=='elephant':
                        # Fan out from the temple; the free rim curls back.
                        fan=.54*smooth(.40,-.34,x)*(.68+.32*smooth(.84,1.62,z))
                    elif self.kind=='buffalo':
                        fan=.19*smooth(.63,.42,x)
                    else:
                        taper=smooth(1.56,1.79,z)
                        ear=self.parts[name]['points']
                        mid=(min(p[0] for p in ear)+max(p[0] for p in ear))*.5
                        fan=.18*smooth(1.57,1.91,z)+(mid-x)*.84*taper
                    y+=math.copysign(fan,y)
                    if name=='FarEar' and self.kind in ('zebra','rhino'):
                        # The printable includes only the tip behind the crown.
                        # Bury the root in the skull and keep the tip in place.
                        base=1+min(p[1] for p in self.parts[name]['points'])
                        root=smooth(base+.16,base,z)
                        z-=.18*root;x-=.045*root;y-=.20*root
                elif name=='Face':
                    # The visible face is the outer skin of the cheek. Keep it
                    # above the mane/armour wherever the paper shapes overlap.
                    support=max(self.support('Mane',x,z),self.support('Body',x,z))
                    y=(-1 if j<n else 1)*(max(abs(y)*1.02,support+.004)+.14*abs(y))
                elif name=='Tail':
                    w={'TailBase':1}
                if name not in ('Tail','Body'):
                    neck=self.joints['LookHead'][0][0]
                    head=smooth(neck-.22,neck+.28,x)
                    if name in ('Mane','Ear','FarEar','Face','Nose','Horn','HornNear','HornFar'):
                        head=1 if name!='Mane' or self.kind=='lion' else head
                    w={k:v*(1-head) for k,v in w.items()}
                    w['LookHead']=head
                verts.append((x,y,z));weights.append(w)
            if name=='Body':
                self.walking_body(spec,verts,raw)
            else:self.mesh(name,spec,verts,weights,paper,raw)

    def walking_weights(self,x,y,z):
        stance=LAND[self.kind][3]
        right=smooth(-.072,.072,y)
        w=defaultdict(float)
        w['Rest']=1
        for i,(foot,hip,_,ankle,*_) in enumerate(self.limbs):
            if self.kind!='buffalo':foot,hip,_,ankle=self.limbs[i%2][:4]
            blend=smooth(ankle+.08,hip+.07,z)
            station=foot*(1-blend)+self.limbs[i%2][0]*blend
            side=right if i>=2 else 1-right
            reach=1-smooth(.22,.47,abs(x-station))
            medial=smooth(ankle+.065,hip*.86,z)*(1-smooth(.035,stance*.90,abs(y)))
            load=side*reach*(1-medial)
            if not load:continue
            for joint,value in self.leg_weights(i,z).items():
                if joint=='Rest':continue
                w[joint]+=load*value
                w['Rest']-=load*value
        return w

    def walking_body(self,spec,source,triangles):
        stance=LAND[self.kind][3]
        vertices,faces,regions,posed=walking_skin(self.kind,self.parts,self.limbs,stance,source,triangles)
        weights=[]
        hip=LAND[self.kind][2]
        for x,y,z in posed:
            w=self.walking_weights(x,y,z)
            neck=self.joints['LookHead'][0][0]
            look=smooth(neck-.22,neck+.28,x)*smooth(hip-.05,hip+.42,z)
            if self.kind=='pangolin':look*=smooth(.65,1.,x)
            w={k:v*(1-look) for k,v in w.items()}
            w['LookHead']=look
            if self.kind in ('elephant','pangolin'):
                joint='TrunkTip' if self.kind=='elephant' else 'TailBase'
                influence=smooth(.94,1.39,x) if self.kind=='elephant' else (1-smooth(-.82,-.35,x))*smooth(.12,.26,z)
                w={k:v*(1-influence) for k,v in w.items()}
                w[joint]=influence
            weights.append(w)
        for name in ('FarHindLeg','FarFrontLeg'):
            self.decorations['Body'].extend(self.decorations[name])
            self.lines['Body'].extend(self.lines[name])
        paper=[(.5+x/3.3,.5+(z-1)/2.112) for x,y,z in vertices]
        obj=self.mesh('Body',spec,vertices,weights,paper,faces,regions)
        obj.shape_key_add(name='Paper')
        stance_key=obj.shape_key_add(name='WalkingStance')
        rest=np.array([v.co for v in obj.data.vertices])
        if not np.allclose(rest,vertices,atol=1e-6):
            raise ValueError('Walking skin vertex order changed during UV assignment')
        if self.kind=='lion' and 'Chin' in self.parts:
            stance_key.data.foreach_set('co',posed.ravel())
            return
        # Fit the unfolded far side to its anatomical partner. Relax along
        # the connected surface first so thick paper toes cannot fold over
        # or leave a spur where the calf tapers into the heel.
        tree=self.surfaces['Body']
        edges=np.array([e.vertices[:] for e in obj.data.edges])
        a,b=np.concatenate((edges,edges[:,::-1])).T
        count=np.maximum(1,np.bincount(a,minlength=len(rest)))[:,None]
        fit=np.array([smooth(.015,stance*.80,y)*(1-smooth(hip+.04,hip+.28,z))
                      for x,y,z in rest])[:,None]
        for _ in range(4):
            total=np.zeros_like(posed)
            np.add.at(total,a,posed[b])
            posed+=.33*fit*(total/count-posed)
            for i in np.flatnonzero(fit[:,0]>.005):
                x,y,z=posed[i]
                loc=tree.find_nearest(Vector((x,-y,z)))[0]
                if loc:
                    reflected=np.array((loc.x,-loc.y,loc.z))
                    posed[i]+=.50*fit[i,0]*(reflected-posed[i])
        stance_key.data.foreach_set('co',posed.ravel())

    @staticmethod
    def eagle_profile(x,z):
        dx,dz=x+.02,z-.93
        return .925*dx+.380*dz,1.04-.380*dx+.925*dz

    def flyer(self,name,spec):
        pts=spec['vertices'];n=len(pts)//2
        wing=name.startswith('Wing_')
        bird=self.kind=='eagle'
        def body(x,y,z):
            if bird:
                px,pz=self.eagle_profile(x,z)
                depth=y*(.89+.11*smooth(.63,1.22,z))
                if name=='Beak':depth=math.copysign(self.face_width(name,x,z),y+.025)
                if name=='Body':
                    blend=smooth(.23,.44,x)*smooth(1.02,1.24,z)
                    depth=depth*(1-blend)+math.copysign(self.face_width(name,x,z),y)*blend
                return px,depth,pz
            if name=='Head':
                # Turn the face on the dorsal drawing toward the flight path.
                return (.315-.94*y+.26*(z-1.34),-x,1.105+.90*(z-1.34)+.23*y)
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
            w=self.walking_weights(x,y,z)
            head=smooth(.45,.77,x)*smooth(.61,1.01,z)
            w={k:v*(1-head) for k,v in w.items()}
            w['LookHead']=head
            weights.append(w)
        for region in ('Body','NearFrontLeg','NearHindLeg','FarFrontLeg','FarHindLeg'):
            self.lines['Hide'].extend(self.lines[region])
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
            else:self.horn(name,spec)
        self.face_details()
        self.armature()

    def build(self):
        if self.kind=='buffalo':
            self.buffalo()
            return
        # The source far legs carry drawing-space offsets for their original pose.
        for spec in self.data['meshes']:
            name=spec['name'].removeprefix('Paint_')
            if name in ('FarHindLeg','FarFrontLeg'):continue
            if name=='Tail':
                tip=max(spec['vertices'],key=lambda p:p[0])
                self.bone('TailBase',tuple(tip) if self.land else (-.42,0,1.04),'Rest')
            if name.startswith(('Pattern_','Scale_')) or name in self.merged:
                # The outer antenna dots are physical tips, not floating wing inlays.
                continue
            if self.kind=='lion' and name in ('Face','Mane'):self.lion_head(name,spec)
            elif self.kind=='rhino' and name=='Horn':self.horn(name,spec)
            elif self.land:self.land_piece(name,spec)
            else:self.flyer(name,spec)
        if self.kind=='butterfly':self.antennae()
        else:self.face_details()
        self.armature()

    def antennae(self):
        for i,line in enumerate(self.d['details'][:2]):
            points=line['points']
            verts=[];paper=[];faces=[]
            for j,(x,y) in enumerate(points):
                radius=.009+.007*(j/(len(points)-1))**6
                for k in range(8):
                    t=k*math.tau/8
                    verts.append((y*.83-.07*(1-j/(len(points)-1)),-x+radius*math.cos(t),1.235+.17*j/(len(points)-1)+radius*math.sin(t)))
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
                    vertices.append((yy*.83,-xx,1.405+lift));uv.append((.5+xx/3.3,.5+yy/2.112))
                    if row:
                        a=(row-1)*len(poly)+j;b=(row-1)*len(poly)+(j+1)%len(poly)
                        faces.append((a,b,b+len(poly),a+len(poly)))
            self.mesh('FeelerTip'+str(i),{'color':'spot'},vertices,[{'Rest':1}]*len(uv),uv,faces)

    def armature(self):
        self.atlas.pack(self.meshes,self.root)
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
        if o.name.startswith(('Paint_Eye','Paint_Nostril','Paint_NosePad','Paint_NoseTip','Paint_MuzzleFront')):continue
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
        lighting_normals=[v.normal.copy() for v in mesh.vertices]
        if mesh.has_custom_normals:
            for loop,n in zip(mesh.loops,mesh.corner_normals):lighting_normals[loop.vertex_index]=n.vector.copy()
        for v in mesh.vertices:
            n=lighting_normals[v.index]
            tangent=n.orthogonal().normalized();bitangent=n.cross(tangent)
            point=o.matrix_world@v.co+n*.007
            occ=0
            for x,y,z in hemisphere:
                _,_,_,d=tree.ray_cast(point,tangent*x+bitangent*y+n*z,.23)
                if d is not None:occ+=(1-d/.23)**2
            ambient=(1-.47*occ/len(hemisphere))*o.get('surfaceShade',1.)
            colors.data[v.index].color=(ambient,ambient**1.04,ambient**1.085,1)
