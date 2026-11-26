"""Build the zoo's oak savanna in glTF coordinates (Y up), deterministically.

Run with python3 scripts/zoo/build_habitat.py. Requires numpy and Pillow.
The visitor clearing uses the same ground surface and pond position as zooMotion.
"""
import json
import math
import random
import struct
from pathlib import Path
from meadow_textures import tiles

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
rng = random.Random(98127)
sin, cos, exp, tau = math.sin, math.cos, math.exp, math.tau
trees = [(-9.8,-4.5,1.18),(-5.6,-11,.71),(1.7,-11.2,.83),(10.1,-5.4,1.36),
         (-14,-1.5,.97),(14.1,-1.8,1.18),(-16,-12,1.28),(16,-13,1.4)]
groups = {}
TERRAIN, LEAVES, WOOD = 2, 3, 4


def rgb(hex_value):
    v=np.array(list(bytes.fromhex(hex_value)))/255
    return np.where(v<.04045,v/12.92,((v+.055)/1.055)**2.4)


def mesh(name):
    return groups.setdefault(name, ([],[],[]))


def add(name, positions, colors, faces):
    verts,tones,indices=mesh(name)
    offset=len(verts)
    verts.extend(positions)
    tones.extend(colors)
    indices.extend(tuple(i+offset for i in f) for f in faces)


def unit(v):
    return v/max(np.linalg.norm(v),1e-9)


def ground(x,z):
    height=-.38+.42*math.sqrt(max(0,1-x*x/225-(z+1)**2/49))
    rim=max(0,min(1,(abs(x)-10)/4))+max(0,min(1,(-z-4)/5))
    back=max(0,min(1,(-z-5)/8))
    return height+rim*(.35+.29*sin(x*.51+z*.27)+.21*sin(z*.78-x*.37))+back*(.96+.45*cos(x*.45+z*.24))


def shoreline(t):
    return 1+.044*sin(3*t+.4)+.024*sin(5*t-1)+.023*sin(8*t)


def pond(x,z):
    u,v=(x-5)/2.64,(z-.8)/1.37
    return math.hypot(u,v)/shoreline(math.atan2(v,u))


def floor(x,z):
    d=pond(x,z)
    return ground(x,z)-.31*max(0,min(1,(1.15-d)/.28))


def path(x,z):
    return abs(z-(1.43+.65*sin(.38*x+.56)-.11*x))


def mix(a,b,t):
    return a+(b-a)*max(0,min(1,t))


grass,dry,trail,bank=map(rgb,['709557','baab76','c7ab80','988971'])
lightgrass=rgb('99ae6d')
# Larger distant patches read as meadow; fine variation and a trodden track
# supply scale in the open space between the herds.
xs=np.linspace(-45,45,226);zs=np.linspace(-30,19,125)
verts=[];colors=[];faces=[]
for j,z0 in enumerate(zs):
    for i,x0 in enumerate(xs):
        x=x0+rng.uniform(-.075,.075);z=z0+rng.uniform(-.075,.075)
        y=floor(x,z);d=pond(x,z)
        broad=.46+.21*sin(x*.68+z*.42)+.15*sin(z*1.39-x*.29)+.11*cos(x*1.81-z*.67)
        c=mix(grass,lightgrass,broad)
        c=mix(c,dry,.17+.22*sin(x*.44-z*.78)+.10*cos(x*1.4+z))
        c=mix(c,trail,.71*exp(-(path(x,z)/(.53+.14*cos(x)))**2))
        c=mix(c,bank,max(0,1-abs(d-1.02)/.18))
        shadow=0
        for tx,tz,s in trees:
            shadow=max(shadow,.43*exp(-((x-tx-.9*s)/(2.55*s))**2-((z-tz-.55*s)/(1.6*s))**2))
        verts.append((x,y,z));colors.append(c*(1-shadow)*rng.uniform(.95,1.05))
        k=j*len(xs)+i
        if i and j:faces.extend([(k,k-len(xs),k-1),(k-1,k-len(xs),k-len(xs)-1)])
add('Meadow and animal trails',verts,colors,faces)


def limb(start,end,r1,r2,tone,name='Bark and branches',sides=7):
    p,q=np.array(start),np.array(end);axis=unit(q-p)
    a=unit(np.cross(axis,[0,0,1] if abs(axis[2])<.9 else [1,0,0]));b=np.cross(axis,a)
    pos=[];col=[];fac=[]
    for center,radius in ((p,r1),(q,r2)):
        for j in range(sides):
            d=a*cos(j*tau/sides)+b*sin(j*tau/sides)
            pos.append(center+d*radius*(1+.06*sin(3*j)));col.append(tone*(.77+.25*max(0,d[1])+.15*cos(j*2.1)))
    for i in range(sides):
        j=(i+1)%sides;fac.extend([(i,j,sides+i),(j,sides+j,sides+i)])
    add(name,pos,col,fac)


def stone(center,size,color,name='Outcrops and river stones'):
    x,y,z=center;rx,ry,rz=size;v=[];c=[];f=[];n=8;phase=rng.random()*tau
    for h,r in ((-.35,.65),(.08,1),(.66,.78),(.92,.42)):
        for j in range(n):
            a=j*tau/n+phase+rng.uniform(-.14,.14);rj=r*rng.uniform(.84,1.09)
            v.append((x+rx*rj*cos(a),y+ry*(h+rng.uniform(-.08,.08)),z+rz*rj*sin(a)))
            c.append(color*(.78+.23*h+rng.uniform(-.05,.06)))
    for i in range(3*n):
        j=i//n*n+(i+1)%n;f.extend([(i,i+n,j),(j,i+n,j+n)])
    for j in range(1,n-1):f.append((3*n,3*n+j+1,3*n+j))
    add(name,v,c,f)


# Scalloped banks, damp sand and water shaded from the littoral shelf into the pool.
wv=[(5,-.112,.8)];wc=[rgb('468e86')];wf=[];n=112
for ring in range(1,13):
    f=ring/12
    for j in range(n):
        t=j*tau/n;r=f*shoreline(t)
        x=5+2.64*cos(t)*r;z=.8+1.37*sin(t)*r
        wv.append((x,-.112+.002*sin(7*x+12*z),z))
        wc.append(mix(rgb('438b87'),rgb('95b99b'),f**2.7)*(.975+.025*sin(13*z+1.6*sin(x*3))))
        a=1+(ring-1)*n+j;b=1+(ring-1)*n+(j+1)%n
        if ring==1:wf.append((0,b,a))
        else:wf.extend([(a-n,b,a),(a-n,b-n,b)])
add('Water',wv,wc,wf)
for _ in range(90):
    t=rng.uniform(0,tau);r=shoreline(t)*rng.uniform(.88,1.06)
    x=5+2.64*r*cos(t);z=.8+1.37*r*sin(t)
    # Keep one open, shallow beach.
    if 1.1<t<2.4 and rng.random()<.81:continue
    s=rng.uniform(.044,.18);stone((x,max(floor(x,z),-.16),z),(s,s*.62,s*.77),rng.choice([rgb('a59e81'),rgb('8a8e79'),rgb('bbb398')]))
for _ in range(48):
    x=rng.uniform(2.5,7.5);z=rng.uniform(-.56,2.2)
    if pond(x,z)>.88:continue
    length=rng.uniform(.05,.31);width=rng.uniform(.007,.017)
    add('Water glints',[(x,-.107,z),(x+length*.4,-.106,z-width),(x+length,-.106,z),
                       (x+length*.49,-.106,z+width*.5)],[rgb('a8cbc0')]*4,[(0,2,1),(0,3,2)])

bark=rgb('826447')
leaf_palette=list(map(rgb,['557948','67834a','7b914b','8a9b54','507446','719459']))
def crown(center,radii,tone):
    # Overlapping irregular lobes give each bough its own light and silhouette.
    # Leaf sprays at their edges break up the outline against the sky.
    x,y,z=center;rx,ry,rz=radii
    n=9;v=[];c=[];f=[];phase=rng.uniform(0,tau)
    for ring,(h,r) in enumerate([(-.85,.33),(-.46,.85),(.09,1),(.62,.76),(.88,.39)]):
        for j in range(n):
            a=(j+.36*(ring%2))*tau/n+phase;d=r*rng.uniform(.79,1.18)
            v.append((x+cos(a)*rx*d,y+(h+rng.uniform(-.14,.14))*ry,z+sin(a)*rz*d))
            c.append(tone*(.59+.42*(h+1)/2+.15*cos(a+.7)+rng.uniform(-.07,.11)))
    for ring in range(4):
        for j in range(n):
            a=ring*n+j;b=ring*n+(j+1)%n;f.extend([(a,a+n,b),(b,a+n,b+n)])
    for j in range(1,n-1):f.extend([(0,j,j+1),(4*n,4*n+j+1,4*n+j)])
    add('Oak foliage',v,c,f)
    # Small folded leaves at the sunlit edges of the crown.
    v=[];c=[];f=[]
    for _ in range(23):
        a=rng.uniform(0,tau);h=rng.uniform(-.52,.96);r=math.sqrt(1-h*h)
        p=np.array([x+rx*r*cos(a),y+ry*h,z+rz*r*sin(a)])
        direction=np.array([cos(a),rng.uniform(-.1,.55),sin(a)])*rng.uniform(.09,.22)*rx
        width=np.array([-sin(a),.23,cos(a)])*np.linalg.norm(direction)*.38
        i=len(v);v.extend([p,p+direction*.5+width,p+direction,p+direction*.5-width,p+direction*.55+[0,.025,0]])
        c.extend([tone*.87,tone*1.04,tone*1.17,tone*.92,tone*1.18])
        f.extend([(i,i+1,i+4),(i+1,i+2,i+4),(i+2,i+3,i+4),(i+3,i,i+4)])
    add('Oak leaf sprays',v,c,f)


def oak(x,z,scale):
    y=ground(x,z);base=np.array([x,y-.05,z]);s=scale
    fork=base+np.array([rng.uniform(-.29,.29),2.15,rng.uniform(-.18,.18)])*s
    middle=(base+fork)*.5+[.15*s,0,-.08*s]
    limb(base,middle,.36*s,.249*s,bark);limb(middle,fork,.25*s,.20*s,bark)
    for j in range(6):
        a=tau*j/6+rng.random()*.35
        root=base+[cos(a)*.78*s,.025,sin(a)*.7*s];limb(base+[0,.52*s,0],root,.205*s,.028*s,bark)
    phase=rng.random()*tau
    for j in range(7):
        a=phase+tau*j/7;length=rng.uniform(1.22,2.23)*s
        start=fork-[0,rng.uniform(.04,.60)*s,0]
        elbow=start+np.array([cos(a)*length*.58,rng.uniform(.42,.83)*s,sin(a)*length*.58])
        tip=elbow+np.array([cos(a+.21)*length*.49,rng.uniform(.55,1.15)*s,sin(a+.21)*length*.49])
        limb(start,elbow,.157*s,.091*s,bark);limb(elbow,tip,.096*s,.043*s,bark)
        for k in range(3):
            a2=a+(k-1)*1.04;reach=rng.uniform(.42,1.05)*s
            end=tip+np.array([cos(a2)*reach,rng.uniform(.38,.81)*s,sin(a2)*reach])
            limb(tip,end,.056*s,.017*s,bark)
            tone=leaf_palette[(j+k)%len(leaf_palette)]*rng.uniform(.9,1.08)
            crown(end,np.array([.80,.49,.71])*rng.uniform(.8,1.18)*s,tone)
            crown(end+[-.30*s,.22*s,.17*s],np.array([.6,.42,.55])*s,tone*1.06)
    crown(fork+[0,1.98*s,0],(1.14*s,.74*s,1.12*s),leaf_palette[3])
for tx,tz,s in trees:oak(tx,tz,s)

def pine(x,z,h):
    base=ground(x,z);radius=h*.205
    limb((x,base,z),(x,base+h*.93,z),h*.039,.025,bark,'Pine trunks')
    for level in range(6):
        t=level/6;wide=radius*(1-t*.84);y=base+h*(.22+t*.76)
        n=13;v=[];c=[];f=[];phase=rng.uniform(0,tau)
        tone=mix(rgb('3d695e'),rgb('709080'),t)
        for ring,(lift,spread) in enumerate([(0,.17),(.04,1),(.19,.64),(.31,.12)]):
            for j in range(n):
                a=j*tau/n+phase;d=wide*spread*rng.uniform(.78,1.17)
                v.append((x+d*cos(a),y+h*lift*(1-.56*t)+rng.uniform(-.028,.028)*h,z+d*sin(a)))
                c.append(tone*(.64+.13*ring+.16*cos(a+.7)+rng.uniform(-.05,.05)))
        for j in range(3*n):
            k=j//n*n+(j+1)%n;f.extend([(j,j+n,k),(k,j+n,k+n)])
        add('Pine boughs',v,c,f)
for px,pz in [(-15,-6),(-7.3,-13),(-1,-10.7),(6.1,-11.8),(18,-8)]:
    for j in range(4):
        pine(px+rng.uniform(-1.4,1.4),pz+rng.uniform(-.9,.9),rng.uniform(2.4,5.4))

def birch(x,z,h):
    base=ground(x,z);tone=rgb('c6c2a5')
    for j in range(3):
        a=j*tau/3+.5
        start=np.array([x,base,z]);fork=start+[cos(a)*.35,h*.58,sin(a)*.35]
        top=start+[cos(a)*.76,h*(.90+.08*j),sin(a)*.76]
        limb(start,fork,h*.022,h*.014,tone,'Birch bark')
        limb(fork,top,h*.014,.012,tone,'Birch bark')
        for k in range(6):
            t=(k+.4)/7;b=fork*(1-t)+top*t
            angle=a+(-1 if k%2 else 1)*1.2
            tip=b+[cos(angle)*(.8-.57*t),.46,sin(angle)*(.8-.57*t)]
            limb(b,tip,.033,.009,tone,'Birch bark')
            crown(tip,(.62-.25*t,.66-.29*t,.54-.17*t),rgb('87a756')*rng.uniform(.81,1.1))
for x,z,h in [(-11.2,-2.3,4.3),(-2.9,-8.4,4.6),(6.7,-7.1,4.75),(12.4,-2.4,4.1)]:
    birch(x,z,h)
# Distant wooded folds frame the clearing with progressively cooler colours.
for row in range(3):
    v=[];c=[];f=[];z=-24-row*5;h=2.7+row*.95
    tone=rgb(['829575','8ea79a','a4b8b0'][row])
    for i in range(91):
        x=i-45;crest=h+.50*sin(x*.27+row)+.54*sin(x*.47-row*.61)+.27*cos(x*.85)+.07*rng.random()
        for k in range(4):
            t=k/3;v.append((x,crest*(1-t)-.29*t,z+5*t));c.append(tone*(1.06-.18*t+.035*cos(x*.77)))
        if i:
            for k in range(3):
                a=i*4+k;f.extend([(a-4,a-3,a),(a,a-3,a+1)])
    add('Wooded hills',v,c,f)
# A lower tier of coppice fills the space below distant crowns and joins the
# treeline to its actual terrain. Keep the foreground trail and pond accessible.
for i in range(55):
    x=rng.uniform(-24,24);z=rng.uniform(-15,-8.4);h=rng.uniform(.31,.94)
    crown((x,ground(x,z)+.45*h,z),(h*1.24,h*.67,h*.98),rgb('739467')*rng.uniform(.84,1.13))
for i in range(49):
    x=rng.uniform(-33,33);z=rng.uniform(-17,-10);s=rng.uniform(.60,1.45)
    c=rgb('768b66')*rng.uniform(.81,1.05)
    base=ground(x,z)
    limb((x,base-.02,z),(x,base+1.65*s,z),.105*s,.06*s,bark)
    crown((x,base+1.65*s,z),(1.31*s,1.02*s,1.15*s),c)
for x,z,s in [(-7.9,-3.9,.71),(-11,1,.83),(8.7,-4,.78),(11,2.5,.72),(-4.1,-6.2,.50),(1,-7.5,.63),(-8,5.2,.40),(8.6,5.6,.44)]:
    for j in range(6):
        u=x+rng.uniform(-1.4,1.4);v=z+rng.uniform(-.65,.65);r=s*rng.uniform(.32,1)
        stone((u,floor(u,v),v),(r*1.38,r*.87,r*.95),rng.choice([rgb('989681'),rgb('acaa90'),rgb('818778')]))
# Wild grasses, flowering drifts and reeds. Keep tuft stems sparse in walked areas.
grass_tones=list(map(rgb,['8b9c4d','b1b85d','99a756','bbaa5b','758944']))
def tuft(x,z,h,count,tone,flower=False):
    v=[];c=[];f=[];y=floor(x,z)-.012
    for j in range(count):
        a=rng.random()*tau;rad=h*rng.uniform(.02,.46);dx,dz=cos(a),sin(a)
        bx=x+rad*dx;bz=z+rad*dz;l=h*rng.uniform(.53,1.2);w=l*.074
        i=len(v);v.extend([(bx-w*dz,y,bz+w*dx),(bx+w*dz,y,bz-w*dx),(bx+dx*l*.20-w*dz*.62,y+l*.64,bz+dz*l*.20+w*dx*.62),(bx+dx*l*.20+w*dz*.62,y+l*.64,bz+dz*l*.20-w*dx*.62),(bx+dx*l*.51,y+l,bz+dz*l*.51)])
        c.extend([tone*.64,tone*.64,tone,tone*1.04,tone*1.24]);f.extend([(i,i+1,i+2),(i+1,i+3,i+2),(i+2,i+3,i+4)])
    add('Grasses and sedges',v,c,f)
    if flower:
        stem=np.array([x,y,z]);tip=stem+[h*.18,h*1.22,0]
        limb(stem,tip,.009,.006,rgb('71854b'),'Flower stems',4)
        petals=rng.choice([rgb('e1b44d'),rgb('e9dbad'),rgb('b29bb7')]);v=[tip];c=[rgb('c89c41')];f=[]
        for j in range(10):
            a=j*tau/10;l=h*(.17 if j%2==0 else .075)
            v.append(tip+[l*cos(a),l*.32,l*sin(a)]);c.append(petals);f.append((0,1+(j+1)%10,1+j))
        add('Meadow flowers',v,c,f)
for _ in range(3500):
    x=rng.uniform(-16,16);z=rng.uniform(-10,7.9);d=pond(x,z)
    if d<1.02 or (path(x,z)<.64 and rng.random()<.91):continue
    dense=sin(x*1.29+z*.6)+.72*cos(z*2.4-x*.7)
    if dense<.38 and rng.random()<.77:continue
    h=rng.uniform(.095,.34)*(1.28 if z<-3 or z>4 else .79)
    flower=dense>1.18 and rng.random()<.28 and d>1.21
    tuft(x,z,h,rng.randrange(4,8),rng.choice(grass_tones),flower)
for _ in range(128):
    a=rng.uniform(0,tau);r=shoreline(a)*rng.uniform(.95,1.09)
    if sin(a)>.48:continue
    x=5+2.64*r*cos(a);z=.8+1.37*r*sin(a)
    tuft(x,z,rng.uniform(.21,.52),5,rgb('829046'))
    if rng.random()<.14:
        p=np.array([x,floor(x,z),z]);q=p+[.045,.57,-.02]
        limb(p,q,.011,.008,rgb('808845'),'Reeds',5)
        limb(q-[.006,.094,0],q+[.006,.065,0],.026,.022,rgb('826441'),'Reeds',6)

# Flowering clumps at the near edge of the clearing, in open daylight.
for x,z in [(-6.4,4.8),(-3.5,5.6),(2.7,4.7),(7.9,4.2),(-4.5,-2.7)]:
    flower_tone=rng.choice([rgb('f4dd96'),rgb('ece4be'),rgb('e6b881')])
    for j in range(22):
        px=x+rng.gauss(0,.46);pz=z+rng.gauss(0,.24)
        h=rng.uniform(.18,.33);y=floor(px,pz)
        tuft(px,pz,h*.70,4,rgb('7b9956'))
        stem=np.array([px,y,pz]);tip=stem+[.041,h,.022]
        limb(stem,tip,.009,.005,rgb('6c894d'),'Flower stems',4)
        v=[tip+[0,.004,0]];c=[rgb('c59746')];f=[]
        for k in range(16):
            a=tau*k/16;l=h*(.22 if k%2==0 else .09)
            v.append(tip+[cos(a)*l,l*.27,sin(a)*l]);c.append(flower_tone);f.append((0,1+(k+1)%16,k+1))
        add('Meadow flowers',v,c,f)

# Vertex colours are stored in linear space, as required by glTF.
binary=bytearray();views=[];accessors=[];nodes=[];meshes=[]
def accessor(array,component,kind,target,normalized=False,bounds=False):
    while len(binary)%4:binary.append(0)
    data=array.tobytes();view=len(views)
    views.append(dict(buffer=0,byteOffset=len(binary),byteLength=len(data),target=target));binary.extend(data)
    a=dict(bufferView=view,componentType=component,count=len(array),type=kind)
    if normalized:a['normalized']=True
    if bounds:a.update(min=array.min(axis=0).tolist(),max=array.max(axis=0).tolist())
    accessors.append(a);return len(accessors)-1
for name,(vertices,colors,faces) in groups.items():
    pts=np.array(vertices,dtype='<f4');tri=np.array(faces,dtype=int)
    # Give broad surfaces continuous normals. Foliage and grass are two-sided.
    normals=np.zeros_like(pts)
    face_n=np.cross(pts[tri[:,1]]-pts[tri[:,0]],pts[tri[:,2]]-pts[tri[:,0]])
    if name=='Meadow and animal trails' and face_n[:,1].mean()<0:
        tri=tri[:,::-1];face_n*=-1
    for j in range(3):np.add.at(normals,tri[:,j],face_n)
    normals/=np.maximum(np.linalg.norm(normals,axis=1)[:,None],1e-9)
    normals[np.linalg.norm(normals,axis=1)<.1]=[0,1,0]
    brightness=1.28 if name=='Oak foliage' else 1.17 if name=='Meadow and animal trails' else 1.0
    colors=np.clip(np.array(colors)*brightness*255+.5,0,255).astype('uint8')
    colors=np.column_stack([colors,np.full(len(pts),255,dtype='uint8')])
    indices=tri.astype('<u4' if len(pts)>65535 else '<u2').flatten()
    attr=dict(POSITION=accessor(pts,5126,'VEC3',34962,bounds=True),NORMAL=accessor(normals,5126,'VEC3',34962),COLOR_0=accessor(colors,5121,'VEC4',34962,True))
    material=int(name.startswith('Water'))
    x,y,z=pts.T
    if name in ('Oak foliage','Pine boughs'):
        material=LEAVES;uv=np.stack((x*.56+z*.23,y*.68-z*.28),-1)
    elif name in ('Bark and branches','Birch bark','Pine trunks'):
        material=WOOD;uv=np.stack((x*1.18+z*.73,y*.55),-1)
    elif name in ('Meadow and animal trails','Outcrops and river stones'):
        material=TERRAIN;uv=np.stack((x*.65,z*.65+y*.37),-1)
    if material>=TERRAIN:attr['TEXCOORD_0']=accessor(uv.astype('<f4'),5126,'VEC2',34962)
    primitive=dict(attributes=attr,indices=accessor(indices,5125 if indices.itemsize==4 else 5123,'SCALAR',34963),material=material)
    nodes.append(dict(name=name,mesh=len(meshes)));meshes.append(dict(name=name,primitives=[primitive]))
mats=[dict(name=n,doubleSided=True,pbrMetallicRoughness=dict(metallicFactor=0,roughnessFactor=r)) for n,r in [('Meadow',.95),('Pond',.36)]]
images=[];textures=[]
for i,(name,tile) in enumerate(zip(['Meadow floor','Leaf clusters','Weathered bark'],tiles())):
    while len(binary)%4:binary.append(0)
    views.append(dict(buffer=0,byteOffset=len(binary),byteLength=len(tile)))
    binary.extend(tile);images.append(dict(name=name,bufferView=len(views)-1,mimeType='image/jpeg'))
    textures.append(dict(source=i))
    mats.append(dict(name=name,doubleSided=True,pbrMetallicRoughness=dict(metallicFactor=0,roughnessFactor=.96,baseColorTexture=dict(index=i))))
g=dict(images=images,textures=textures,asset=dict(version='2.0',generator='Little Zoo habitat'),scene=0,scenes=[dict(nodes=list(range(len(nodes))))],nodes=nodes,meshes=meshes,materials=mats,buffers=[dict(byteLength=len(binary))],accessors=accessors,bufferViews=views)
raw=json.dumps(g,separators=(',',':')).encode();raw+=b' '*(-len(raw)%4);binary+=b'\0'*(-len(binary)%4)
file=struct.pack('<4sII',b'glTF',2,28+len(raw)+len(binary))+struct.pack('<I4s',len(raw),b'JSON')+raw+struct.pack('<I4s',len(binary),b'BIN\0')+binary
(ROOT/'public/models/zoo-habitat.glb').write_bytes(file)
print(f'{len(nodes)} habitat batches, {sum(len(f) for v,c,f in groups.values()):,} triangles, {len(file)/1e6:.1f} MB')
