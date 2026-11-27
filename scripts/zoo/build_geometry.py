"""Sample reference curves, create rounded watertight surfaces, and emit shared paper geometry.
Run with: uv run --with scipy --with shapely --with pillow python scripts/zoo/build_geometry.py
"""
import json, re, math, argparse
from pathlib import Path
import numpy as np
from scipy.spatial import Delaunay
from scipy.interpolate import LinearNDInterpolator
from scipy.ndimage import distance_transform_edt, gaussian_filter, map_coordinates
from shapely import Polygon, Point, contains_xy, distance as shape_distance, points as shape_points
from shapely.ops import unary_union
from PIL import Image, ImageDraw
from reference_shapes import ANIMALS,part
ROOT=Path(__file__).resolve().parents[2]

def path_points(path):
 tokens=re.findall(r'[MCQLZ]|-?\d+(?:\.\d+)?',path);i=0;points=[];start=None;command='M';p=np.array([0.,0.])
 while i<len(tokens):
  if tokens[i].isalpha():command=tokens[i];i+=1
  if command=='Z':break
  n={'M':2,'L':2,'Q':4,'C':6}[command];vals=list(map(float,tokens[i:i+n]));i+=n
  if command in ['M','L']:
   q=np.array(vals);steps=1 if command=='M' else max(1,int(np.linalg.norm(q-p)/5))
   points.extend([(p+(q-p)*t).tolist() for t in np.linspace(1/steps,1,steps)])
   p=q;command='L'
  else:
   controls=np.array(vals).reshape(-1,2);q=controls[-1];length=sum(np.linalg.norm(b-a) for a,b in zip([p,*controls[:-1]],controls));steps=max(6,int(length/5))
   for t in np.linspace(1/steps,1,steps):
    u=1-t
    value=u*u*p+2*u*t*controls[0]+t*t*q if command=='Q' else u**3*p+3*u*u*t*controls[0]+3*u*t*t*controls[1]+t**3*q
    points.append(value.tolist())
   p=q
 return points

def ellipse_path(cx,cy,rx,ry,angle=0):
 points=[]
 for a in np.linspace(0,math.tau,65)[:-1]:
  x,y=math.cos(a)*rx,math.sin(a)*ry;points.append([cx+x*math.cos(angle)-y*math.sin(angle),cy+x*math.sin(angle)+y*math.cos(angle)])
 return points

def sculpt(poly,depth,radius,scale):
 # Distance-to-outline produces an elliptical rim, with a soft transition to the rounded centre.
 minx,miny,maxx,maxy=poly.bounds;res=2.;pad=8;origin=np.array([minx-pad,miny-pad]);size=np.ceil((np.array([maxx,maxy])-origin+pad)/res).astype(int)
 mask=Image.new('L',tuple(size),0);ImageDraw.Draw(mask).polygon([tuple((np.array(p)-origin)/res) for p in poly.exterior.coords],fill=255)
 d=distance_transform_edt(np.array(mask)>0)*res;d=gaussian_filter(d,1.6)
 def height(points):
  points=np.asarray(points);xy=(points-origin)/res;dist=map_coordinates(d,[xy[:,1],xy[:,0]],order=1,mode='constant',cval=0)
  exact=shape_distance(shape_points(points),poly.boundary);dist=np.where(exact<14,exact,dist)
  return depth*np.sqrt(np.maximum(0,1-np.exp(-2*dist/radius)))
 boundary=np.array(poly.exterior.coords[:-1]);grid=np.array([(x,y) for y in np.arange(miny+4,maxy,7) for x in np.arange(minx+4,maxx,7)])
 grid=grid[contains_xy(poly,grid[:,0],grid[:,1])];grid=grid[np.array([poly.boundary.distance(Point(p))>3 for p in grid])]
 points=np.concatenate([boundary,grid]);tri=Delaunay(points);faces=[]
 for face in tri.simplices:
  triangle=points[face];samples=np.vstack([triangle.mean(axis=0),(triangle+np.roll(triangle,1,axis=0))/2]);
  if all(poly.buffer(.02).covers(Point(p)) for p in samples):faces.append(face.tolist())
 h=height(points);h[:len(boundary)]=0
 return points,h,faces,height,len(boundary)

parser=argparse.ArgumentParser()
parser.add_argument('--only',choices=list(ANIMALS))
only=parser.parse_args().only
geometry_path=ROOT/'scripts/zoo/geometry.json'
definitions_path=ROOT/'src/zoo-definitions.json'
bundle=json.loads(geometry_path.read_text()) if only and geometry_path.exists() else {}
defs=json.loads(definitions_path.read_text()) if only and definitions_path.exists() else {}
for kind,data in ANIMALS.items():
 if only and kind!=only and kind in bundle and kind in defs:continue
 parts=data['parts'];polys=[Polygon(path_points(p['path'])).buffer(0) for p in parts]
 allpoly=unary_union(polys);minx,miny,maxx,maxy=allpoly.bounds
 # Include antenna tips when framing the butterfly.
 if kind=='butterfly':miny=282
 scale=min(3.10/(maxx-minx),1.94/(maxy-miny));cx=(minx+maxx)/2;floor=maxy
 if kind=='lion':cx,floor,scale=627.343,973.83,.00275
 def world(points):return [[(x-cx)*scale,(floor-y)*scale+.045] for x,y in points]
 models=[];surfaces=[];drawparts=[]
 def surface(points):
  pts=np.asarray(points);values=np.zeros(len(pts))
  for poly,func,offset in surfaces:
   inside=contains_xy(poly,pts[:,0],pts[:,1]);values=np.maximum(values,np.where(inside,func(pts)-offset,0))
  return values
 def add(p,poly,follow=False):
  points,h,faces,func,nb=sculpt(poly,p['depth'],p['radius'],scale);xz=world(points);offset=p['offset'];front=h-offset
  if follow:
   bas=surface(points);front=bas+h+.015
   interpolator=LinearNDInterpolator(points,front,fill_value=0.)
   func=lambda pts,f=interpolator: np.nan_to_num(f(np.asarray(pts)));offset=0
  back=front if p.get('bilateral') else h+p['offset']
  verts=[[x,-float(y),z] for (x,z),y in zip(xz,front)]+[[x,float(y),z] for (x,z),y in zip(xz,back)]
  n=len(points);meshfaces=[f for f in faces]+[[n+i for i in reversed(f)] for f in faces]
  for i in range(nb):j=(i+1)%nb;meshfaces.append([i,j,n+j,n+i])
  models.append(dict(name='Paint_'+p['name'],vertices=verts,faces=meshfaces,color=p['color'],pivot=world([p['pivot']])[0] if p.get('pivot') else None,mirror=p.get('mirror',False),motion=('wing' if p['name'].startswith('Wing_') or p.get('motionParent') else 'leg' if 'Leg' in p['name'] else None),motionParent=p.get('motionParent')))
  surfaces.append((poly,func,offset));drawparts.append(dict(name=p['name'],points=world(poly.exterior.coords[:-1]),color=p['color']))
 for p,poly in zip(parts,polys):add(p,poly,follow=p.get('follow',False))
 # Sculpted, staggered teardrop scales conform to the pangolin's domed back.
 if kind=='pangolin':
  armor=Polygon(path_points('M110 711 C270 760 326 629 414 531 C529 396 653 354 785 387 Q991 390 1120 600 L1160 711 L944 710 C879 770 769 794 686 792 C567 794 407 828 281 818 C203 808 146 787 110 711 Z')).buffer(0)
  body,face=(next(poly for p,poly in zip(parts,polys) if p['name']==name) for name in ('Body','Face'))
  armor=armor.intersection(body).difference(face)
  # Large overlapping plates read clearly at scene scale, unlike a field of tiny bumps.
  for row,y in enumerate(range(425,806,82)):
   for col,x in enumerate(range(165,1040,91)):
    x+=40*(row%2)
    poly=Polygon(path_points(f'M{x-55} {y-24} C{x-30} {y-67} {x+33} {y-50} {x+56} {y-18} Q{x+51} {y+26} {x-48} {y+47} Q{x-72} {y+9} {x-55} {y-24} Z')).intersection(armor)
    if poly.geom_type!='Polygon' or poly.area<1100:continue
    p=part('Scale_%02d_%02d'%(row,col),'',.032,-.12,'scale',30,True)
    add(p,poly,follow=True)
 # Inlays follow the sculpted surface and carry their own matching paper coordinates.
 decorations=[]
 for shape in data.get('patterns',[]):decorations.append((path_points(shape),'stripe'))
 for x,y,rx,ry,a in data.get('spots',[]):decorations.append((ellipse_path(x,y,rx,ry,a),'spot'))
 for idx,(points,color) in enumerate(decorations):
  poly=Polygon(points).buffer(0);p=part('Pattern_%02d'%idx,'',.003,0,color,30,True)
  for wing,wingpoly in zip(parts,polys):
   if wing['name'].startswith('Wing_') and wingpoly.covers(poly.representative_point()):
    p['pivot']=wing['pivot'];p['motionParent']=wing['name'];break
  add(p,poly,follow=True)
 lines=[]
 for l in data['lines']:
  raw=path_points(l['path']);coords=world(raw);depth=surface(raw)+.009
  lines.append(dict(points=[[x,-float(d),z] for (x,z),d in zip(coords,depth)],color=l['color'],radius=l['width']*scale*.46))
 eyes=[]
 for e in data['eyes']:
  x,z=world([[e['x'],e['y']]])[0];d=float(surface([[e['x'],e['y']]])[0]);eyes.append(dict(x=x,z=z,y=-d-.012,rx=e['rx']*scale,rz=e['ry']*scale))
 palette={**data['palette'],'ink':'#30494b','stripe':'#526271','spot':data['palette'].get('spot','#ffe7bb')}
 # Centre anatomical details use thin surface strokes, drawn on the same printable coordinates.
 silhouette=world(list(max(allpoly.geoms,key=lambda p:p.area).exterior.coords) if allpoly.geom_type=='MultiPolygon' else list(allpoly.exterior.coords))
 defs[kind]=dict(label=kind.capitalize(),habitat='zoo',modelVersion=3 if kind in ('buffalo','lion') else 2,outline=silhouette,fins=[],eye=[eyes[0]['x'],eyes[0]['z']-1,eyes[0]['rx']],width=1.55,height=.97,depth=.4,
  parts=[{**p,'points':[[x,z-1] for x,z in p['points']]} for p in drawparts],details=[dict(points=[[x,z-1] for x,y,z in l['points']],width=l['radius']*2,color=l['color']) for l in lines],eyes=[dict(x=e['x'],y=e['z']-1,rx=e['rx'],ry=e['rz']) for e in eyes],palette=palette,referenceFrame=dict(cx=cx,floor=floor,scale=scale,size=1254))
 defs[kind]['outline']=[[x,z-1] for x,z in defs[kind]['outline']]
 if kind=='buffalo':
  near=unary_union([poly for p,poly in zip(parts,polys) if p['name'] in ('NearHindLeg','NearFrontLeg','Body')])
  defs[kind]['coatOutline']=[[x,z-1] for x,z in world(near.exterior.coords)]
 # Clip all template pieces, including disconnected antenna tips.
 defs[kind]['fins']=[p['points'] for p in defs[kind]['parts']]
 bundle[kind]=dict(meshes=models,lines=lines,eyes=eyes,palette=palette)
 if kind=='buffalo':
  from buffalo_skin import buffalo_skin
  bundle[kind]['skin']=buffalo_skin(defs[kind])
 print(kind,len(models),'surfaces',sum(len(m['vertices']) for m in models),'vertices',flush=True)
(ROOT/'scripts/zoo/geometry.json').write_text(json.dumps(bundle,separators=(',',':')))
def compact(v):
 if isinstance(v,float):return round(v,5)
 if isinstance(v,list):return [compact(x) for x in v]
 if isinstance(v,dict):return {k:compact(x) for k,x in v.items()}
 return v
(ROOT/'src/zoo-definitions.json').write_text(json.dumps(compact(defs),separators=(',',':')))
