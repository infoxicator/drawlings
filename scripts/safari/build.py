"""Build the Acacia 04 field vehicle from scratch in a background Blender process.

python3 scripts/safari/paint.py /tmp/safari-art
blender -b -P scripts/safari/build.py -- /tmp/safari-art public/models

Blender +Y is the nose. The glTF exporter maps this to -Z. All wheel
geometry is authored around an unrotated local X axle.
"""
import math
import sys
from collections import defaultdict
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector

S, C, TAU = math.sin, math.cos, math.tau
V = Vector
art, output = [Path(p).resolve() for p in sys.argv[sys.argv.index('--')+1:]]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
# Enamels, upholstery, rubber and plated hardware use separate PBR finishes.
pine, jade, jade_hi, cream = '#255749', '#467866', '#619583', '#e8dbb2'
brass, brass_hi, orange = '#c39956', '#e6ba73', '#ba593b'
steel, iron, silver = '#435453', '#293a39', '#b9b9a4'
rubber, sidewall, lug = '#262e30', '#333a39', '#37403e'
saddle, stitch, sand = '#985836', '#e1b582', '#ddbf89'
WHITE = '#ffffff'
def lin(v):
    return v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4
def rgb(h):
    return tuple(int(h[i:i+2],16)/255 for i in (1,3,5))
def shader(name, rough, metallic=0, source=None, glass=False, glow=False):
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    material.use_backface_culling = False
    nodes, links = material.node_tree.nodes, material.node_tree.links
    p = nodes.get('Principled BSDF')
    p.inputs['Roughness'].default_value = rough
    p.inputs['Metallic'].default_value = metallic
    color = nodes.new('ShaderNodeVertexColor')
    color.layer_name = 'Paint'
    if source:
        tex=nodes.new('ShaderNodeTexImage')
        tex.image=bpy.data.images.load(str(art/source),check_existing=True)
        tex.image.pack()
        if source in ('markings.png','bonnet.jpg'):
            links.new(tex.outputs['Color'],p.inputs['Base Color'])
        else:
            mix=nodes.new('ShaderNodeMixRGB');mix.blend_type='MULTIPLY'
            mix.inputs[0].default_value=1
            links.new(color.outputs['Color'],mix.inputs[1]);links.new(tex.outputs['Color'],mix.inputs[2])
            links.new(mix.outputs[0],p.inputs['Base Color'])
    else:
        links.new(color.outputs['Color'],p.inputs['Base Color'])
    if glass:
        p.inputs['Alpha'].default_value=.18
        material.surface_render_method='BLENDED'
    if glow:
        p.inputs['Emission Color'].default_value=(.9,.57,.26,1)
        p.inputs['Emission Strength'].default_value=.35
    return material
mats = {'enamel':shader('01 | Baked enamel',.32,.30),
        'metal':shader('02 | Plated hardware',.34,.63),
        'rubber':shader('03 | Tyres and mouldings',.79),
        'cloth':shader('04 | Woven field canvas',.88,source='weave.png'),
        'leather':shader('05 | Saddle leather',.62),
        'print':shader('06 | Screenprinted insignia',.50,.10,'markings.png'),
        'lens':shader('07 | Ribbed driving lenses',.20,.16,glow=True),
        'glass':shader('08 | Laminated windscreen',.15,.20,glass=True),
        'bonnet':shader('09 | Screenprinted bonnet enamel',.32,.30,'bonnet.jpg')}
# Pieces retain their names in the native file. For the game their data is
# combined into fixed and per-wheel meshes while preserving material splits.
parts = defaultdict(list)
assembly = 'Body'
section = 'Frame'
def put(verts, faces, color, material, smooth=False, uv=None, closed=True):
    verts = [V(p) for p in verts]
    faces = [tuple(f) for f in faces]
    if closed and len(verts)>3:
        # Signed volume avoids inside-out parts when building mirrored brackets.
        origin = verts[0]
        volume = 0
        for f in faces:
            a = verts[f[0]]-origin
            for i in range(2,len(f)):
                volume += a.dot((verts[f[i-1]]-origin).cross(verts[f[i]]-origin))
        if volume < 0:
            faces = [f[::-1] for f in faces]
    parts[(assembly,section)].append((verts,faces,color,material,smooth,uv))

def bevel_poly(coords, faces, radius, segments=2):
    bm = bmesh.new()
    vs = [bm.verts.new(p) for p in coords]
    for f in faces:
        bm.faces.new([vs[i] for i in f])
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    if radius:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=radius, segments=segments,
                        affect='EDGES', profile=.5, clamp_overlap=True)
    bm.verts.index_update()
    verts=[v.co.copy() for v in bm.verts]
    faces=[tuple(v.index for v in f.verts) for f in bm.faces]
    bm.free()
    return verts,faces
BOX_FACES=[(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]
def box(c, size, color, mat='enamel', bevel=.015, rotation=None, seg=2):
    if min(size)<.033:
        seg=1
    x,y,z=[d*.5 for d in size]
    vs=[(-x,-y,-z),(x,-y,-z),(x,y,-z),(-x,y,-z),(-x,-y,z),(x,-y,z),(x,y,z),(-x,y,z)]
    vs,fs=bevel_poly(vs,BOX_FACES, min(bevel,x*.88,y*.88,z*.88),seg)
    if rotation:
        vs=[rotation@p for p in vs]
    put([V(c)+p for p in vs],fs,color,mat)

def prism(outline, axis, a,b,color,mat='enamel',bevel=.012,segments=2):
    def pt(u,v,k):
        return (k,u,v) if axis=='X' else ((u,k,v) if axis=='Y' else (u,v,k))
    n=len(outline)
    vs=[pt(u,v,k) for k in (a,b) for u,v in outline]
    fs=[tuple(reversed(range(n))),tuple(range(n,2*n))]+[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
    vs,fs=bevel_poly(vs,fs,bevel,segments)
    put(vs,fs,color,mat)

def cylinder(a,b,r,col,mat='metal',n=12,r2=None):
    a,b=V(a),V(b)
    t=(b-a).normalized()
    ex=t.cross(V((1,0,0)) if abs(t.x)<.8 else V((0,1,0))).normalized()
    ey=t.cross(ex)
    vs=[center+(ex*C(TAU*j/n)+ey*S(TAU*j/n))*rr for center,rr in [(a,r),(b,r if r2 is None else r2)] for j in range(n)]
    fs=[tuple(reversed(range(n))),tuple(range(n,2*n))]+[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
    put(vs,fs,col,mat,[False,False]+[n>=10]*n)

def path(pts,r,col,mat='metal',n=8,loop=False):
    pts=[V(p) for p in pts]
    if len(pts)==2:
        return cylinder(*pts,r,col,mat,n)
    vs=[];fs=[];N=len(pts);normal=None
    for i,p in enumerate(pts):
        prev=pts[(i-1)%N] if loop or i else p
        after=pts[(i+1)%N] if loop or i<N-1 else p
        t=((p-prev).normalized()+(after-p).normalized()).normalized()
        if normal is None or abs(t.dot(normal))>.98:
            normal=t.cross(V((1,0,0)) if abs(t.x)<.85 else V((0,1,0))).normalized()
        normal=(normal-t*normal.dot(t)).normalized()
        v=t.cross(normal)
        vs.extend(p+(normal*C(TAU*j/n)+v*S(TAU*j/n))*r for j in range(n))
    for i in range(N if loop else N-1):
        for j in range(n):
            ni=(i+1)%N;k=(j+1)%n
            fs.append((i*n+j,i*n+k,ni*n+k,ni*n+j))
    if not loop: fs.extend([tuple(reversed(range(n))),tuple((N-1)*n+j for j in range(n))])
    put(vs,fs,col,mat,True)

def ring(c, axis, major, minor, col, mat='metal', n=36, k=7):
    t=V(axis).normalized()
    u=t.cross(V((1,0,0)) if abs(t.x)<.85 else V((0,1,0))).normalized()
    v=t.cross(u)
    path([V(c)+major*(u*C(TAU*i/n)+v*S(TAU*i/n)) for i in range(n)],minor,col,mat,k,True)

def lathe(c, axis, profile, col, mat, n=40, closed=True):
    # Pairs are axial distance and radius. Profiles can close at a small bore.
    t=V(axis).normalized()
    u=t.cross(V((1,0,0)) if abs(t.x)<.8 else V((0,1,0))).normalized()
    v=t.cross(u)
    vs=[V(c)+t*z+r*(u*C(TAU*i/n)+v*S(TAU*i/n)) for z,r in profile for i in range(n)]
    fs=[]
    for j in range(len(profile) if closed else len(profile)-1):
        for i in range(n):
            nj=(j+1)%len(profile);ni=(i+1)%n
            fs.append((j*n+i,j*n+ni,nj*n+ni,nj*n+i))
    put(vs,fs,col,mat,True,closed=closed)

def patch(corners, rect):
    x,y,r,b=rect
    uv=[(x/1024,1-b/1024),(r/1024,1-b/1024),(r/1024,1-y/1024),(x/1024,1-y/1024)]
    put(corners,[(0,1,2,3)],WHITE,'print',uv=uv,closed=False)

def round_print(center, u,v, r, rect):
    c,u,v=V(center),V(u),V(v)
    x,y,right,b=rect
    mid=((right+x)/2,(b+y)/2)
    n=64
    vs=[c];uv=[(mid[0]/1024,1-mid[1]/1024)]
    for i in range(n):
        a=TAU*i/n
        vs.append(c+r*(C(a)*u+S(a)*v))
        uv.append(((mid[0]+C(a)*(right-x)*.5)/1024,1-(mid[1]-S(a)*(b-y)*.5)/1024))
    put(vs,[(0,i+1,(i+1)%n+1) for i in range(n)],WHITE,'print',uv=uv,closed=False)

def rect_loop(x,y,rx,ry,z,rad):
    pts=[]
    for cx,cy,a0 in [(rx-rad,ry-rad,0),(-rx+rad,ry-rad,90),(-rx+rad,-ry+rad,180),(rx-rad,-ry+rad,270)]:
        for j in range(5):
            a=math.radians(a0+90*j/4)
            pts.append((x+cx+rad*C(a),y+cy+rad*S(a),z))
    return pts

def wheel(side):
    global assembly, section
    assembly='WheelLeft' if side<0 else 'WheelRight'
    section='All-terrain tyre'
    axis=(side,0,0);o=(0,0,0)
    lathe(o,axis,[(-.102,.144),(-.12,.233),(-.116,.286),(-.101,.312),(-.077,.325),(-.047,.329),(.047,.329),(.077,.325),(.101,.312),(.116,.286),(.121,.232),(.112,.177),(.103,.144)],rubber,'rubber',36)
    for x,r,w in [(.116,.268,.0036),(.115,.183,.005)]:
        ring((side*x,0,0),axis,r,w,sidewall,'rubber',36,5)
    for i in range(26):
        for track in (-1,1):
            # Two offset rows of raised chevrons wrap round each shoulder.
            a=TAU*(i+(.34 if track==1 else 0))/26
            along=V((0,C(a),-S(a)));rad=V((0,S(a),C(a)))
            outline=[(.003,-.044),(.032,-.039),(.096,-.008),(.119,.006),(.116,.037),(.086,.027),(.029,-.001),(.009,-.005)]
            vs=[]
            for h in (-.009,.0085):
                for x,y in outline:
                    rr=.331-.017*(x/.12)**3+h
                    vs.append(V((track*x,0,0))+along*y+rad*rr)
            n=len(outline);fs=[tuple(range(n)),tuple(range(n,2*n))]+[(j,(j+1)%n,n+(j+1)%n,j+n) for j in range(n)]
            put(vs,fs,lug if i%5 else '#39413e','rubber')
    section='Pressed steel rim'
    cylinder((side*-.105,0,0),(side*.098,0,0),.155,iron,'metal',32)
    lathe(o,axis,[(.090,.154),(.111,.163),(.129,.158),(.132,.144),(.116,.136),(.093,.119),(.096,.086),(.119,.073),(.117,.033),(.087,.036)],cream,'enamel',32)
    ring((side*.125,0,0),axis,.152,.0046,brass,'metal',32,5)
    for j in range(8):
        a=TAU*j/8
        y,z=.104*C(a),.104*S(a)
        cylinder((side*.106,y,z),(side*.109,y,z),.0145,iron,'rubber',10)
    cylinder((side*.109,0,0),(side*.141,0,0),.052,jade,'enamel',20,r2=.043)
    cylinder((side*.14,0,0),(side*.146,0,0),.032,brass,'metal',16)
    for j in range(5):
        a=TAU*j/5
        y,z=.061*C(a),.061*S(a)
        cylinder((side*.114,y,z),(side*.129,y,z),.009,silver,'metal',6)
for sign in (-1,1): wheel(sign)

assembly,section='Body','Ladder frame and axles'
wx, wy = .722, .825
# Ground the deepest lug exactly at zero in the wheel's rest pose.
wz = -min(vertex.z for (category,_),group in parts.items() if category=='WheelLeft'
          for coords,*_ in group for vertex in coords)
for s in (-1,1):
    box((s*.35,0,.41),(.10,2.49,.114),iron,'metal',.014)
for y in (-wy,wy):
    cylinder((-.71,y,.339),(.71,y,.339),.048,steel,'metal',12)
    lathe((0,y,.339),(1,0,0),[(-.13,.043),(-.102,.080),(-.065,.100),(.04,.105),(.082,.087),(.117,.047)],iron,'metal',18)
    for s in (-1,1):
        a=V((s*.56,y+.095,.31));b=V((s*.455,y-.045,.575))
        cylinder(a,b,.027,silver,'metal')
        cylinder(a.lerp(b,.41),b,.039,steel,'metal')
        t=(b-a).normalized();u=t.cross(V((0,1,0))).normalized();v=t.cross(u)
        path([a.lerp(b,.17+.69*i/40)+.043*(u*C(i*TAU/6)+v*S(i*TAU/6)) for i in range(31)],.0075,brass,'metal',5)
        for i in range(3):
            path([(s*.46,y-.287+i*.045,.37+i*.011),(s*.46,y-.14,.337+i*.01),
                  (s*.46,y,.326+i*.011),(s*.46,y+.14,.337+i*.01),
                  (s*.46,y+.287-i*.045,.37+i*.011)],.012,steel,'metal',6)
cylinder((0,-.85,.36),(0,.87,.36),.035,steel)
section='Pressed body tub'
box((0,0,.527),(1.14,2.43,.24),pine,bevel=.067,seg=3)
box((0,-.155,.657),(1.18,1.95,.10),jade,bevel=.05,seg=3)
# The cockpit has a low step-through waist. Swept rear quarters rise behind the seats.
waist=[(-1.245,.57),(-1.245,.901),(-1.17,.988),(-.64,.974),(-.55,.888),
       (-.416,.766),(-.33,.738),(.105,.738),(.222,.789),(.344,.933),
       (.484,.941),(.525,.882),(.493,.60),(.402,.548),(-1.17,.541)]
for s in (-1,1):
    prism(waist,'X',s*.525,s*.625,jade,bevel=.024,segments=3)
    rail=[(s*.622,y,z) for y,z in waist[2:12]]
    path(rail,.0125,cream,'enamel',7)
    box((s*.625,-.022,.589),(.032,1.18,.083),pine,bevel=.012)
    box((s*.692,-.019,.473),(.179,.934,.057),steel,'metal',.023)
    for k in range(10):
        box((s*.704,-.393+k*.082,.505),(.117,.022,.010),rubber,'rubber',.004,seg=1)
    for y in (-.32,.31):
        cylinder((s*.49,y,.474),(s*.7,y,.46),.022,iron)
box((0,-1.19,.778),(1.20,.125,.401),jade,bevel=.039,seg=3)
box((0,-1.233,.897),(1.14,.055,.061),jade_hi,bevel=.024)
box((0,-.841,.768),(1.05,.58,.146),pine,bevel=.025)
# Raised, wraparound wing pressings. The radial inner boundary clears a turning tyre.
section='Arched enamel wings'
for s in (-1,1):
    for cy in (-wy,wy):
        profile=[(-.473,.465),(-.458,.594),(-.365,.715),(-.231,.8),(-.12,.833),
                 (.181,.833),(.312,.796),(.416,.706),(.477,.581),(.466,.473),
                 (.394,.473),(.365,.544),(.301,.632),(.211,.697),(.101,.736),
                 (-.113,.736),(-.218,.691),(-.311,.615),(-.377,.518),(-.394,.465)]
        if cy>0:
            # The front wings meet the lamp pods at the nose.
            profile=[(y,z+(.027 if z>.765 else 0)) for y,z in profile]
        profile=[(cy+y,z) for y,z in profile]
        rounded=[]
        for i,(y,z) in enumerate(profile):
            prev=profile[i-1];after=profile[(i+1)%len(profile)]
            rounded.extend([(.79*y+.21*prev[0],.79*z+.21*prev[1]),
                            (.79*y+.21*after[0],.79*z+.21*after[1])])
        prism(rounded,'X',s*.49,s*.825,jade,bevel=.013,segments=2)
        path([(s*.814,y,z-.009) for y,z in rounded[1:19]],.010,cream,'enamel',7)
        # Small stone guards immediately behind each wheel.
        box((s*.711,cy-.406,.415),(.205,.024,.148),rubber,'rubber',.009)
    # Riveted side identification plates lie on the aft quarter above the wheel.
    y0,y1,z0,z1=-1.179,-.693,.845,.963
    x=s*.633
    box((s*.625,(y0+y1)/2,(z0+z1)/2),(.018,y1-y0+.015,z1-z0+.014),pine,bevel=.006)
    corners=[(x,y0,z0),(x,y1,z0),(x,y1,z1),(x,y0,z1)]
    if s<0: corners=[corners[1],corners[0],corners[3],corners[2]]
    patch([(x+s*.004,y,z) for x,y,z in corners],(528,10,1008,175))
section='Sculpted bonnet and radiator'
# Each ring follows the same crowned bonnet section. Nose width, shoulder and
# crown taper independently along the length.
stations=[(.265,.494,.933),(.31,.525,.955),(.42,.536,.951),(.83,.502,.927),(1.147,.462,.886),(1.218,.448,.872),(1.244,.426,.844)]
vs=[];fs=[];profiles=[]
for y,w,h in stations:
    ring_pts=[(-w,.616),(-w,h-.089),(-w*.967,h-.055),(-w*.888,h-.033),
              (-w*.69,h-.011),(-w*.40,h-.002),(0,h+.003),(w*.40,h-.002),
              (w*.69,h-.011),(w*.888,h-.033),(w*.967,h-.055),(w,h-.089),(w,.616)]
    profiles.append(ring_pts)
    vs.extend((x,y,z) for x,z in ring_pts)
n=len(profiles[0])
for j in range(len(stations)-1):
    for i in range(n):
        fs.append((j*n+i,j*n+(i+1)%n,(j+1)*n+(i+1)%n,(j+1)*n+i))
fs.extend([tuple(range(n)),tuple((len(stations)-1)*n+i for i in range(n))])
bonnet_uv=[]
for (y,w,h),profile in zip(stations,profiles):
    distances=[0]
    for a,b in zip(profile,profile[1:]):
        distances.append(distances[-1]+(V(a)-V(b)).length)
    bonnet_uv.extend((1-d/distances[-1],1-(y-stations[0][0])/(stations[-1][0]-stations[0][0])) for d in distances)
put(vs,fs,WHITE,'bonnet',[True]*(len(fs)-2)+[False,False],uv=bonnet_uv)
for s in (-1,1):
    path([(s*w*.906,y,h-.037) for y,w,h in stations[1:]],.0068,brass,'metal',6)
    for y in (.49,.983):
        w=.533-(y-.42)*.093;h=.95-(y-.42)*.092
        box((s*(w+.0007),y,h-.113),(.022,.047,.086),iron,'rubber',.008)
        box((s*(w+.014),y,h-.081),(.022,.059,.023),brass,'metal',.006)
    for i in range(6):
        y=.50+i*.055
        w=.533-(y-.42)*.093
        box((s*(w+.0006),y,.855),(.015,.023,.084),pine,'enamel',.006,
            Matrix.Rotation(math.radians(-19),3,'X'))
# Broad contrasting nose with deeply inset vertical vents and twin lamps.
box((0,1.215,.691),(1.255,.141,.344),jade,bevel=.052,seg=3)
box((0,1.284,.680),(.686,.049,.30),cream,bevel=.023,seg=3)
for i in range(7):
    box((i*.087-.261,1.309,.674),(.044,.015,.205),iron,'rubber',.018,seg=3)
    box((i*.087-.249,1.319,.674),(.005,.004,.156),steel,'metal',.001)
for s in (-1,1):
    x=s*.494
    lathe((x,1.274,.725),(0,1,0),[(-.037,.083),(-.016,.117),(.011,.119),(.029,.104),(.028,.079)],cream,'enamel',32)
    ring((x,1.299,.725),(0,1,0),.09,.0105,silver,'metal',32,7)
    cylinder((x,1.290,.725),(x,1.315,.725),.085,'#ffe3aa','lens',32,r2=.078)
    for i in range(-3,4):
        xx=i*.019;hh=math.sqrt(.071**2-xx**2)
        cylinder((x+xx,1.315,.725-hh),(x+xx,1.315,.725+hh),.0026,'#e3cf9e','enamel',5)
    box((s*.683,.988,.869),(.075,.101,.058),jade,bevel=.023,seg=3)
    cylinder((s*.683,1.030,.868),(s*.683,1.045,.868),.026,brass,'metal',16)
    cylinder((s*.683,1.043,.868),(s*.683,1.051,.868),.021,'#eda34c','enamel',16)
patch([(.162,1.313,.809),(-.162,1.313,.809),(-.162,1.313,.843),(.162,1.313,.843)],(528,188,1008,264))
section='Recovery gear and bumpers'
for y in (-1.309,1.358):
    box((0,y,.459),(1.55,.120,.111),iron,'metal',.031,seg=3)
    for s in (-1,1):
        box((s*.663,y,.463),(.18,.146,.122),steel,'metal',.032)
        box((s*.544,y+(.064 if y>0 else -.064),.46),(.127,.015,.038),cream,'enamel',.006)
    if y>0:
        path([(-.435,y+.025,.453),(-.432,y+.05,.547),(-.37,y+.046,.607),
              (-.3,y+.042,.619),(.3,y+.042,.619),(.37,y+.046,.607),
              (.432,y+.05,.547),(.435,y+.025,.453)],.022,steel)
        cylinder((-.161,y+.025,.514),(.161,y+.025,.514),.048,iron)
        for j in range(11):
            ring((-.117+j*.0234,y+.025,.515),(1,0,0),.043,.0052,brass,'metal',16,5)
    for s in (-1,1):
        ring((s*.365,y+(.07 if y>0 else -.065),.418),(0,1,0),.038,.009,orange,'metal',16,6)
section='Cab floor and upholstery'
box((0,-.073,.686),(1.017,1.016,.042),iron,'rubber',.017)
for s in (-1,1):
    x=s*.266
    for dx in (-.138,.138):
        cylinder((x+dx,-.38,.713),(x+dx,.024,.713),.016,steel)
    box((x,-.185,.764),(.401,.421,.101),saddle,'leather',.04,seg=4)
    # Horizontal bolsters, seam piping and a raked seat back.
    tilt=Matrix.Rotation(math.radians(12),3,'X')
    bc=V((x,-.393,.936))
    box(bc,(.393,.119,.362),saddle,'leather',.052,rotation=tilt,seg=4)
    for i in range(3):
        p=bc+tilt@V((0,.059,-.085+i*.075))
        box(p,(.302,.020,.050),'#ad6e46','leather',.009,rotation=tilt,seg=2)
    for dx in (-.154,.154):
        path([bc+tilt@V((dx,.051,-.123)),bc+tilt@V((dx,.061,-.025)),
              bc+tilt@V((dx,.053,.116))],.0046,stitch,'leather',6)
        path([(x+dx,-.342,.807),(x+dx,-.19,.815),(x+dx,-.028,.805)],.0042,stitch,'leather',6)
    box((x+s*.21,-.302,.811),(.032,.058,.042),iron,'rubber',.009)
    box((x+s*.21,-.302,.834),(.026,.036,.010),orange,'enamel',.003)
# Padded cubby and a folding trail map by the navigator.
box((0,-.157,.786),(.098,.254,.172),pine,bevel=.028)
box((0,-.19,.874),(.109,.206,.036),saddle,'leather',.014)
section='Instrument panel and controls'
box((0,.295,.869),(1.086,.194,.191),pine,bevel=.045,seg=3)
box((0,.231,.947),(1.068,.139,.055),jade,bevel=.024)
patch([(-.46,.194,.846),(-.119,.194,.846),(-.119,.194,.953),(-.46,.194,.953)],(528,406,1008,568))
box((.183,.189,.886),(.275,.019,.079),jade,'enamel',.008)
box((.192,.174,.895),(.061,.018,.013),brass,'metal',.004)
for j in range(3):
    x=-.08+j*.065
    cylinder((x,.197,.862),(x,.167,.862),.012,cream if j==1 else iron,'enamel',10)
sw=V((-.271,.052,.985)); axis=V((0,-.65,.76)).normalized()
cylinder((-.272,.243,.80),sw,.023,steel)
ring(sw,axis,.116,.0125,iron,'rubber',32,8)
h=V((1,0,0));up=axis.cross(h)
for j in range(3):
    off=h*C(TAU*j/3+.44)+up*S(TAU*j/3+.44)
    cylinder(sw,sw+off*.112,.008,silver,'metal',8)
cylinder(sw-axis*.016,sw+axis*.009,.027,brass,'metal',16)
cylinder((.006,.076,.71),(.018,.038,.875),.0105,steel)
lathe((.018,.038,.877),(0,0,1),[(-.013,.012),(-.008,.021),(.006,.022),(.016,.014),(.017,.006)],iron,'rubber',14)
for x in (-.36,-.252):
    box((x,.175,.733),(.054,.068,.014),rubber,'rubber',.004,Matrix.Rotation(.42,3,'X'))
# Rear-facing pockets are visible between the canopy bows.
for side in (-1,1):
    center=V((side*.266,-.393,.936))
    rear=Matrix.Rotation(math.radians(12),3,'X')
    box(center+rear@V((0,-.063,-.032)),(.290,.022,.144),'#ae704b','leather',.009,rotation=rear)
    path([center+rear@V((x,-.077,z)) for x,z in [(-.128,.028),(-.076,.016),(0,.010),(.076,.016),(.128,.028)]],.004,stitch,'leather',6)

section='Windscreen, cowl and mirrors'
lower,upper=(.306,.967),(.171,1.512)
for s in (-1,1):
    path([(s*.535,lower[0],lower[1]),(s*.554,.302,1.007),(s*.571,upper[0],upper[1])],.024,jade,'enamel',10)
    box((s*.537,.301,.979),(.077,.097,.081),cream,'enamel',.015)
    cylinder((s*.556,.308,.978),(s*.589,.308,.978),.017,brass,'metal',8)
    # Outside mirrors have an inset smoky silver face and a proper stalk.
    path([(s*.544,.273,1.086),(s*.622,.281,1.097),(s*.707,.257,1.184),(s*.753,.241,1.19)],.011,steel)
    box((s*.767,.246,1.214),(.124,.053,.100),jade,'enamel',.022,seg=3)
    box((s*.767,.217,1.214),(.101,.012,.077),'#a2baba','metal',.005)
path([(-.561,.307,1.003),(.561,.307,1.003)],.021,jade,'enamel',10)
path([(-.57,.17,1.507),(.57,.17,1.507)],.024,jade,'enamel',10)
cylinder((0,.301,1.005),(0,.172,1.506),.0095,steel)
for s in (-1,1):
    put([(s*.010,.30,1.009),(s*.54,.30,1.009),(s*.554,.173,1.493),(s*.010,.173,1.493)],
        [(0,1,2,3)],'#a8d8d1','glass',closed=False)
    y_at=lambda z:.30-(z-1.009)*.262
    cylinder((s*.09,.318,1.018),(s*.301,y_at(1.105)+.012,1.105),.006,iron,'metal',7)
    cylinder((s*.182,y_at(1.083)+.012,1.083),(s*.429,y_at(1.149)+.012,1.149),.0075,rubber,'rubber',7)
    # Rear uprights form a structural bow with slip fittings.
    path([(s*.531,-.951,.926),(s*.577,-.936,1.051),(s*.584,-.888,1.479),
          (s*.553,-.854,1.533),(s*.46,-.841,1.553)],.024,cream,'enamel',10)
    cylinder((s*.577,-.935,1.068),(s*.583,-.929,1.135),.029,brass)
    path([(s*.568,.174,1.495),(s*.584,-.12,1.545),(s*.58,-.873,1.511)],.018,steel)
    path([(s*.57,-.903,1.442),(s*.576,-.70,1.542)],.013,steel)
    # Useful handholds at the entry, backed with brass mounting feet.
    for y in (-.454,-.111):
        cylinder((s*.581,y,1.515),(s*.581,y,1.473),.009,brass)
    path([(s*.581,-.454,1.479),(s*.581,-.442,1.457),(s*.581,-.123,1.457),(s*.581,-.111,1.479)],.011,saddle,'leather',8)
section='Canvas tropical roof'
cx,cy,rx,ry=0,-.365,.707,.688
def roof_z(x,y):
    return 1.535+.082*(1-(x/rx)**2)+.025*(1-((y-cy)/ry)**2)
loops=[]
for factor in (1,.972,.86,.68,.46,.24,.075):
    coords=rect_loop(cx,cy,rx*factor,ry*factor,0,.104*factor)
    loops.append([(x,y,roof_z(x,y)+(.002 if factor<1 else -.011)) for x,y,_ in coords])
n=len(loops[0])
bottom=[(x,y,z-.030) for x,y,z in loops[0]]
vs=bottom+[p for loop in loops for p in loop]
fs=[tuple(reversed(range(n)))]
for j in range(len(loops)):
    for i in range(n):
        k=(i+1)%n
        fs.append((j*n+i,j*n+k,(j+1)*n+k,(j+1)*n+i))
fs.append(tuple(len(loops)*n+i for i in range(n)))
put(vs,fs,sand,'cloth',True)
path([(x,y,z+.001) for x,y,z in loops[0]],.009,'#9d6d46','leather',8,True)
path(bottom,.007,cream,'cloth',7,True)
for s in (-1,1):
    # Parallel bound seams run fore and aft over the crown.
    for x in (s*.455,s*.466):
        path([(x,y,roof_z(x,y)+.003) for y in (-1.001,-.78,-.56,-.34,-.12,.10,.27)],.0028,'#be9c6f','cloth',5)
    for y in (-.91,-.637,-.36,-.08,.173):
        z=roof_z(s*.70,y)-.025
        box((s*.702,y,z),(.016,.029,.046),saddle,'leather',.005)
        cylinder((s*.707,y,z-.004),(s*.714,y,z-.004),.007,brass,'metal',8)
section='Survey rack and equipment'
# A shallow rack is fastened to the rear canopy bow.
for s in (-1,1):
    for y in (-.937,-.562):
        zz=roof_z(s*.555,y)
        cylinder((s*.555,y,zz-.006),(s*.555,y,1.653),.014,steel)
        cylinder((s*.555,y,zz-.002),(s*.555,y,zz+.012),.025,brass,'metal',10)
path(rect_loop(0,-.75,.597,.230,1.665,.047),.0115,steel,'metal',8,True)
for y in (-.925,-.745,-.572):
    cylinder((-.571,y,1.654),(.571,y,1.654),.011,steel)
# A furled, strapped wool observation blanket with a spiral visible on its ends.
roll=V((-.206,-.754,1.755))
lathe(roll,(1,0,0),[(-.344,.007),(-.342,.083),(-.328,.098),(-.267,.102),(0,.101),(.277,.10),(.327,.095),(.34,.083),(.341,.005)],'#738b79','cloth',32)
for s in (-1,1):
    xx=roll.x+s*.342
    path([(xx,roll.y+(.009+.065*j/50)*C(TAU*1.62*j/50),roll.z+(.009+.065*j/50)*S(TAU*1.62*j/50)) for j in range(51)],.0038,'#4c685c','cloth',5)
for x in (-.42,.007):
    lathe((x,roll.y,roll.z),(1,0,0),[(-.019,.099),(-.019,.105),(.019,.105),(.019,.099)],saddle,'leather',32)
    box((x,roll.y-.019,roll.z+.105),(.049,.041,.009),brass,'metal',.003)
    box((x,roll.y-.019,roll.z+.11),(.029,.026,.005),saddle,'leather',.002)
path([(-.53,roll.y-.069,roll.z+.071),(-.36,roll.y-.073,roll.z+.068),
      (-.15,roll.y-.074,roll.z+.068),(.10,roll.y-.068,roll.z+.071)],.0041,'#aec0a0','cloth',6)
box((.354,-.744,1.739),(.363,.325,.150),'#bb7848','leather',.028,seg=3)
box((.354,-.744,1.799),(.369,.332,.043),'#c78b54','leather',.015)
for x in (.235,.469):
    box((x,-.744,1.822),(.022,.307,.009),saddle,'leather',.004)
    box((x,-.907,1.753),(.025,.009,.115),saddle,'leather',.004)
    box((x,-.914,1.754),(.038,.01,.030),brass,'metal',.004)
path([(.30,-.746,1.822),(.308,-.746,1.847),(.324,-.746,1.854),(.383,-.746,1.854),
      (.403,-.746,1.846),(.409,-.746,1.822)],.008,saddle,'leather',7)
section='Tailgate and spare'
# Mount the covered spare to the tailgate, with the reserve insignia facing the chase camera.
spare=V((-.194,-1.244,.884))
lathe(spare,(0,-1,0),[(0,.082),(.018,.190),(.034,.251),(.054,.273),(.087,.280),(.138,.280),(.161,.267),(.170,.240),(.171,.009),(.02,.008)],sand,'cloth',52)
ring((spare.x,-1.407,spare.z),(0,1,0),.26,.008,saddle,'leather',48,7)
ring((spare.x,-1.414,spare.z),(0,1,0),.234,.005,cream,'cloth',48,6)
round_print((spare.x,-1.417,spare.z),(1,0,0),(0,0,1),.231,(1,1,511,511))
for s in (-1,1):
    x=s*.564
    box((x,-1.259,.750),(.109,.045,.19),iron,'rubber',.019)
    for z,col in [(.787,'#a54031'),(.720,'#dfa04c')]:
        cylinder((x,-1.274,z),(x,-1.296,z),.033,brass,'metal',20)
        cylinder((x,-1.295,z),(x,-1.303,z),.028,col,'enamel',20)
    for z in (.633,.911):
        cylinder((s*.54,-1.254,z),(s*.54,-1.268,z),.011,brass,'metal',8)
# Stamped fuel/water can, visible diagonal ribs and folded carry handle.
x=.331
box((x,-1.293,.897),(.252,.134,.341),orange,'enamel',.032,seg=3)
for a,b in [((-.094,-.111),(-.029,-.031)),((.094,-.111),(.029,-.031)),
            ((-.093,.110),(-.029,.038)),((.093,.110),(.029,.038))]:
    cylinder((x+a[0],-1.361,.897+a[1]),(x+b[0],-1.361,.897+b[1]),.011,'#cd764a','enamel',8)
box((x,-1.364,.9),(.088,.010,.058),'#d58554',bevel=.004)
for xx in (x-.054,x+.006):
    path([(xx,-1.315,1.047),(xx,-1.312,1.096),(xx+.016,-1.312,1.112),
          (xx+.058,-1.312,1.112),(xx+.079,-1.312,1.091),(xx+.079,-1.312,1.052)],.010,orange,'enamel')
cylinder((x-.073,-1.289,1.049),(x-.073,-1.289,1.079),.027,iron,'metal',12)
path([(x-.135,-1.234,.889),(x-.14,-1.362,.882),(x-.123,-1.375,.874),(x+.121,-1.375,.874),
      (x+.14,-1.361,.882),(x+.135,-1.234,.889)],.012,saddle,'leather')
box((x,-1.372,.713),(.27,.026,.031),steel,'metal',.009)
# Registration plate sits below the can and clear of the spare.
box((.276,-1.278,.612),(.342,.030,.10),iron,'metal',.012)
patch([(.114,-1.295,.575),(.439,-1.295,.575),(.439,-1.295,.650),(.114,-1.295,.650)],(528,280,1008,390))
for s in (-1,1):
    cylinder((s*.39,-1.245,.566),(s*.39,-1.269,.566),.013,brass,'metal',8)
# Rear cargo well, slatted picnic crate, binoculars and upright map tube.
section='Load bed'
box((0,-.835,.86),(.96,.46,.058),'#ad8054','leather',.015)
for x in (-.305,.305):
    for y in (-.95,-.682):
        box((x,y,.945),(.036,.033,.15),'#ac7c4c','leather',.005)
for z in (.897,.960,1.022):
    for y in (-.965,-.671):
        box((0,y,z),(.65,.021,.039),'#c99d66','leather',.006)
    for x in (-.32,.32):
        box((x,-.817,z),(.020,.306,.039),'#bd915d','leather',.006)
for x in (-.21,-.11,-.01,.09,.19):
    box((x,-.816,.876),(.081,.278,.022),'#d5b27d','leather',.005)
a=V((.43,-.861,.85));b=V((.492,-.918,1.146))
cylinder(a,b,.035,'#d0b47c','cloth',16)
for t in (.02,.96):
    cylinder(a.lerp(b,t-.015),a.lerp(b,t+.025),.039,saddle,'leather',16)

# The folded map lies across a slatted survey case in the load bed.
box((-.055,-.823,.980),(.448,.229,.082),'#899580','cloth',.026,seg=3)
map_pts=[(-.243,-.925,1.022),(.081,-.902,1.022),(.066,-.721,1.022),(-.253,-.744,1.022)]
patch(map_pts,(0,532,400,824))
# Compact field glasses hold the paper down.
for xx in (.061,.127):
    lathe((xx,-.826,1.064),(0,1,0),[(-.075,.013),(-.068,.022),(-.027,.021),(.018,.028),(.071,.036),(.08,.035),(.079,.012)],pine,'rubber',16)
    ring((xx,-.747,1.064),(0,1,0),.029,.004,brass,'metal',16,5)
cylinder((.063,-.835,1.065),(.124,-.835,1.065),.011,steel,'metal',10)

def make_mesh(name, pieces):
    verts=[];faces=[];colors=[];slots=[];smooth=[];face_uv=[]
    materials=[]
    for coords,polys,tint,material,smoothing,uv in pieces:
        offset=len(verts);verts.extend(coords)
        if material not in materials: materials.append(material)
        slot=materials.index(material)
        for i,indices in enumerate(polys):
            faces.append(tuple(offset+j for j in indices))
            colors.append((*rgb(tint),1))
            slots.append(slot)
            smooth.append(smoothing[i] if isinstance(smoothing,list) else smoothing)
            if uv:
                face_uv.append([uv[j] for j in indices])
            elif material=='cloth':
                # Local triplanar placement bakes the weave UVs into glTF.
                a,b,c=(coords[j] for j in indices[:3])
                normal=(b-a).cross(c-a)
                drop=max(range(3),key=lambda axis:abs(normal[axis]))
                axes=[axis for axis in range(3) if axis!=drop]
                face_uv.append([(coords[j][axes[0]]*5,coords[j][axes[1]]*5) for j in indices])
            else:
                face_uv.append(None)
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(verts,[],faces)
    mesh.update()
    for key in materials: mesh.materials.append(mats[key])
    mesh.polygons.foreach_set('material_index',slots)
    mesh.polygons.foreach_set('use_smooth',smooth)
    attr=mesh.color_attributes.new(name='Paint',type='BYTE_COLOR',domain='CORNER')
    mesh.color_attributes.active_color=attr
    attr.data.foreach_set('color_srgb',[c for poly,col in zip(mesh.polygons,colors) for _ in poly.loop_indices for c in col])
    if any(face_uv):
        layer=mesh.uv_layers.new(name='Artwork')
        layer.data.foreach_set('uv',[value for poly,uvs in zip(mesh.polygons,face_uv) for pt in (uvs or [(0,0)]*len(poly.loop_indices)) for value in pt])
    return mesh

def node(name, mesh=None, parent=None, point=(0,0,0)):
    obj=bpy.data.objects.new(name,mesh)
    bpy.context.collection.objects.link(obj)
    obj.parent=parent
    obj.location=point
    if not mesh: obj.empty_display_size=.09
    return obj

def assemble(native):
    roots={}
    if not native:
        body_pieces=[piece for (category,_),group in parts.items() if category=='Body' for piece in group]
        body_mesh=make_mesh('Batched coachwork',body_pieces)
    chassis=node('Chassis',None if native else body_mesh)
    roots['Body']=[chassis]
    for side,letter in [(-1,'L'),(1,'R')]:
        wheel_category='WheelLeft' if side<0 else 'WheelRight'
        mesh=None
        if not native:
            pieces=[p for (cat,_),group in parts.items() if cat==wheel_category for p in group]
            mesh=make_mesh(wheel_category,pieces)
        steer=node('FrontSteer_'+letter,parent=chassis,point=(side*wx,wy,wz))
        front=node('Wheel_F'+letter,mesh,steer)
        rear=node('Wheel_R'+letter,mesh,chassis,(side*wx,-wy,wz))
        roots[wheel_category]=[front,rear]
    if native:
        for (category,title),group in parts.items():
            mesh=make_mesh(title,group)
            for obj in roots[category]:
                node(title,mesh,obj)
    return chassis

chassis=assemble(True)
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=='VIEW_3D':
            space=area.spaces.active
            space.region_3d.view_rotation=V((-3,-4,-2.1)).to_track_quat('-Z','Y')
            space.region_3d.view_distance=4.7
            space.region_3d.view_location=(0,0,.86)
            space.shading.type='MATERIAL'
            space.overlay.show_extras=False
            space.overlay.show_floor=False
            space.overlay.show_axis_x=False
            space.overlay.show_axis_y=False
bpy.context.scene.unit_settings.system='METRIC'
bpy.ops.wm.save_as_mainfile(filepath=str(output/'safari-car.blend'),compress=True)
for obj in list(bpy.context.scene.objects):
    bpy.data.objects.remove(obj,do_unlink=True)
assemble(False)
bpy.ops.export_scene.gltf(filepath=str(output/'safari-car.glb'),export_format='GLB',
    export_yup=True,export_cameras=False,export_lights=False,export_animations=False,
    export_vertex_color='ACTIVE',export_apply=False)
