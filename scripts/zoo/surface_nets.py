"""Extract a welded surface and its source regions from a sampled solid."""
import numpy as np


def surface_nets(axes,step,field,volumes,names):
    xs,ys,zs=axes
    occupied=field>0
    offsets=np.array([[i,j,k] for i in (0,1) for j in (0,1) for k in (0,1)])
    corners=np.stack([occupied[i:i+len(xs)-1,j:j+len(ys)-1,k:k+len(zs)-1] for i,j,k in offsets])
    cells=np.array(np.nonzero(corners.any(axis=0)&~corners.all(axis=0))).T
    labels=np.full(occupied.shape,-1,dtype=int);labels[tuple(cells.T)]=np.arange(len(cells))
    sums=np.zeros(cells.shape);counts=np.zeros(len(cells))
    for i,a in enumerate(offsets):
        for b in offsets[i+1:]:
            if abs(a-b).sum()!=1:continue
            fa=field[tuple((cells+a).T)];fb=field[tuple((cells+b).T)]
            hit=(fa>0)!=(fb>0)
            t=fa[hit]/(fa[hit]-fb[hit])
            sums[hit]+=a+t[:,None]*(b-a);counts[hit]+=1
    vertices=(cells+sums/counts[:,None])*step+[xs[0],ys[0],zs[0]]
    faces=[];regions=[]
    for axis in range(3):
        side=(axis+1)%3;other=(axis+2)%3
        edges=np.array(np.nonzero(occupied!=np.roll(occupied,-1,axis=axis))).T
        side_offset=np.eye(3,dtype=int)[side];other_offset=np.eye(3,dtype=int)[other]
        ids=np.column_stack([labels[tuple((edges-d).T)] for d in (0,side_offset,side_offset+other_offset,other_offset)])
        assert np.all(ids>=0)
        faces.extend(ids.tolist())
        winner=np.argmax(np.stack([v[tuple(edges.T)] for v in volumes]),axis=0)
        regions.extend([names[i] for i in winner])
    return vertices.tolist(),faces,regions
