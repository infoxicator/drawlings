"""Join the four anatomical leg volumes to the rib cage before skinning.

Sample the same profiles used by the sheet. Surface nets place one shared vertex
in each boundary cell, including the transitions from the shoulders to the legs.
"""
import numpy as np
from scipy.ndimage import gaussian_filter1d

LEG_NAMES=('NearHindLeg','NearFrontLeg','FarHindLeg','FarFrontLeg')


def buffalo_skin(definition):
    step=.016
    axes=[np.arange(lo,hi,step) for lo,hi in [(-1.64,1.65),(-.65,.66),(-.05,2.08)]]
    xs,ys,zs=axes
    names=('Body',*LEG_NAMES)
    profiles={p['name']:p['points'] for p in definition['parts']}
    X,Y,Z=np.ix_(*axes)
    volumes=[]
    for name in names:
        p=np.asarray(profiles[name])
        # Use curve intersections, including the hoof soles, at subcell precision.
        body=name=='Body'
        along=p[:,0] if body else p[:,1]+1
        across=p[:,1]+1 if body else p[:,0]
        limits=[]
        for v in (xs if body else zs):
            nxt=np.roll(along,-1);cross=(along>v)!=(nxt>v)
            hits=across[cross]+(v-along[cross])*(np.roll(across,-1)[cross]-across[cross])/(nxt[cross]-along[cross])
            limits.append((min(hits),max(hits)) if len(hits) else (0,0))
        lo,hi=np.array(limits).T
        if body:
            active=hi>lo
            xs_active=xs[active]
            # The apron has a scalloped lower edge. Its tufts affect their own
            # tips; the broad cheek above follows a smooth anatomical section.
            bottom=gaussian_filter1d(np.interp(xs,xs_active,lo[active]),2.8)[:,None,None]
            top=gaussian_filter1d(np.interp(xs,xs_active,hi[active]),1.7)[:,None,None]
        lo,hi=(lo[:,None,None],hi[:,None,None]) if body else (lo[None,None,:],hi[None,None,:])
        radius=np.maximum((hi-lo)*.5,.0001)
        delta=(Z if body else X)-(hi+lo)*.5
        if body:
            width=np.interp(xs,[-1.5,-1.12,-.8,-.45,.0,.33,.56,.72,1.0,1.38,1.52],
                            [.08,.31,.385,.36,.455,.47,.39,.32,.28,.245,.08])[:,None,None]
            lower_fade=np.clip(1-(Z-lo)/.28,0,1)
            upper_fade=np.clip(1-(hi-Z)/.22,0,1)
            section=Z+(bottom-lo)*lower_fade**2+(top-hi)*upper_fade**2
            radius=np.maximum((top-bottom)*.5,.0001)
            delta=section-(top+bottom)*.5
            center=0
        else:
            sign=-1 if name.startswith('Near') else 1
            # Broad thigh, narrow cannon bone, flaring hoof wall.
            width=np.interp(zs,[0,.115,.19,.30,.48,.63,.90,1.18,1.65],
                                [.09,.104,.072,.069,.082,.105,.16,.19,.15])[None,None,:]
            center=sign*np.interp(zs,[0,.63,1.02,1.32,1.70],[.272,.272,.24,.18,.13])[None,None,:]
            # Split the forward hoof wall across its width while keeping a flat sole.
            cleft=np.exp(-((Y-center)/.024)**2)*np.clip((.18-Z)/.075,0,1)
            delta=delta+.026*cleft*np.clip(delta/radius,0,1)
        axis=X if body else Z
        cap=np.clip(np.minimum(axis-along.min(),along.max()-axis)/(.19 if body else .029),0,1)
        width=np.maximum(.0001,width*np.sqrt(cap*(2-cap)))
        field=(1-np.sqrt((delta/radius)**2+((Y-center)/width)**2))*np.minimum(radius,width)
        field=np.where(hi>lo,field,-1.)
        volumes.append(field.astype(np.float32))
    field=volumes[0].copy()
    for limb in volumes[1:]:
        blend=np.maximum(.068-np.abs(field-limb),0)
        field=np.maximum(field,limb)+blend**2/(4*.068)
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
    return dict(vertices=vertices.tolist(),faces=faces,regions=regions)
