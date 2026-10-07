// Arc-length integration keeps fish moving through a turn instead of stopping and flipping.
export const SWIM_SPEED={tropical:.68,angel:.57,puffer:.43,dolphin:.92,jellyfish:.14};
export function advancePhase(phase,dt,span,depth,speed){
 const rate=p=>speed/Math.max(.15,Math.hypot(span*Math.cos(p),depth*Math.sin(p)));
 return phase+dt*rate(phase+dt*rate(phase)*.5);
}
export function cruisePoint(phase,span,depth,baseY,baseZ){
 return {x:span*Math.sin(phase),y:baseY+.17*Math.sin(phase*2),z:baseZ+depth*Math.cos(phase),dx:span*Math.cos(phase),dy:.34*Math.cos(phase*2),dz:-depth*Math.sin(phase)};
}
export function turnToward(current,target,dt,maxRate=1.05){
 const difference=Math.atan2(Math.sin(target-current),Math.cos(target-current));
 return current+Math.max(-maxRate*dt,Math.min(maxRate*dt,difference*(1-Math.exp(-dt*3.2))));
}
