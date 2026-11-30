"""Prepare the coat atlas and section profiles. Run with scipy, shapely, Pillow and numpy."""
import sys, json
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageColor
from scipy.ndimage import distance_transform_edt, gaussian_filter, maximum_filter
from shapely.geometry import Polygon

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'scripts/zoo'))
from drawing_atlas import DrawingAtlas
OUT = ROOT / 'tmp/christmas-models'
OUT.mkdir(parents=True, exist_ok=True)
defs = json.loads((ROOT/'output/christmas-sheets/christmas-definitions.json').read_text())
UNIT = 1000 / 3.3

def paper(points):
    return [(500+x*UNIT, 320-y*UNIT) for x,y in points]

def stroke(image, detail, ink):
    pts = paper(detail['points'])
    if detail['closed']:
        pts.append(pts[0])
    ImageDraw.Draw(image).line(pts, fill=ink, width=max(2,round(detail['width']*UNIT)), joint='curve')

for kind,d in defs.items():
    parts = {p['name']:p for p in d['parts']}
    atlas = DrawingAtlas(parts)
    atlas.panels.clear()  # Every surface has a named, isolated panel.
    geometry = []
    labels = np.zeros((640,1000),np.uint8)
    masks, coats = {}, {}
    # Santa's front fastening ends at the buckle. The belt and hem encircle
    # the back of his coat, while the front placket has no rear counterpart.
    front_only={'Body':['CoatCenterTrim']} if kind=='santa' else {}
    rear_coats={}
    for p in parts.values():
        name = p['name']
        shape = Image.new('L',(1000,640))
        ImageDraw.Draw(shape).polygon(paper(p['points']), fill=255)
        mask = np.array(shape)>0
        owner = p['clipTo'] or name
        if p['clipTo']:
            mask &= masks[owner]
        else:
            masks[name] = mask
            coats[name] = Image.new('RGB',(1000,640),d['palette'][p['color']])
            labels[mask] = atlas.panel([name])+1
            if name in front_only:
                rear_coats[name] = coats[name].copy()
        coats[owner].paste(ImageColor.getrgb(d['palette'][p['color']]), mask=Image.fromarray(mask))
        if p['clipTo'] and owner in rear_coats and name not in front_only[owner]:
            rear_coats[owner].paste(ImageColor.getrgb(d['palette'][p['color']]),mask=Image.fromarray(mask))
        for line in d['details']:
            if line['afterPart']==name:
                stroke(coats[owner],line,d['palette']['ink'])
    marks = Image.new('RGBA',(1000,640))
    for line in d['details']:
        if not line['afterPart']:
            stroke(marks,line,d['palette']['ink'])
    draw = ImageDraw.Draw(marks)
    for e in d['eyes']:
        x,y=paper([(e['x'],e['y'])])[0]
        rx,ry=e['rx']*UNIT,e['ry']*UNIT
        draw.ellipse((x-rx,y-ry,x+rx,y+ry),fill=d['palette']['ink'])
        draw.ellipse((x-rx*.48,y-ry*.54,x-rx*.03,y-ry*.13),fill='#fff7da')
    panels=list(atlas.panels)
    reverse={}
    if d['view']=='front':
        for panel in panels:
            name=panel['names'][0]
            if name in ('Body','Head','MiddleBall','BottomBall'):
                reverse[name]=dict(panel,reverse=True)
                if name in front_only:
                    reverse[name]['frontOnly']=front_only[name]
                atlas.panels.append(reverse[name])
    width,height=atlas.layout()
    image=Image.new('RGB',(width,height))
    surface=np.zeros((640,1000),np.float32)
    for i,panel in enumerate(panels):
        name=panel['names'][0];p=parts[name];mask=masks[name]
        coat=coats[name]
        x,y,w,h=panel['source']
        if name in reverse:
            ax,ay=reverse[name]['at']
            tile=np.pad(np.asarray(rear_coats.get(name,coat))[y:y+h,x:x+w],((4,4),(4,4),(0,0)),mode='edge')
            image.paste(Image.fromarray(tile),(ax-4,ay-4))
        coat.paste(marks, mask=Image.fromarray(np.where(labels==i+1,np.asarray(marks)[:,:,3],0).astype(np.uint8)))
        x,y,w,h=panel['source'];ax,ay=panel['at']
        tile=np.pad(np.asarray(coat)[y:y+h,x:x+w],((4,4),(4,4),(0,0)),mode='edge')
        image.paste(Image.fromarray(tile),(ax-4,ay-4))
        poly=Polygon(p['points']).buffer(0).simplify(.004)
        outline=list(poly.exterior.coords)[:-1]
        dist=gaussian_filter(distance_transform_edt(mask),2)
        radius=max(3,p['radius']*d['referenceFrame']['scale']*UNIT)
        dome=p['depth']*np.sqrt(np.maximum(0,1-np.exp(-(dist/radius)**1.25*1.65)))
        depth=p['offset']
        base=np.full_like(dome,-depth)
        # Trim, knitwear and facial relief sit on the local surface of the torso or head.
        relief=p['follow'] or name.startswith(('Scarf','Button','Cheek')) or name in (
            'Beard','Moustache','Nose','CarrotNose','Beak','BeltBuckle','JingleBell',
            'Collar','HollyBerry','HollyLeaf','LeftCuff','RightCuff','HatBrim','BeanieBrim')
        if relief:
            base=np.maximum(base,gaussian_filter(maximum_filter(surface,size=9),3)-p['depth']*.22)
        front=base+dome
        back=base-dome
        if name in ('ScarfWrap','Collar','HatBrim','BeanieBrim','CoatHemTrim'):
            back=np.minimum(back,-np.maximum(0,base)-dome)
        if d['view']=='side' and name=='Nose':
            back=-front
        if kind in ('reindeer','polarbear') and name=='Body':
            # The near legs are continuous with the belly; move their centre line toward the near flank.
            # The side drawing fixes the muzzle's height and length. Taper its
            # transverse section towards the nose so it stays round head-on.
            nose_x=[point[0] for point in paper(parts['Nose']['points'])]
            tip=(min(nose_x)+max(nose_x))/2; start=min(nose_x)-(max(nose_x)-min(nose_x))
            t=np.clip((np.arange(mask.shape[1])-start)/(tip-start),0,1)
            breadth=1-(.64 if kind=='polarbear' else .48)*t*t*(3-2*t)
            front*=breadth;back*=breadth
            yy=np.arange(mask.shape[0])[:,None]
            bias=np.clip((yy-370)/160,0,1)*.17
            front+=bias;back+=bias
        if kind=='polarbear' and name=='Body':
            # Model the shoulder and haunch under the fur. Preserve the paper
            # contour and taper the cheek into the pad of the muzzle.
            zz,xx=np.ogrid[:640,:1000]
            shoulder=np.exp(-((xx-590)/93)**2-((zz-286)/115)**2)
            haunch=np.exp(-((xx-245)/92)**2-((zz-282)/109)**2)
            relief=.09*(shoulder+haunch)*np.clip(dist/28,0,1)
            front+=relief;back-=relief
        if kind=='polarbear' and name=='Nose':
            # A bear's nose is a rounded pad, broadest behind the tip.
            # End-on, the old mirrored surface stretched into a dark bar.
            yy,xx=np.ogrid[:640,:1000]
            rows,cols=np.where(mask)
            u=(xx-cols.min())/max(1,np.ptp(cols))
            v=(yy-rows.min())/max(1,np.ptp(rows))
            cushion=np.sqrt(np.clip(1-((u-.44)/.67)**2-((v-.48)/.65)**2,0,1))
            front=.021+.112*cushion
            back=-front
        surface=np.where(mask,np.maximum(surface,front),surface)
        np.savez_compressed(OUT/f'{kind}-{name}.npz',front=front[y:y+h,x:x+w].astype('f'),back=back[y:y+h,x:x+w].astype('f'))
        geometry.append(dict(name=name,outline=outline,pivot=p['pivot'],baseColor=d['palette'][p['color']]))
    image.save(OUT/f'{kind}.png')
    (OUT/f'{kind}.json').write_text(json.dumps(dict(width=width,height=height,panels=atlas.panels,geometry=geometry)))
