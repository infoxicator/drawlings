"""Bake the hull's enamel, inspection panels, stencils and wear into its UV sheet."""
import random, sys
from PIL import Image, ImageDraw, ImageFont
from pathlib import Path
rng=random.Random(714)
w,h=1536,1024
im=Image.new('RGB',(w,h),'#efad32'); d=ImageDraw.Draw(im)
d.rectangle((0,0,190,h),fill='#e9d5a4')
d.rectangle((1180,0,1510,h),fill='#273f45')
d.rectangle((1116,0,1168,h),fill='#ecdfbf')
for y in (255,755):
    d.rectangle((0,y+62,w,y+80),fill='#c66b29')
    d.rounded_rectangle((580,y-58,916,y+55),14,fill='#e6a039',outline='#9a763f',width=3)
    for x in [593,902]:
        for yy in [y-44,y+41]:
            d.ellipse((x-3,yy-3,x+3,yy+3),fill='#536467')
    for x in range(975,1083,17):
        d.polygon([(x,y-28),(x+8,y-28),(x-4,y+19),(x-12,y+19)],fill='#384a48')
for x in [184,216,492,936,1130,1206]:
    d.line((x,0,x,h),fill='#866e43',width=2); d.line((x+3,0,x+3,h),fill='#f7cb73',width=2)
    for y in range(8,h,40):d.ellipse((x+7,y,x+10,y+3),fill='#5d6962')
try: font=ImageFont.truetype('/System/Library/Fonts/Supplemental/DIN Condensed Bold.ttf',83)
except OSError: font=ImageFont.load_default(size=70)
for y,rot in [(255,False),(755,True)]:
    decal=Image.new('RGBA',(310,99)); pen=ImageDraw.Draw(decal);pen.text((12,3),'PELAGIC  07',font=font,fill='#263d40')
    if rot:decal=decal.rotate(180)
    im.paste(decal,(602,y-50),decal)
for i in range(17500):
    x,y=rng.randrange(w),rng.randrange(h);c=im.getpixel((x,y));shift=rng.choice([-19,-12,10])
    d.line((x,y,x+rng.randrange(1,4),y),fill=tuple(max(0,min(255,n+shift)) for n in c))
for i in range(640):
    x,y=rng.randrange(w),rng.randrange(h);d.line((x,y,x+rng.randrange(2,13),y+rng.randrange(-2,3)),fill=rng.choice(['#c58b3e','#e8c991','#a69375']))
im.save(Path(sys.argv[1]))

# A separate stern plate faces the chase camera.
plate=Image.new('RGB',(640,384),'#d49a39');d=ImageDraw.Draw(plate)
d.rounded_rectangle((6,6,633,377),35,fill='#e0ad53',outline='#65594a',width=8)
d.rounded_rectangle((19,18,621,366),28,outline='#f3c57d',width=3)
d.rectangle((27,240,613,350),fill='#323f40')
for x in range(55,247,47):
    d.polygon([(x,251),(x+22,251),(x-6,331),(x-28,331)],fill='#efb454')
def label(size):
    try:return ImageFont.truetype('/System/Library/Fonts/Supplemental/DIN Condensed Bold.ttf',size)
    except OSError:return ImageFont.load_default(size=size)
d.text((44,17),'PELAGIC',font=label(68),fill='#414340')
d.text((274,0),'07',font=label(221),fill='#243b40')
d.text((47,102),'REEF',font=label(61),fill='#414340')
d.text((264,249),'RESEARCH SUB',font=label(52),fill='#eee4c3')
for x in [30,609]:
    for y in [32,351]:
        d.ellipse((x-8,y-8,x+8,y+8),fill='#c0b7a5',outline='#454b47',width=3)
        d.line((x-4,y+3,x+4,y-3),fill='#56594f',width=2)
for i in range(1610):
    x,y=rng.randrange(640),rng.randrange(384);c=plate.getpixel((x,y))
    d.line((x,y,x+rng.randrange(1,7),y+1),fill=tuple(max(0,int(v*.80)) for v in c))
plate.save(Path(sys.argv[1]).with_name('pelagic-plate.png'))

# Tangent-space panel edges catch light from the sides. The enamel and exposed
# metal also have different microsurface finishes in the packed glTF material.
import numpy as np
from PIL import ImageFilter
height=Image.new('L',(w,h),128);seams=ImageDraw.Draw(height)
for x in [184,216,492,936,1130,1206]:
    seams.rectangle((x-2,0,x+1,h),fill=74)
    for y in range(8,h,40):seams.ellipse((x+5,y-2,x+12,y+5),fill=184)
for y in (255,755):
    seams.rounded_rectangle((579,y-58,917,y+56),14,fill=168,outline=101,width=3)
    for x in range(975,1083,17):
        seams.polygon([(x,y-28),(x+8,y-28),(x-4,y+19),(x-12,y+19)],fill=76)
rng_np=np.random.default_rng(3491)
grain=rng_np.normal(0,1.5,(h,w))
surface=np.asarray(height.filter(ImageFilter.GaussianBlur(1.05)),dtype=float)+grain
dy,dx=np.gradient(surface*.028)
normal=np.stack((-dx,dy,np.ones_like(dx)),axis=-1)
normal/=np.linalg.norm(normal,axis=-1,keepdims=True)
Image.fromarray(np.uint8((normal*.5+.5)*255)).save(Path(sys.argv[1]).with_name('pelagic-normal.jpg'),quality=88)
albedo=np.asarray(im,dtype=float)
roughness=np.clip(105+grain*4+(albedo[:,:,0]-albedo[:,:,1])*.10+(128-surface)*.34,63,173)
Image.fromarray(roughness.astype('uint8')).save(Path(sys.argv[1]).with_name('pelagic-roughness.jpg'),quality=84)
