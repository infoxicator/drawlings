import {Vector3} from 'three';

const normal=new Vector3(),offset=new Vector3(),crossing=new Vector3();

// Count a passage through the opening from either side, using the whole
// movement segment so a boosted frame cannot jump over a narrow gate.
export function crossedPatrolGate(start,end,gate,radius){
 normal.set(0,0,1).applyQuaternion(gate.quaternion);
 const before=offset.subVectors(start,gate.position).dot(normal);
 const after=offset.subVectors(end,gate.position).dot(normal);
 if(before*after>0||Math.abs(before-after)<.00001)return false;
 crossing.lerpVectors(start,end,before/(before-after));
 return crossing.distanceToSquared(gate.position)<radius*radius;
}
