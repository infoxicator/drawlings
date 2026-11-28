"""Draw original Meadow Reserve insignia and weave. Run with Python + Pillow."""
import math
import random
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

out = Path(sys.argv[1])
out.mkdir(parents=True, exist_ok=True)
atlas = Image.new('RGB', (1024, 1024), '#35574d')
ink, ivory, sun, orange = '#254d45', '#f8ecd0', '#f6bd63', '#ce754a'
forest, moss = '#396655', '#699071'
def font(size, condensed=True):
    names = (['/System/Library/Fonts/Supplemental/DIN Condensed Bold.ttf',
              '/usr/share/fonts/truetype/dejavu/DejaVuSansCondensed-Bold.ttf'] if condensed else
             ['/System/Library/Fonts/Supplemental/DIN Alternate Bold.ttf',
              '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'])
    for name in names:
        if Path(name).is_file():
            return ImageFont.truetype(name, size)
    return ImageFont.load_default(size=size)

def arc_text(img, words, center, radius, size, start, end, bottom=False):
    f = font(size, False)
    steps = [f.getlength(ch)+size*.09 for ch in words]
    total = sum(steps)
    dist = 0
    for ch, advance in zip(words, steps):
        angle = math.radians(start+(end-start)*(dist+advance/2)/total)
        dist += advance
        tile = Image.new('RGBA',(size*3,size*3))
        ImageDraw.Draw(tile).text((size*1.5,size*1.5), ch, font=f, anchor='mm',fill=ivory)
        rotation = -math.degrees(angle) if not bottom else 180-math.degrees(angle)
        tile = tile.rotate(rotation, Image.Resampling.BICUBIC)
        px = center[0]+radius*math.sin(angle)
        py = center[1]-radius*math.cos(angle)
        img.paste(tile, (round(px-size*1.5),round(py-size*1.5)),tile)

def tree(d, cx, cy, scale, color):
    def points(ps):
        return [(cx+x*scale,cy+y*scale) for x,y in ps]
    d.polygon(points([(-16,45),(-6,37),(-4,0),(-26,-17),(-37,-21),(-30,-25),(-7,-15),
                      (1,-3),(8,-18),(32,-33),(36,-28),(16,-13),(6,1),(8,36),(18,45)]),fill=color)
    for x,y,w,h in [(-55,-26,32,11),(-35,-36,33,15),(-13,-40,29,13),(10,-45,27,13),(32,-42,27,12),(52,-34,22,10),(17,-28,34,9)]:
        d.ellipse(points([(x-w,y-h),(x+w,y+h)]),fill=color)

badge = Image.new('RGB',(512,512),ink)
d = ImageDraw.Draw(badge)
for inset, width, color in [(10,6,ivory),(22,2,sun),(79,3,sun),(85,2,ivory)]:
    d.ellipse((inset,inset,511-inset,511-inset),outline=color,width=width)
land = Image.new('RGB',(318,318),'#f4ddaa')
ld = ImageDraw.Draw(land)
ld.ellipse((151,55,234,138), fill='#e89752')
for pts,col in [([(0,185),(48,161),(84,167),(146,136),(201,153),(251,138),(318,154),(318,318),(0,318)],'#cda76e'),
                ([(0,178),(51,168),(105,180),(165,162),(242,183),(316,149),(318,318),(0,318)],'#98a481'),
                ([(0,211),(66,202),(131,214),(219,188),(274,194),(318,182),(318,318),(0,318)],'#678b72')]:
    ld.polygon(pts,fill=col)
tree(ld,142,155,1.42,ink)
ld.polygon([(0,251),(56,229),(139,216),(215,231),(318,213),(318,318),(0,318)],fill=ink)
ld.line([(17,254),(87,241),(157,238),(220,245),(295,233)], fill=sun, width=2)
ld.text((158,268),'04',font=font(76),anchor='mm',fill=ivory)
mask=Image.new('L',land.size);ImageDraw.Draw(mask).ellipse((0,0,317,317),fill=255)
badge.paste(land,(97,97),mask)
arc_text(badge,'MEADOW RESERVE',(256,256),204,38,-73,73)
arc_text(badge,'FIELD SERVICE',(256,256),204,33,241,119,True)
for x in (52,460):
    d.polygon([(x,247),(x+7,256),(x,265),(x-7,256)],fill=sun)
atlas.paste(badge,(0,0))
d = ImageDraw.Draw(atlas)
def panel(rect, background, rule):
    x,y,r,b=rect
    d.rectangle(rect,fill=background)
    d.rounded_rectangle((x+5,y+5,r-5,b-5),radius=12,outline=rule,width=3)

panel((528,10,1008,175),ivory,ink)
d.rounded_rectangle((538,20,647,165),radius=7,fill=ink)
d.text((592,89),'04',font=font(112),fill=ivory,anchor='mm')
d.text((662,53),'MEADOW',font=font(65,False),fill=ink,anchor='lm')
d.text((665,119),'RESERVE  /  FIELD UNIT',font=font(30,False),fill=forest,anchor='lm')
panel((528,188,1008,264),ink,sun)
d.text((768,227),'A C A C I A',font=font(49,False),fill=ivory,anchor='mm')
panel((528,280,1008,390),'#ecd6a4',ink)
d.text((767,335),'M R   •   0 4',font=font(75,False),fill=ink,anchor='mm')
panel((528,406,1008,568),'#253832','#a2a393')
for x,r in [(603,48),(741,63),(874,48)]:
    y=485
    d.ellipse((x-r,y-r,x+r,y+r),fill='#eee4c8',outline='#a39a7e',width=5)
    for i in range(13):
        a=math.radians(130+i*23)
        p=[(x+math.cos(a)*j,y+math.sin(a)*j) for j in (r-8,r-15)]
        d.line(p,fill=ink,width=3)
    d.line((x,y,x+r*.53,y-r*.52),fill=orange,width=5)
    d.ellipse((x-4,y-4,x+4,y+4),fill=ink)
for i,c in enumerate((sun,orange,'#a7b79b')):
    d.ellipse((957,450+i*23,968,461+i*23),fill=c)
panel((0,532,400,824),'#e5deba','#b8b896')
rng=random.Random(27)
for i in range(15):
    cx,cy=rng.randrange(20,390),rng.randrange(555,800)
    for radius in (20,28,36):
        pts=[]
        for j in range(49):
            a=math.tau*j/48
            rad=radius*(1+.17*math.sin(3*a+i)+.1*math.cos(5*a))
            pts.append((min(396,max(4,cx+rad*math.cos(a))),min(818,max(538,cy+rad*.6*math.sin(a)))))
        d.line(pts,fill='#9dba9c',width=2)
d.line([(60,804),(98,773),(123,775),(157,735),(220,728),(230,689),(286,665),(347,607)],fill=orange,width=6)
d.text((22,545),'RESERVE  /  TRAIL 04',font=font(32),fill=ink)
panel((528,587,1008,739),'#af633b','#ead3a3')
d.text((768,635),'S U R V E Y',font=font(58,False),fill=ivory,anchor='mm')
d.text((768,701),'MEADOW RESERVE  •  EQUIPMENT',font=font(29),fill=ivory,anchor='mm')
atlas.paste(badge.resize((256,256),Image.Resampling.LANCZOS),(416,744))
atlas.save(out/'markings.png', optimize=True)
weave=Image.new('RGB',(128,128))
for y in range(128):
    for x in range(128):
        value=max(212,min(254,round(240+5*math.cos(x*math.pi*.5)+4*math.sin(y*math.pi*.5)+rng.gauss(0,2.7))))
        weave.putpixel((x,y),(value,value,value))
weave.save(out/'weave.png')

# The bonnet has its own small unwrap. Deliberately offset rally stripes leave
# the crowned center visible in specular light.
hood=Image.new('RGB',(768,640),'#467866')
d=ImageDraw.Draw(hood)
for x0,x1,col in [(211,213,'#eecf87'),(216,241,'#e8dbb2'),(244,250,'#d4a365')]:
    d.rectangle((x0,0,x1,640),fill=col)
# A circular survey compass interrupts the broad stripe.
cx,cy=229,417
d.ellipse((cx-61,cy-61,cx+61,cy+61), fill='#467866')
d.ellipse((cx-54,cy-54,cx+54,cy+54), outline='#ead8a8',width=3)
d.ellipse((cx-47,cy-47,cx+47,cy+47), outline='#cda76b',width=1)
for i in range(8):
    a=math.tau*i/8
    px,py=math.sin(a),-math.cos(a)
    radius=35 if i%2==0 else 20
    d.polygon([(cx,cy),(cx+radius*px,cy+radius*py),(cx+7*px-5*py,cy+7*py+5*px)],fill='#f4e4bc')
    d.polygon([(cx,cy),(cx+radius*px,cy+radius*py),(cx+7*px+5*py,cy+7*py-5*px)],fill='#c4a169')
d.ellipse((cx-4,cy-4,cx+4,cy+4),fill='#f5e8c6')
d.text((451,570),'F I E L D   S E R I E S',font=font(12,False),anchor='mm',fill='#eddab2')
d.line((399,584,503,584),fill='#caa96d',width=2)
# Fine enamel variation stays quiet beside the large graphic at chase scale.
for i in range(22000):
    x,y=rng.randrange(768),rng.randrange(640)
    raw=hood.getpixel((x,y));dv=rng.choice((-4,-3,2,4))
    d.point((x,y),fill=tuple(max(0,min(255,c+dv)) for c in raw))
for i in range(135):
    x,y=rng.randrange(768),rng.randrange(640)
    raw=hood.getpixel((x,y))
    d.line((x,y,x+rng.randrange(1,5),y+rng.choice((-1,0,1))),fill=tuple(min(255,c+10) for c in raw))
hood.save(out/'bonnet.jpg',quality=92)
