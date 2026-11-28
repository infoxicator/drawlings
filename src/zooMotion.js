// World units/second; each profile describes a relaxed four-beat walk.
export const WALK = {
 // foreLag is the time from hind to fore contact on one side, in strides.
 // passBias advances (+) or delays (-) the forward reach during the swing.
 elephant:{
  wristFold:.10,hockFold:.10,
  speed:.33,stride:.51,duty:.74,foreLag:.19,turn:.43,rest:[3,7],settle:.006,
  lift:.026,hindLift:.032,passBias:0,roll:.07,shoulderTravel:.18,
  pelvisLift:.010,chestLift:.006,sway:.012,nod:.012,tailSwing:.055,
 },
 rhino:{
  wristFold:.19,hockFold:.16,
  speed:.37,stride:.44,duty:.69,foreLag:.27,turn:.50,rest:[2,6],settle:.007,
  lift:.034,hindLift:.027,passBias:.065,roll:.095,shoulderTravel:.24,
  pelvisLift:.008,chestLift:.013,sway:.005,nod:.014,tailSwing:.065,
 },
 buffalo:{
  wristFold:.25,hockFold:.20,
  speed:.40,stride:.58,duty:.71,foreLag:.22,turn:.52,rest:[2,6],settle:.010,
  lift:.039,hindLift:.033,passBias:-.04,roll:.16,shoulderTravel:.30,
  pelvisLift:.009,chestLift:.018,sway:.011,nod:.041,tailSwing:.12,
 },
 lion:{
  wristFold:.25,hockFold:.27,
  speed:.39,stride:.55,duty:.62,foreLag:.20,turn:.68,rest:[3,8],settle:.010,
  lift:.037,hindLift:.049,passBias:.11,roll:.23,shoulderTravel:.47,
  pelvisLift:.012,chestLift:.007,sway:.007,nod:.006,tailSwing:.24,
 },
 zebra:{
  wristFold:.39,hockFold:.32,
  speed:.49,stride:.54,duty:.64,foreLag:.25,turn:.67,rest:[2,5],settle:.008,
  lift:.055,hindLift:.042,passBias:-.085,roll:.24,shoulderTravel:.32,
  pelvisLift:.009,chestLift:.016,sway:.004,nod:.060,tailSwing:.13,
 },
 pangolin:{
  wristFold:.17,hockFold:.15,
  speed:.18,stride:.177,duty:.71,foreLag:.30,turn:.44,rest:[2,5],settle:.004,
  lift:.016,hindLift:.025,passBias:.035,roll:.09,shoulderTravel:.22,
  pelvisLift:.006,chestLift:.003,sway:.008,nod:.006,tailSwing:.10,
 },
 eagle:{speed:1.1,turn:.65,rest:[0,0]},butterfly:{speed:.52,turn:1.5,rest:[.3,1.2]},
};
export const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const angleDelta=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
export function groundHeight(x,z){return -.38+.42*Math.sqrt(Math.max(0,1-x*x/225-(z+1)*(z+1)/49));}
export function safePoint(x,z,bounds,fly=false,minZ=-2.6,maxZ=3.1){
 const edge=Math.max(.6,Math.min(10.5,bounds-1.6));x=clamp(x,-edge,edge);z=clamp(z,minZ,maxZ);
 // Leave room for the animal's body around the pond, including when feeding.
 if(!fly){const dx=(x-5)/3.7,dz=(z-.8)/2.6,d=Math.hypot(dx,dz);if(d<1){if(d<.001){x=1.3;z=.8;}else{x=5+dx/d*3.7;z=.8+dz/d*2.6;}x=clamp(x,-edge,edge);z=clamp(z,minZ,maxZ);
   if(Math.hypot((x-5)/3.7,(z-.8)/2.6)<1)x=5-3.7*Math.sqrt(Math.max(0,1-((z-.8)/2.6)**2));}}
 return {x,z};
}
// Visibility graph around the expanded pond. Routes are chosen once per
// destination, so steering cannot get trapped against its shoreline.
export function routeTo(start,end,bounds,fly=false,minZ=-2.6,maxZ=3.1){
 if(fly)return [end];
 const clear=(a,b)=>{const ax=(a.x-5)/3.7,az=(a.z-.8)/2.6,dx=(b.x-a.x)/3.7,dz=(b.z-a.z)/2.6,t=clamp(-(ax*dx+az*dz)/(dx*dx+dz*dz||1),0,1);return Math.hypot(ax+t*dx,az+t*dz)>=.999;};
 if(clear(start,end))return [end];
 const edge=Math.max(.6,Math.min(10.5,bounds-1.6));
 const nodes=[start,end];for(let i=0;i<24;i++){const a=i*Math.PI/12,q={x:5+Math.cos(a)*4.1,z:.8+Math.sin(a)*2.9};if(q.x>=-edge&&q.x<=edge&&q.z>=minZ&&q.z<=maxZ)nodes.push(q);}
 const distances=nodes.map(()=>Infinity),previous=[],done=new Set();distances[0]=0;
 for(let n=0;n<nodes.length;n++){
  let u=-1;for(let i=0;i<nodes.length;i++)if(!done.has(i)&&(u<0||distances[i]<distances[u]))u=i;
  if(u<0||!Number.isFinite(distances[u]))break;if(u===1)break;done.add(u);
  for(let v=0;v<nodes.length;v++)if(!done.has(v)&&clear(nodes[u],nodes[v])){const cost=distances[u]+Math.hypot(nodes[u].x-nodes[v].x,nodes[u].z-nodes[v].z);if(cost<distances[v]){distances[v]=cost;previous[v]=u;}}
 }
 if(!Number.isFinite(distances[1]))return [safePoint(start.x-1,-2.5,bounds),end];
 const path=[];for(let v=1;v!==0;v=previous[v])path.unshift(nodes[v]);return path;
}
export function makeWalker(type,index,bounds,random=Math.random){
 const fly=type==='eagle'||type==='butterfly';const p=safePoint((random()*2-1)*Math.max(1,bounds-2),(index%3-1)*2,bounds,fly);
 return {...p,type,fly,heading:random()*Math.PI*2,speed:0,cycle:random(),rest:random()*2,destination:null,feeding:false,random,distance:0};
}
function withinArea(x,z,{x:cx,z:cz,width,depth}){
 return {x:clamp(x,cx-width,cx+width),z:clamp(z,cz-depth,cz+depth)};
}

export function advanceWalker(w,dt,{bounds,scale=1,feed=null,neighbors=[],minZ=-2.6,maxZ=3.1}={}){
 if(dt<=0)return;
 const {area}=w;
 if(w.fly){advanceFlight(w,dt,bounds,scale,feed,area);return;}
 const p=WALK[w.type],r=w.random;
 const confine=area?(x,z)=>withinArea(x,z,area):(x,z)=>safePoint(x,z,bounds,false,minZ,maxZ);
 const feeding=!!feed;
 if(feeding!==w.feeding){w.destination=null;w.rest=0;w.feeding=feeding;}
 if(feed&&!w.destination)w.destination=confine(feed.x,feed.z);
 if(w.rest>0&&!feed){w.rest=Math.max(0,w.rest-dt);w.destination=null;}
 else if(!w.destination){
  for(let attempt=0;attempt<12;attempt++){
   const x=area?area.x+(r()*2-1)*area.width*.84:(r()*2-1)*Math.min(10,bounds-1.9);
   const z=area?area.z+(r()*2-1)*area.depth*.84:minZ+.3+r()*(maxZ-minZ-.6);
   if(!area&&Math.hypot((x-5)/4.1,(z-.8)/2.9)<1)continue;
   const q=confine(x,z);
   if(Math.hypot(q.x-w.x,q.z-w.z)>1.6){w.destination=q;break;}
  }
 }
 if(w.destination!==w.routeGoal){
  w.goalAge=0;w.routeGoal=w.destination;
  w.route=w.destination?(area?[w.destination]:routeTo(w,w.destination,bounds,false,minZ,maxZ)):[];
 }
 w.goalAge=(w.goalAge||0)+dt;
 if(w.goalAge>35&&!feed){w.destination=null;w.rest=1+r()*2;}
 let desired=0;
 if(w.destination){
  let goal=w.route?.[0]||w.destination;
  if(w.route?.length>1&&Math.hypot(goal.x-w.x,goal.z-w.z)<.3){w.route.shift();goal=w.route[0];}
  const dx=goal.x-w.x,dz=goal.z-w.z,d=Math.hypot(dx,dz);
  if(d<.20&&w.route.length<=1){if(!feed){w.destination=null;w.rest=p.rest[0]+r()*(p.rest[1]-p.rest[0]);}}
  else{
   let sx=dx/d,sz=dz/d;
   for(const n of neighbors){if(n===w||n.fly!==w.fly||area&&n.area!==area)continue;const nx=w.x-n.x,nz=w.z-n.z,nd=Math.hypot(nx,nz);if(nd<2.4&&nd>.001){const force=(2.4-nd)*1.3;sx+=nx/nd*force;sz+=nz/nd*force;}}
   // Predict the next step near obstacles instead of walking into the pond/boundary.
   const ahead=confine(w.x+sx*.8,w.z+sz*.8);sx=ahead.x-w.x;sz=ahead.z-w.z;
   const turn=angleDelta(Math.atan2(-sz,sx),w.heading);
   const maxTurn=Math.min(p.turn,p.speed*1.15)*dt;w.heading=angleDelta(w.heading+clamp(turn,-maxTurn,maxTurn),0);
   desired=p.speed*scale*Math.min(1,d/.9)*Math.max(0,Math.cos(turn));
  }
 }
 w.speed+=(desired-w.speed)*(1-Math.exp(-dt*2.8));if(desired===0&&w.speed<.002)w.speed=0;
 const next=confine(w.x+Math.cos(w.heading)*w.speed*dt,w.z-Math.sin(w.heading)*w.speed*dt);
 const distance=Math.hypot(next.x-w.x,next.z-w.z);w.x=next.x;w.z=next.z;w.distance+=distance;

}

// Left and right mirror one another, even when front and hind feet have
// different timing. Index order is near hind, near fore, far hind, far fore.
function contactBeat(profile,i){return (i>=2?.5:0)+(i%2)*profile.foreLag;}

// Measure displacement after steering and collision resolution. A turning animal
// steps around its planted feet even if its centre barely travels.
export function stepFeet(w,feet,dt,scale,rootY,heightAt=groundHeight){
 const p=WALK[w.type],c=Math.cos(w.heading),s=Math.sin(w.heading);
 const last=w.lastFootPose;
 const reset=!last||Math.abs(scale-last.scale)>.045||Math.hypot(w.x-last.x,w.z-last.z)>p.stride*scale*1.5;
 const dx=reset?0:w.x-last.x,dz=reset?0:w.z-last.z,turn=reset?0:angleDelta(w.heading,last.heading);
 const radius=Math.max(...feet.map(f=>Math.hypot(f.x,f.z)));
 const baseRate=p.speed/p.stride;
 // A hip can travel farther fore and aft than sideways. Use short steps
 // for yaw, especially at the outside of a tight turn.
 const turnReach=Math.min(p.stride*.57,...feet.map(f=>Math.max(.08,Math.abs(f.z)*.85)));
 const rate=dt>0?Math.hypot(dx/(scale*p.stride),dz/(scale*p.stride),turn*radius/turnReach)/dt:0;
 const moving=rate>.045;
 const targetCadence=moving?Math.min(1.65,Math.max(baseRate*.50,Math.sqrt(rate*baseRate),rate)):0;
 // A planted foot was placed for the previous cadence. Flow out of short
 // turning steps over a stance, so it still lifts before it trails too far.
 const previousCadence=reset?0:w.cadence||0;
 const cadence=targetCadence+Math.max(0,previousCadence-targetCadence)*Math.exp(-dt*baseRate*2.5);
 if(dt>0)w.cadence=moving?cadence:0;
 // Take short steps while gathering speed. At departure, pick one toe-off
 // frame; all four feet then follow the same clock through their passing poses.
 if(reset){
  w.idleTime=Infinity;
  w.firstFoot=Math.floor((w.cycle%1)*4)%4;
 }
 const starting=dt>0&&moving&&w.idleTime>.25&&!feet.some(f=>f.swing);
 if(starting){
  // Choose which planted foot leads by checking where all four shoulders
  // will be at their first toe-off. This also works when leaving a rest
  // sideways or turning back toward a new destination.
  let first=w.firstFoot,best=Infinity;
  for(let candidate=0;candidate<4;candidate++){
   let worst=0;
   feet.forEach((f,i)=>{
    const wait=(contactBeat(p,i)-contactBeat(p,candidate)+1)%1;
    const frames=wait/(cadence*dt),yaw=w.heading+turn*frames;
    const rx=(f.plant.x-w.x-dx*frames)/scale,rz=(f.plant.z-w.z-dz*frames)/scale;
    const along=Math.cos(yaw)*rx-Math.sin(yaw)*rz-f.x;
    const across=Math.sin(yaw)*rx+Math.cos(yaw)*rz-f.z;
    worst=Math.max(worst,Math.hypot(along/p.stride,across/turnReach));
   });
   if(worst<best){first=candidate;best=worst;}
  }
  const toeOff=p.duty+contactBeat(p,first);
  w.cycle=Math.ceil(w.cycle-toeOff)+toeOff;
 }
 const previous=w.cycle;
 if(dt>0)w.idleTime=moving?0:w.idleTime+dt;
 if(dt>0)w.gaitDrive=clamp(rate/baseRate,0,1);
 if(moving)w.cycle+=dt*cadence;
 w.lastFootPose={x:w.x,z:w.z,heading:w.heading,scale};
 let airborne=feet.filter(f=>f.swing).length;
 return feet.map((f,i)=>{
  const world=(heading,x,z)=>({
   x:x+scale*(Math.cos(heading)*f.x+Math.sin(heading)*f.z),
   z:z+scale*(-Math.sin(heading)*f.x+Math.cos(heading)*f.z),
  });
  const neutral=world(w.heading,w.x,w.z);
  const beat=-contactBeat(p,i)-p.duty;
  const toeOff=Math.floor(w.cycle+beat+1e-8)-beat;
  if(reset||!f.plant){
   // Park the last foot due to move slightly ahead. Four feet standing
   // square would leave it stretched behind for most of the first stride.
   const wait=(contactBeat(p,i)-contactBeat(p,w.firstFoot)+1)%1;
   const stagger=clamp(wait-p.duty*.5,-.27,.34)*p.stride*scale;
   f.plant={x:neutral.x+c*stagger,z:neutral.z-s*stagger,heading:w.heading};
   f.swing=false;f.lift=0;f.pitch=0;
  }
  const error=Math.hypot(neutral.x-f.plant.x,neutral.z-f.plant.z)/scale;
  const settling=!moving&&error>p.stride*.36&&airborne===0;
  const due=moving&&(toeOff>previous+1e-8||starting&&Math.abs(toeOff-previous)<1e-7);
  const launch=dt>0&&!f.swing&&airborne<2&&(due||settling);
  if(launch){
   f.duration=settling?.30:(1-p.duty)/cadence;
   f.from=f.plant;f.swing=true;f.progress=0;f.to=null;
   airborne++;
  }
  if(f.swing&&dt>0){
   // Complete a lifted foot gently when the body stops. While walking, its
   // touchdown stays on the shared beat, including during acceleration.
   const phaseTravel=w.cycle-(launch?Math.max(previous,toeOff):previous);
   const increment=moving?phaseTravel/(1-p.duty):dt/.30;
   f.progress=clamp(f.progress+increment,0,1);
   const t=f.progress,remaining=(1-t)*(moving?(1-p.duty)/cadence:f.duration);
   const horizon=remaining+(moving?p.duty*.5/Math.max(cadence,p.speed/p.stride*.75):0);
   const frames=horizon/dt,angle=turn*frames,half=angle*.5;
   const prediction=world(w.heading+angle,w.x+(dx*Math.cos(half)+dz*Math.sin(half))*frames,
    w.z+(dz*Math.cos(half)-dx*Math.sin(half))*frames);
   if(!f.to){
    f.to={...prediction,heading:w.heading+angle};
   }else{
    // Steer the airborne foot early. Ease out the adjustment before contact.
    const steer=(1-Math.exp(-12*dt))*smoothUnit(1-t);
    f.to.x+=(prediction.x-f.to.x)*steer;f.to.z+=(prediction.z-f.to.z)*steer;
    f.to.heading+=angleDelta(w.heading+angle,f.to.heading)*steer;
   }
   // Lift early after toe-off, pass under the body, then reach forward and
   // lower into contact. Both sides sample precisely the same authored arc.
   const front=i%2===1,passing=Math.sin(Math.PI*t);
   const u=smoothUnit(t+p.passBias*passing);
   // The hind foot folds earlier as it leaves the ground. The forefoot
   // reaches ahead; a hoof unfolds later than a soft, reaching paw.
   const liftPhase=t+((front?.045:.10)-.5*p.passBias)*passing;
   const arc=Math.sin(Math.PI*liftPhase)**2;
   f.plant={x:f.from.x+(f.to.x-f.from.x)*u,z:f.from.z+(f.to.z-f.from.z)*u,
    heading:f.from.heading+angleDelta(f.to.heading,f.from.heading)*u};
   const reach=Math.hypot(f.to.x-f.from.x,f.to.z-f.from.z)/(p.stride*scale);
   const strength=clamp(reach,.16,1);
   f.lift=(front?p.lift:p.hindLift)*scale*strength*arc;
   f.pitch=-p.roll*strength*Math.sin(2*Math.PI*liftPhase)*arc;
   if(t>=1){f.plant=f.to;f.swing=false;f.lift=0;f.pitch=0;}
  }
  const rx=f.plant.x-w.x,rz=f.plant.z-w.z;
  return {x:(c*rx-s*rz)/scale-f.x,y:(heightAt(f.plant.x,f.plant.z)+(f.lift||0)-rootY)/scale-f.y,
   z:(s*rx+c*rz)/scale-f.z,pitch:f.pitch||0,yaw:angleDelta(f.plant.heading,w.heading)};
 });
}

// Chest and pelvis each load twice per stride. Their offset gives the walk
// a passing pose at one end of the body while the other end takes weight.
export function walkBodyPose(type,cycle,weight,wheelbase){
 const p=WALK[type],angle=cycle*2*Math.PI;
 // Each end settles just after its own contact and rises in mid-stance.
 const pelvis=-weight*p.pelvisLift*Math.cos(2*(angle-.38));
 const chestPhase=angle-2*Math.PI*p.foreLag;
 const chest=-weight*p.chestLift*Math.cos(2*(chestPhase-.40));
 return {height:(pelvis+chest)*.5,pitch:Math.atan2(chest-pelvis,wheelbase),
  sway:Math.sin(angle-.70)*p.sway*weight,
  nod:-Math.cos(2*(chestPhase-.62))*weight*p.nod};
}

// Resolve body contact before planting feet, using the animal's orientation
// and long body axis rather than fish-like spherical overlap pushes.
export function resolveWalkerContacts(walkers,bounds,minZ=-2.6,maxZ=3.1){
 for(let pass=0;pass<4;pass++)for(let i=0;i<walkers.length;i++)for(let j=i+1;j<walkers.length;j++){
  const a=walkers[i],b=walkers[j];if(a.fly||b.fly||a.area!==b.area)continue;
  const dx=b.x-a.x,dz=b.z-a.z,d=Math.hypot(dx,dz),nx=d>.001?dx/d:1,nz=d>.001?dz/d:0;
  const radius=w=>{const along=nx*Math.cos(w.heading)-nz*Math.sin(w.heading),across=nx*Math.sin(w.heading)+nz*Math.cos(w.heading);return (w.scale||1)*Math.hypot(along*1.25,across*.43);};
  const gap=radius(a)+radius(b)+.12;if(d>=gap)continue;
  const push=(gap-d)*.5;
  const ax=a.x-nx*push,az=a.z-nz*push,bx=b.x+nx*push,bz=b.z+nz*push;
  Object.assign(a,a.area?withinArea(ax,az,a.area):safePoint(ax,az,bounds,false,minZ,maxZ));
  Object.assign(b,b.area?withinArea(bx,bz,b.area):safePoint(bx,bz,bounds,false,minZ,maxZ));
 }
}

// An airborne animal keeps forward speed through turns. A closed orbit leaves
// room to bank at the meadow edge and can drift towards a feeding point.
function advanceFlight(w,dt,bounds,scale,feed,area){
 const eagle=w.type==='eagle', edge=Math.max(.6,Math.min(10.5,bounds-1.6));
 const rx=area?area.width*.83:edge*(eagle?.77:.44),rz=area?area.depth*.78:eagle?2.35:1.38;
 if(!w.orbit){
  w.orbit={angle:w.heading,sign:w.random()<.5?-1:1,cx:area?.x??0,cz:area?.z??0};
 }
 const o=w.orbit;
 const targetX=area?(feed?clamp(feed.x,area.x-area.width+rx,area.x+area.width-rx):area.x)
  :feed?clamp(feed.x,-edge+rx,edge-rx):Math.sin(w.cycle*2*Math.PI)*(edge-rx)*.82;
 const targetZ=area?(feed?clamp(feed.z,area.z-area.depth+rz,area.z+area.depth-rz):area.z)
  :feed?clamp(feed.z,-2.6+rz,3.1-rz):.18;
 const speed=WALK[w.type].speed*scale;
 const oldX=o.cx+rx*Math.cos(o.angle),oldZ=o.cz+rz*Math.sin(o.angle);
 const cx=targetX-o.cx,cz=targetZ-o.cz;
 const follow=Math.min(1-Math.exp(-dt*.36),speed*.18*dt/(Math.hypot(cx,cz)||1));
 o.cx+=cx*follow;o.cz+=cz*follow;
 const arcPerRadian=Math.hypot(rx*Math.sin(o.angle),rz*Math.cos(o.angle));
 o.angle+=o.sign*speed*dt/arcPerRadian;
 w.x=o.cx+rx*Math.cos(o.angle);w.z=o.cz+rz*Math.sin(o.angle);
 const dx=w.x-oldX,dz=w.z-oldZ;
 const heading=Math.atan2(-dz,dx);
 const turnRate=w.airborne?angleDelta(heading,w.heading)/dt:0;
 const desiredBank=clamp(-turnRate*(eagle?.55:.23),-.51,.51);
 w.bank=(w.bank||0)+(desiredBank-(w.bank||0))*(1-Math.exp(-dt*3.5));
 w.heading=heading;w.speed=Math.hypot(dx,dz)/dt;w.distance+=w.speed*dt;w.feeding=!!feed;w.airborne=true;
 const ahead=o.angle+o.sign*.42;
 w.destination={x:o.cx+rx*Math.cos(ahead),z:o.cz+rz*Math.sin(ahead)};
}

export function flightPose(type,time,phase=0){
 const t=time+phase;
 if(type==='butterfly'){
  const beat=t*10+.46*Math.sin(t*2.2);
  return {shoulder:.62+.58*Math.sin(beat),wrist:0,sweep:0,
   height:.18*Math.sin(t*1.83)+.045*Math.sin(beat-.9),pitch:.13+.11*Math.cos(t*1.83),tail:0};
 }
 // A short burst of powered strokes flows into an extended, quieter glide.
 const cycle=((t%6.4)+6.4)%6.4;
 const strength=smoothUnit(cycle/.52)*smoothUnit((3.22-cycle)/.65);
 const beat=t*Math.PI*2*1.32;
 return {shoulder:.115+strength*(.08+.53*Math.sin(beat)),
  wrist:.07+strength*(.29*Math.sin(beat-.86)-.065),
  sweep:strength*(.10+.11*Math.cos(beat)),height:.12*Math.sin(t*.66)+strength*.035*Math.sin(beat-1.45),
  pitch:.028+.047*Math.cos(t*.66)-strength*.024*Math.cos(beat),tail:.04*Math.sin(t*.66-.5)};
}
function smoothUnit(t){const u=clamp(t,0,1);return u*u*(3-2*u);}
