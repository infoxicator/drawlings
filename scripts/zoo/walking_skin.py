"""Loft a rib cage and four limb volumes, then skin their shared outer surface.

The printable pose staggers the far feet. Each leg follows its own contour at
the sole, climbs into its anatomical socket, and fades into the rib cage.
"""
import bpy
import bmesh
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

from face_sculpt import Sections
from surface_nets import surface_nets

# Lower rib cage from rump to brisket, and half-width at haunch, flank and chest.
GIRTH={
    'elephant':([.72,.51,.445,.49,.66],[.40,.45,.48],.17),
    'rhino':([.84,.59,.49,.54,.70],[.40,.44,.49],.155),
    'zebra':([.77,.56,.47,.55,.73],[.27,.25,.31],.105),
    'lion':([.88,.73,.68,.62,.78],[.35,.28,.368],.108),
    'pangolin':([.51,.36,.27,.30,.44],[.28,.37,.36],.105),
}


def ease(low,high,value):
    t=np.clip((value-low)/(high-low),0,1)
    return t*t*(3-2*t)


def profile_distance(xs,zs,points):
    """Signed distance to a paper contour at the sagittal grid points."""
    x,z=np.ix_(xs,zs)
    inside=np.zeros((len(xs),len(zs)),dtype=bool)
    squared=np.full(inside.shape,np.inf)
    for (a,b),(c,d) in zip(points,points[1:]+points[:1]):
        b+=1;d+=1
        dx,dz=c-a,d-b
        length=dx*dx+dz*dz
        if length<1e-12:continue
        t=np.clip(((x-a)*dx+(z-b)*dz)/length,0,1)
        squared=np.minimum(squared,(x-a-t*dx)**2+(z-b-t*dz)**2)
        if dz:inside^=((z>b)!=(z>d))&(x<(z-b)*dx/dz+a)
    return np.where(inside,1,-1)*np.sqrt(squared)


def simplify(vertices,faces,regions):
    # Reduce the grid to a game mesh before creating either UV layer. Region
    # IDs survive the collapse so ink stays on the same anatomical surface.
    data=bpy.data.meshes.new('Walking surface')
    data.from_pydata(vertices,[],faces);data.update()
    names=list(dict.fromkeys(regions))
    owner=data.attributes.new('coat_region','INT','FACE')
    owner.data.foreach_set('value',[names.index(n) for n in regions])
    bm=bmesh.new();bm.from_mesh(data)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    for _ in range(3):
        bmesh.ops.smooth_vert(bm,verts=list(bm.verts),factor=.46,use_axis_x=True,use_axis_y=True,use_axis_z=True)
    bm.to_mesh(data);bm.free()
    obj=bpy.data.objects.new('Walking surface',data)
    bpy.context.scene.collection.objects.link(obj)
    decimate=obj.modifiers.new('Game resolution','DECIMATE')
    decimate.ratio=.28
    evaluated=obj.evaluated_get(bpy.context.evaluated_depsgraph_get())
    result=evaluated.to_mesh()
    vertices=[tuple(v.co) for v in result.vertices]
    faces=[list(f.vertices) for f in result.polygons]
    regions=[names[i.value] for i in result.attributes['coat_region'].data]
    evaluated.to_mesh_clear()
    bpy.data.objects.remove(obj,do_unlink=True);bpy.data.meshes.remove(data)
    return vertices,faces,regions


def walking_skin(kind,parts,limbs,stance,body_vertices,body_faces,girth=None,head_widths=None):
    step=.015
    axes=[np.arange(lo,hi,step) for lo,hi in [(-1.63,1.64),(-.74,.75),(-.035,2.075)]]
    symmetric=(kind=='lion' and 'Chin' in parts) or girth is not None
    if symmetric:axes[1]=np.arange(-50,51)*step
    xs,ys,zs=axes
    X,Y,Z=np.ix_(*axes)
    rear,front=[leg[0] for leg in limbs[:2]]
    hip=limbs[0][1]
    underside,widths,paw_width=girth or GIRTH[kind]
    section=Sections(parts['Body']['points'])
    bottom,top=section.limits(xs)
    stations=[rear-.24,rear,(front+rear)*.5,front,front+.29]
    bottom=np.maximum(bottom,np.interp(xs,stations,underside))[:,None,None]
    top=top[:,None,None]
    width=np.interp(xs,[rear-.30,rear,(rear+front)*.5,front,front+.36],
                    [.08,widths[0],widths[1],widths[2],widths[2]*.6])[:,None,None]
    radius=np.maximum((top-bottom)*.5,.001)
    vertical=(Z-(top+bottom)*.5)/radius
    trunk=(1-np.sqrt(vertical**2+(Y/width)**2))*np.minimum(radius,width)
    # Retain the exact sculpted snout, ears' support and the pangolin's tail.
    tree=BVHTree.FromPolygons(body_vertices,body_faces)
    mix=ease(front+.07,front+.38,X)
    if kind=='pangolin':mix=np.maximum(mix,1-ease(rear-.37,rear-.13,X))
    if kind=='lion':mix=np.zeros_like(X)
    lows=np.ones((len(xs),1,len(zs))); highs=-lows.copy()
    for i in np.flatnonzero(mix[:,0,0]>0):
        for j,z in enumerate(zs):
            a=tree.ray_cast(Vector((xs[i],-2,z)),Vector((0,1,0)))[0]
            b=tree.ray_cast(Vector((xs[i],2,z)),Vector((0,-1,0)))[0]
            if a and b:lows[i,0,j],highs[i,0,j]=a.y,b.y
    original=np.minimum(Y-lows,highs-Y)
    # Preserve a thin silhouette when a section converges at the tail or nose.
    trunk=trunk*(1-mix)+original*mix
    if head_widths:
        # Measured half-widths along the skull put the eyes on the sloping
        # cheeks and give the snout its own narrower, round cross section.
        stations,widths=np.asarray(head_widths).T
        width=np.interp(xs,stations,widths)[:,None,None]
        lo,hi=section.limits(xs)
        half=np.maximum(.001,(hi-lo)*.5)[:,None,None]
        mid=((hi+lo)*.5)[:,None,None]
        head=(1-np.sqrt(((Z-mid)/half)**2+(Y/width)**2))*np.minimum(width,half)
        mix=ease(stations[0],stations[1],X)*ease(.9,1.05,Z)
        trunk=trunk*(1-mix)+head*mix
    trunk=np.minimum(trunk,np.minimum(X-section.lo,section.hi-X))
    fields=[trunk.astype(np.float32)]
    names=['Body']
    profiles=[]
    for i,limb in enumerate(limbs):
        far=i>=2
        station=rear if i%2==0 else front
        name=('FarHindLeg' if i==2 else 'FarFrontLeg') if far else 'Body'
        pts=np.asarray(parts[name]['points'])
        pz=pts[:,1]+1;px=pts[:,0]
        za=np.roll(pz,-1);xa=np.roll(px,-1)
        floor=min(pz) if far else limb[3]-.075
        ankle=floor+.075
        # Above the paper's belly line its leg contour ceases to be an
        # independent outline. Continue the thigh to the shoulder blade.
        join=hip*(.70 if far else .59)
        if girth is not None:join=min(join,.47)
        apex=hip+(.32 if kind!='pangolin' else .25)
        centers=[];radii=[]
        for z in zs:
            active=(pz>z)!=(za>z)
            cuts=np.sort(px[active]+(z-pz[active])*(xa[active]-px[active])/(za[active]-pz[active]))
            spans=list(zip(cuts[::2],cuts[1::2]))
            if spans:
                lo,hi=min(spans,key=lambda span:abs(np.clip(limb[0],*span)-limb[0]))
                # Other lobes of the sheet can be present on the same row.
                lo=max(lo,limb[0]-.28);hi=min(hi,limb[0]+.32)
            else:lo=hi=limb[0]
            centers.append((hi+lo)*.5);radii.append(max(.0001,(hi-lo)*.5))
        centers=np.asarray(centers);radii=np.asarray(radii)
        blend=ease(join,hip+.10,zs)
        # Project the upper femur toward the pelvis and the scapula toward
        # the withers. This gives each socket a broad cross section.
        cx=np.interp(np.minimum(zs,join),zs,centers)*(1-blend)+(station+(.038 if i%2 else -.012))*blend
        rx=np.interp(np.minimum(zs,join),zs,radii)*(1-blend)+(paw_width*(1.30 if i%2 else 1.62))*blend
        profiles.append((floor,cx,rx))
        foot=ease(ankle+.082,ankle-.024,zs)
        upper=ease(ankle+.095,hip+.075,zs)
        ry=paw_width*(.68+.43*foot+.75*upper)
        cy=(-1 if not far else 1)*(stance*(1-.33*ease(hip-.10,apex,zs)))
        if kind=='lion':
            # Four toe lobes share one pad. Scallop the front wall of the paw.
            cross=(Y-cy[None,None,:])/ry[None,None,:]
            clefts=np.exp(-((cross+.52)/.12)**2)+np.exp(-(cross/.13)**2)+np.exp(-((cross-.52)/.12)**2)
            toe=.026*clefts*foot[None,None,:]*ease(-.01,.10,X-cx[None,None,:])
        else:toe=0
        cap=np.sqrt(np.clip(1-((np.maximum(zs-hip-.055,0)/(apex-hip-.055))**2),.00001,1))
        rx=np.maximum(.002,rx*cap)[None,None,:];ry=(ry*cap)[None,None,:]
        # Rounded-square pads and hooves meet an elliptical upper leg.
        power=(2+foot*.95)[None,None,:]
        leg=(1-(abs((X-cx[None,None,:]+toe)/rx)**power+abs((Y-cy[None,None,:])/ry)**power)**(1/power))*np.minimum(rx,ry)
        leg=np.minimum(leg,np.minimum(Z-floor,apex-Z))
        fields.append(leg.astype(np.float32));names.append(name)
    if symmetric:
        # Build the feline in its physical stance. Both femurs, hocks and
        # paws then have the same topology and cross section before posing.
        for i in (1,2):fields[i+2]=fields[i][:,::-1,:]
    field=fields[0].copy()
    for leg in fields[1:]:
        blend=np.maximum(.085-abs(field-leg),0)
        field=np.maximum(field,leg)+blend*blend/(4*.085)
    # Fit the visible silhouette after joining the anatomical volumes. The
    # maximum along each lateral ray belongs to the nearest local muscle,
    # which lets us round the contour without adding a flat central sheet.
    outlines=set(names) | ({'Face'} if kind=='pangolin' else set())
    if symmetric:outlines={'Body'}
    contour=np.maximum.reduce([profile_distance(xs,zs,parts[n]['points']) for n in outlines])
    peak=field.max(axis=1)
    target=np.minimum(.060,contour*.83)
    delta=target-peak
    delta=np.where(delta>0,delta,delta*(1-ease(0,.025,contour)))
    field+=delta[:,None,:]
    field=np.minimum(field,contour[:,None,:])
    if girth is not None:
        # Remove sub-grid ridges where a paper silhouette just grazes a joint.
        # A one-cell low pass leaves the hoof and muzzle outlines intact.
        for axis in range(3):
            field=(np.roll(field,1,axis)+2*field+np.roll(field,-1,axis))*.25
    # A contour can be inside the page but outside the sampled torso at this
    # height. Keep generous empty padding around the extracted volume.
    for axis in range(3):
        for end in (0,-1):
            edge=[slice(None)]*3;edge[axis]=end;field[tuple(edge)]=-.02
    vertices,faces,regions=simplify(*surface_nets(axes,step,field,fields,names))
    if girth is not None:
        # The winter sheet gives each far leg its own paint tile. Keep the
        # walking surface symmetric and stagger the paper pose for those UVs.
        walking=np.asarray(vertices)
        paper=walking.copy()
        x,y,z=walking.T
        for i in (2,3):
            floor,center,radius=profiles[i-2]
            far_floor,far_center,far_radius=profiles[i]
            near=np.interp(z,zs,center)
            width=np.interp(z,zs,radius)
            blend=ease(.0,stance*.66,y)*(1-ease(hip-.15,hip+.13,z))
            blend*=1-ease(.015,.18,abs(x-near)-width)
            height=z+(far_floor-floor)*(1-ease(hip-.20,hip+.08,z))
            scale=np.clip(np.interp(height,zs,far_radius)/np.maximum(width,.006),.66,1.5)
            target=np.interp(height,zs,far_center)+(x-near)*scale
            paper[:,0]+=blend*(target-x)
            paper[:,2]+=blend*(height-z)
        # The padded paw (or short hoof) extends ahead of the ankle. Narrow
        # the lower shaft and leave the drawing coordinates in the bind pose.
        for i in (0,1):
            floor,center,radius=profiles[i]
            near=np.interp(z,zs,center)
            lower=(1-ease(.20,.41,abs(x-near)))*(1-ease(.36,.49,z))
            toes=1-ease(floor+.054,floor+.15,z)
            walking[:,0]+=lower*(toes*.060+(x-near)*(.18*toes-.12))
        return paper.tolist(),faces,regions,walking
    def fit_pose(points):
        # Unfold the drawn far feet into the same anatomical stance as their
        # partners before applying the animated joints. This prevents the
        # stagger of a printed hind paw turning into a kink in the moving hock.
        result=np.array(points,dtype=float)
        x,y,z=result.T.copy()
        for i in (2,3):
            floor,center,radius=profiles[i]
            near_floor,near_center,near_radius=profiles[i-2]
            if symmetric:
                floor,near_floor=near_floor,floor
                center,near_center=near_center,center
                radius,near_radius=near_radius,radius
            far=np.interp(z,zs,center);width=np.interp(z,zs,radius)
            side=ease(.008,stance*.73,y)
            amount=side*(1-ease(hip+.02,hip+.24,z))*(1-ease(.015,.21,abs(x-far)-width))
            height=z+(near_floor-floor)*(1-ease(hip-.20,hip+.08,z))
            scale=np.clip(np.interp(height,zs,near_radius)/np.maximum(width,.006),.68,1.48)
            target=np.interp(height,zs,near_center)+(x-far)*scale
            result[:,0]+=amount*(target-x)
            result[:,2]+=amount*(height-z)
        return result
    fitted=fit_pose(vertices)
    if symmetric:
        # Round the ribs in the walking stance, keeping the ink in paper coordinates.
        walking=np.array(vertices)
        x,_,z=walking.T
        ribs=ease(rear-.04,rear+.28,x)*(1-ease(front-.18,front+.14,x))
        ribs*=ease(hip-.27,hip-.09,z)
        walking[:,2]+=.18*ribs*(z-(hip+.16))
        return fitted.tolist(),faces,regions,walking
    return vertices,faces,regions,fitted
