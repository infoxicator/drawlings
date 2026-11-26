"""Cross sections of the zoo heads in sheet coordinates, with depth in game units."""
import math
import numpy as np


# Half-width measured across the skull, cheek and muzzle at each station.
WIDTHS={
    ('elephant','Body'):[(.31,.47),(.61,.46),(.73,.341),(.87,.231),(1.00,.17),(1.14,.122),(1.28,.112),(1.41,.107),(1.53,.078)],
    ('rhino','Body'):[(.33,.49),(.63,.468),(.775,.315),(.935,.220),(1.06,.28),(1.23,.305),(1.35,.25),(1.44,.12)],
    ('zebra','Body'):[(.49,.32),(.68,.32),(.84,.231),(.96,.155),(1.02,.185),(1.13,.202),(1.24,.14)],
    ('pangolin','Body'):[(.72,.34),(.90,.274),(1.06,.237),(1.18,.197),(1.29,.132),(1.42,.085),(1.54,.046)],
    ('lion','Mane'):[(-.16,.12),(.05,.33),(.27,.447),(.42,.434),(.58,.353),(.73,.254),(.86,.151),(.99,.07)],
    ('lion','Face'):[(.22,.23),(.41,.394),(.58,.424),(.73,.411),(.87,.35),(.99,.278),(1.09,.232),(1.17,.215),(1.24,.168),(1.29,.09)],
    ('eagle','Body'):[(.16,.252),(.32,.263),(.43,.25),(.51,.213),(.60,.157),(.68,.09)],
    ('eagle','Beak'):[(.52,.073),(.61,.117),(.67,.101),(.72,.072),(.79,.022)],
}


class Sections:
    """Interpolate the upper and lower contours along a finely sampled centreline."""
    def __init__(self,points,vertical=False):
        p=np.asarray(points,float).copy()
        p[:,1]+=1
        axis,across=(p[:,1],p[:,0]) if vertical else (p[:,0],p[:,1])
        self.lo,self.hi=min(axis),max(axis)
        self.stations=np.linspace(self.lo+.00001,self.hi-.00001,384)
        ends=[]
        a,b=axis,np.roll(axis,-1)
        v,w=across,np.roll(across,-1)
        for t in self.stations:
            active=(a>t)!=(b>t)
            hits=v[active]+(w[active]-v[active])*(t-a[active])/(b[active]-a[active])
            ends.append((min(hits),max(hits)) if len(hits) else (0.,0.))
        self.bottom,self.top=np.asarray(ends).T

    def limits(self,t):
        return (np.interp(t,self.stations,self.bottom),np.interp(t,self.stations,self.top))

    def radius(self,x,z,widths):
        if not self.lo<x<self.hi:return 0.
        lo,hi=self.limits(x)
        height=hi-lo
        if height<.0001:return 0.
        v=2*(z-lo)/height-1
        width=np.interp(x,*widths)
        end=min(1.,(x-self.lo)/.105,(self.hi-x)/.09)
        return width*math.sqrt(max(0.,(1-v*v)*end*(2-end)))
