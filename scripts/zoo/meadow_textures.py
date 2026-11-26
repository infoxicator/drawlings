"""Small seamless albedo tiles for the vegetation, earth and exposed wood."""
from io import BytesIO
import math
import random

import numpy as np
from PIL import Image, ImageDraw


def tiles():
    r=random.Random(1837)
    size=384
    def canvas(colour):
        return Image.new('RGB',(size,size),colour)
    def wrapped(draw,points,color):
        xs,ys=zip(*points)
        for dx in ([0,size] if min(xs)<0 else [0,-size] if max(xs)>=size else [0]):
            for dy in ([0,size] if min(ys)<0 else [0,-size] if max(ys)>=size else [0]):
                draw.polygon([(x+dx,y+dy) for x,y in points],fill=color)
    def leaf(draw,x,y,a,l,w,tint):
        dx,dy=math.cos(a),math.sin(a)
        wrapped(draw,[(x,y),(x+l*.46*dx-w*dy,y+l*.46*dy+w*dx),(x+l*dx,y+l*dy),
                      (x+l*.58*dx+w*dy,y+l*.58*dy-w*dx)],tint)
    canopy=canvas((201,208,193));d=ImageDraw.Draw(canopy)
    for _ in range(490):
        x=r.uniform(0,size);y=r.uniform(0,size);a=r.uniform(0,math.tau)
        depth=r.uniform(0,1)
        for j in range(6):
            advance=j*2.7
            light=int(176+depth*51+r.uniform(-12,13))
            leaf(d,x+advance*math.cos(a),y+advance*math.sin(a),a+(.91 if j%2 else -.91),
                 r.uniform(6,14),r.uniform(2,4),(light,min(255,light+7),max(0,light-12)))
    ground=canvas((233,232,218));d=ImageDraw.Draw(ground)
    for _ in range(4100):
        x=r.uniform(0,size);y=r.uniform(0,size);v=int(r.uniform(195,251))
        leaf(d,x,y,r.uniform(0,math.tau),r.uniform(.8,6.6),r.uniform(.3,1.1),(v,min(255,v+1),max(0,v-8)))
    yy,xx=np.mgrid[0:size,0:size]*math.tau/size
    u=xx+.046*np.sin(yy*2+xx*2)+.025*np.sin(yy*4-xx)
    grooves=np.maximum(0,np.cos(u*17+.7*np.sin(yy+4*u)))**9
    value=223+8*np.sin(7*u)+7*np.sin(29*u-yy)-41*grooves
    bark=Image.fromarray(np.uint8(np.clip(np.stack((value+1,value-2,value-6),-1),0,255)))
    encoded=[]
    for im in [ground,canopy,bark]:
        out=BytesIO();im.save(out,format='JPEG',quality=88);encoded.append(out.getvalue())
    return encoded
