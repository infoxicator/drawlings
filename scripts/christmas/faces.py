"""Pose the sheet's facial features on the front and sides of the skull."""
import numpy as np
from face_sculpt import Sections


def unit(v):
    return (v-v.min())/np.ptp(v)


def ease(t):
    u=np.clip(t,0,1)
    return u*u*(3-2*u)


def owl_section(body, height):
    left,right=body.limits(height)
    radius=np.maximum(.001,(right-left)/2)
    width=np.interp(height,[.191,.36,.63,.86,1.,1.20],
                           [.04,.225,.274,.27,.261,.301])
    crown=np.maximum(0,(height-1.20)/.277)
    width*=np.sqrt(np.maximum(.0001,1-crown**2))
    return (right+left)/2,radius,np.minimum(radius*1.12,width)


def winter_face(kind, name, xyz, outline, body_outline):
    x,y,z=xyz.T
    front=np.arange(len(x))<len(x)//2
    if kind=='snowman' and name=='CarrotNose':
        section=Sections(outline)
        low,high=section.limits(x)
        t=unit(x)
        vertical=np.clip((z-(low+high)/2)/np.maximum(.0001,(high-low)/2),-1,1)
        radius=.061*(1-t)**.68*np.minimum(1,np.sqrt(t/.09))+.002
        lateral=np.where(front,-1,1)*(radius*np.sqrt(1-vertical**2)+.002)
        return np.column_stack((.026*t+lateral,-.226-.345*t,1.357-.027*t+radius*vertical))

    if kind in ('reindeer','polarbear') and name=='Nose':
        u,v=unit(x)*2-1,unit(z)*2-1
        dome=np.sqrt(np.maximum(0,1-u*u-v*v))
        if kind=='reindeer':
            return np.column_stack((1.011+.102*u,np.where(front,-1,1)*(.003+.105*dome),1.245+.098*v))
        # A bear's leathery nose has a broad top and a narrower lower lip.
        return np.column_stack((1.413+np.where(front,1,-1)*(.006+.081*dome),
                                .112*u*(1+.20*v),1.409+.065*v))

    if kind in ('reindeer','polarbear') and name in ('EarNear','EarFar'):
        side=-1 if name=='EarNear' else 1
        u,v=unit(x)*2-1,unit(z)*2-1
        depth=y-(y.min()+y.max())/2
        if kind=='polarbear':
            return np.column_stack((.716+side*.76*depth+.015*v,
                                    side*(.242-.098*u),1.794+.109*v))
        t=(u+1)/2 if side==1 else (1-u)/2
        low,high=Sections(outline).limits(x)
        leaf=z-(low+high)*.5
        return np.column_stack((.442-.107*t-depth,
                                side*(.124+.266*t),1.468+.099*t+leaf*1.24))

    if kind=='reindeer' and name.startswith('Antler'):
        side=-1 if name=='AntlerNear' else 1
        t=unit(z)
        base=np.mean(x[t<.06])
        tip=np.mean(x[t>.90])
        branch=x-base-(tip-base)*t
        depth=y-(y.min()+y.max())/2
        return np.column_stack((.432-.060*t+.70*branch+side*.49*depth,
                                side*(.139+.337*t-.71*branch)+.66*depth,1.542+.432*t))

    if kind=='snowyowl' and name in ('Body','FacialDisc','Beak','ScarfWrap','ScarfTail','ScarfKnot'):
        # Every piece uses the same horizontal sections through the breast,
        # neck and skull. The facial disc sits on the forward hemisphere.
        body=Sections(body_outline,vertical=True)
        center,radius,width=owl_section(body,z)
        side=np.where(front,-1,1)
        if name=='Body':
            along=np.clip((x-center)/radius,-1,1)
            return np.column_stack((x,side*(width*np.sqrt(1-along**2)+.002),z))
        if name=='ScarfWrap':
            along=unit(x)*2-1
            return np.column_stack((center+(radius+.022)*along,
                                    side*((width+.024)*np.sqrt(1-along**2)+.002),z))
        if name in ('ScarfTail','ScarfKnot'):
            along=np.clip((x-center)/radius,-1,1)
            hide=width*np.sqrt(1-along**2)
            relief=.039 if name=='ScarfTail' else .085
            return np.column_stack((x,-hide+np.where(front,-relief,.013),z))
        lateral=(x-.604)*1.14+.025*ease((abs(x-.604)-.125)/.11)
        height=z.copy()
        if name=='Beak':
            v=unit(z)
            lateral=(x-.620)*(.56+.28*v)
            height-=.018*(1-v)**2
        center,radius,width=owl_section(body,height)
        arc=np.sqrt(np.clip(1-(lateral/width)**2,.005,1))
        support=center+radius*arc
        if name=='FacialDisc':
            rim=np.sqrt(np.maximum(0,1-(unit(x)*2-1)**2-(unit(z)*2-1)**2))
            projection=np.where(front,.009+.014*rim,-.018)
        else:
            projection=np.where(front,.038+.051*np.sin(np.pi*v),.008)
        return np.column_stack((support+projection,lateral,height))
    return None
