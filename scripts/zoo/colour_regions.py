"""Keep the drawing UVs inside the matching visible part of the printed animal.

The first UV layer is the reference projection (also used by the demo coat).
The second layer extends the nearest interior colour over newly exposed surfaces.
"""
from collections import defaultdict
import math
import numpy as np
from mathutils.kdtree import KDTree


class ColourRegions:
    width,height=400,256

    def __init__(self,kind,definition,merged=None,*,size=None):
        self.kind=kind
        if size:self.width,self.height=size
        self.regions=np.zeros((self.height,self.width),dtype=np.int16)
        self.ids={}
        self.trees={}
        for part in definition['parts']:
            name=part['name']
            # Markings are surface artwork on the underlying anatomical piece.
            if name.startswith(('Pattern_','Scale_')):continue
            name=(merged or {}).get(name,name)
            number=self.ids.setdefault(name,len(self.ids)+1)
            points=[((x/3.3+.5)*self.width,(.5-y/2.112)*self.height) for x,y in part['points']]
            # Fill the polygon with a horizontal scanline through each texel centre.
            edges=defaultdict(list)
            for a,b in zip(points,points[1:]+points[:1]):
                if a[1]>b[1]:a,b=b,a
                for j in range(max(0,math.ceil(a[1]-.5)),min(self.height,math.ceil(b[1]-.5))):
                    edges[j].append(a[0]+(b[0]-a[0])*(j+.5-a[1])/(b[1]-a[1]))
            for j,hits in edges.items():
                hits.sort()
                for low,high in zip(hits[::2],hits[1::2]):
                    self.regions[j,max(0,math.ceil(low-.5)):min(self.width,math.ceil(high-.5))]=number

    def lookup(self,region):
        if region in self.trees:return self.trees[region]
        mask=self.regions==self.ids[region]
        # Leave a two-texel gutter between sampled colour and the printed contour.
        inner=mask.copy()
        for j in (-2,2):
            inner&=np.roll(mask,j,axis=0)&np.roll(mask,j,axis=1)
        ys,xs=np.nonzero(inner)
        if not len(xs):
            inner=mask;ys,xs=np.nonzero(mask)
        if not len(xs):return None,None
        tree=KDTree(len(xs))
        for index,(x,y) in enumerate(zip(xs,ys)):tree.insert((float(x)+.5,float(y)+.5,0),index)
        tree.balance()
        self.trees[region]=(inner,tree)
        return inner,tree

    def project_region(self,region,paper,inset=False):
        if region not in self.ids:return paper
        mask,tree=self.lookup(region)
        if tree is None:return paper
        result=[]
        for u,v in paper:
            x,y=u*self.width,(1-v)*self.height
            inside=0<=x<self.width and 0<=y<self.height
            if inside and (mask[int(y),int(x)] if inset else self.regions[int(y),int(x)]==self.ids[region]):result.append((u,v))
            else:
                p,_,_=tree.find((x,y,0))
                result.append((p.x/self.width,1-p.y/self.height))
        return result

    def triangle_safe(self,region,coords):
        # A triangle interpolates UVs through its interior. Opposite sides of a
        # concave mask can both be valid while the diagonal crosses another part.
        if region not in self.ids:return coords
        mask,tree=self.lookup(region)
        if tree is None:return coords
        pts=[(u*self.width,(1-v)*self.height) for u,v in coords]
        cx=sum(x for x,y in pts)/len(pts);cy=sum(y for x,y in pts)/len(pts)
        def covered(x,y):
            return 0<=x<self.width and 0<=y<self.height and mask[int(y),int(x)]
        if covered(cx,cy) and all(covered(a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t)
            for a,b in zip(pts,pts[1:]+pts[:1]) for t in (.25,.5,.75)):
            return coords
        point,_,_=tree.find((cx,cy,0))
        return [(point.x/self.width,1-point.y/self.height)]*len(coords)
