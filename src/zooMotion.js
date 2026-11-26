// World units/second; each profile describes a relaxed four-beat walk.
export const WALK = {
 elephant:{speed:.22,stride:.30,lift:.025,duty:.74,turn:.48,rest:[3,7],phases:[0,.5,.25,.75]},
 rhino:{speed:.25,stride:.30,lift:.030,duty:.73,turn:.58,rest:[2,6],phases:[0,.5,.25,.75]},
 buffalo:{speed:.28,stride:.30,lift:.035,duty:.72,turn:.65,rest:[2,6],phases:[0,.5,.25,.75]},
 lion:{speed:.34,stride:.32,lift:.045,duty:.70,turn:.80,rest:[3,8],phases:[0,.5,.22,.72]},
 zebra:{speed:.38,stride:.34,lift:.055,duty:.70,turn:.90,rest:[2,5],phases:[0,.5,.25,.75]},
 pangolin:{speed:.14,stride:.16,lift:.022,duty:.73,turn:.70,rest:[2,5],phases:[0,.5,.3,.8]},
 eagle:{speed:1.1,turn:.65,rest:[0,0]},butterfly:{speed:.52,turn:1.5,rest:[.3,1.2]},
};
export const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const angleDelta=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
export function groundHeight(x,z){return -.38+.42*Math.sqrt(Math.max(0,1-x*x/225-(z+1)*(z+1)/49));}
export function safePoint(x,z,bounds,fly=false){
 const edge=Math.max(.6,Math.min(10.5,bounds-1.6));x=clamp(x,-edge,edge);z=clamp(z,-2.6,3.1);
 // Leave room for the animal's body around the pond, including when feeding.
 if(!fly){const dx=(x-5)/3.7,dz=(z-.8)/2.6,d=Math.hypot(dx,dz);if(d<1){if(d<.001){x=1.3;z=.8;}else{x=5+dx/d*3.7;z=.8+dz/d*2.6;}x=clamp(x,-edge,edge);z=clamp(z,-2.6,3.1);
   if(Math.hypot((x-5)/3.7,(z-.8)/2.6)<1)x=5-3.7*Math.sqrt(Math.max(0,1-((z-.8)/2.6)**2));}}
 return {x,z};
}
// Visibility graph around the expanded pond. Routes are chosen once per
// destination, so steering cannot get trapped against its shoreline.
export function routeTo(start,end,bounds,fly=false){
 if(fly)return [end];
 const clear=(a,b)=>{const ax=(a.x-5)/3.7,az=(a.z-.8)/2.6,dx=(b.x-a.x)/3.7,dz=(b.z-a.z)/2.6,t=clamp(-(ax*dx+az*dz)/(dx*dx+dz*dz||1),0,1);return Math.hypot(ax+t*dx,az+t*dz)>=.999;};
 if(clear(start,end))return [end];
 const edge=Math.max(.6,Math.min(10.5,bounds-1.6));
 const nodes=[start,end];for(let i=0;i<24;i++){const a=i*Math.PI/12,q={x:5+Math.cos(a)*4.1,z:.8+Math.sin(a)*2.9};if(q.x>=-edge&&q.x<=edge&&q.z>=-2.6&&q.z<=3.1)nodes.push(q);}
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
export function advanceWalker(w,dt,{bounds,scale=1,feed=null,neighbors=[]}={}){
 if(dt<=0)return;
 if(w.fly){advanceFlight(w,dt,bounds,scale,feed);return;}
 const p=WALK[w.type],r=w.random;
 const feeding=!!feed;
 if(feeding!==w.feeding){w.destination=null;w.rest=0;w.feeding=feeding;}
 if(feed&&!w.destination)w.destination=safePoint(feed.x,feed.z,bounds,w.fly);
 if(w.rest>0&&!feed){w.rest=Math.max(0,w.rest-dt);w.destination=null;}
 else if(!w.destination){
  for(let attempt=0;attempt<12;attempt++){
   const raw={x:(r()*2-1)*Math.min(10,bounds-1.9),z:-2.3+r()*5.1};
   if(!w.fly&&Math.hypot((raw.x-5)/4.1,(raw.z-.8)/2.9)<1)continue;
   const q=safePoint(raw.x,raw.z,bounds,w.fly);
   if(Math.hypot(q.x-w.x,q.z-w.z)>1.6){w.destination=q;break;}
  }
 }
 if(w.destination!==w.routeGoal){w.goalAge=0;w.routeGoal=w.destination;w.route=w.destination?routeTo(w,w.destination,bounds,w.fly):[];}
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
   for(const n of neighbors){if(n===w||n.fly!==w.fly)continue;const nx=w.x-n.x,nz=w.z-n.z,nd=Math.hypot(nx,nz);if(nd<2.4&&nd>.001){const force=(2.4-nd)*1.3;sx+=nx/nd*force;sz+=nz/nd*force;}}
   // Predict the next step near obstacles instead of walking into the pond/boundary.
   const ahead=safePoint(w.x+sx*.8,w.z+sz*.8,bounds,w.fly);sx=ahead.x-w.x;sz=ahead.z-w.z;
   const turn=angleDelta(Math.atan2(-sz,sx),w.heading);
   const maxTurn=p.turn*dt;w.heading=angleDelta(w.heading+clamp(turn,-maxTurn,maxTurn),0);
   desired=p.speed*scale*Math.min(1,d/.9)*Math.max(0,Math.cos(turn));
  }
 }
 w.speed+=(desired-w.speed)*(1-Math.exp(-dt*2.8));if(w.speed<.002)w.speed=0;
 const next=safePoint(w.x+Math.cos(w.heading)*w.speed*dt,w.z-Math.sin(w.heading)*w.speed*dt,bounds,w.fly);
 const distance=Math.hypot(next.x-w.x,next.z-w.z);w.x=next.x;w.z=next.z;w.distance+=distance;
 if(p.stride)w.cycle+=distance/(p.stride*scale);
}

// A planted foot stays at its world position throughout stance. Swing ends at a
// predicted landing point; phase advances by distance travelled, not wall time.
export function stepFeet(w,feet,dt,scale,rootY){
 const p=WALK[w.type],c=Math.cos(w.heading),s=Math.sin(w.heading);
 const world=(f,ahead=0)=>({x:w.x+c*(f.x*scale+ahead)+s*f.z*scale,z:w.z-s*(f.x*scale+ahead)+c*f.z*scale});
 return feet.map((f,i)=>{
  const phase=(w.cycle+p.phases[i])%1,neutral=world(f);
  if(!f.plant)f.plant={...neutral};
  const swinging=phase>=p.duty&&w.speed>.015;
  if(swinging&&!f.swing){f.from={...f.plant};f.to=world(f,p.stride*scale*.48);f.swing=true;}
  if(swinging){const t=(phase-p.duty)/(1-p.duty),u=t*t*t*(10-15*t+6*t*t);f.plant={x:f.from.x+(f.to.x-f.from.x)*u,z:f.from.z+(f.to.z-f.from.z)*u};f.lift=Math.sin(Math.PI*t)**2*p.lift*scale;}
  else{if(f.swing&&phase<p.duty)f.plant={...f.to};f.swing=false;f.lift=(f.lift||0)*Math.exp(-dt*16);if(f.lift<.001)f.lift=0;}
  // Prevent overextension during sharp turns or an externally resized habitat.
  const dx=f.plant.x-neutral.x,dz=f.plant.z-neutral.z,d=Math.hypot(dx,dz),reach=p.stride*scale*.50;
  if(d>reach){f.plant.x=neutral.x+dx/d*reach;f.plant.z=neutral.z+dz/d*reach;}
  const rx=f.plant.x-w.x,rz=f.plant.z-w.z;
  return {x:(c*rx-s*rz)/scale-f.x,y:(groundHeight(f.plant.x,f.plant.z)+(f.lift||0)-rootY)/scale-f.y,z:(s*rx+c*rz)/scale-f.z};
 });
}

// Resolve body contact before planting feet, using the animal's orientation
// and long body axis rather than fish-like spherical overlap pushes.
export function resolveWalkerContacts(walkers,bounds){
 for(let pass=0;pass<4;pass++)for(let i=0;i<walkers.length;i++)for(let j=i+1;j<walkers.length;j++){
  const a=walkers[i],b=walkers[j];if(a.fly||b.fly)continue;
  const dx=b.x-a.x,dz=b.z-a.z,d=Math.hypot(dx,dz),nx=d>.001?dx/d:1,nz=d>.001?dz/d:0;
  const radius=w=>{const along=nx*Math.cos(w.heading)-nz*Math.sin(w.heading),across=nx*Math.sin(w.heading)+nz*Math.cos(w.heading);return (w.scale||1)*Math.hypot(along*1.25,across*.43);};
  const gap=radius(a)+radius(b)+.12;if(d>=gap)continue;
  const push=(gap-d)*.5;
  Object.assign(a,safePoint(a.x-nx*push,a.z-nz*push,bounds));Object.assign(b,safePoint(b.x+nx*push,b.z+nz*push,bounds));
 }
}

// An airborne animal keeps forward speed through turns. A closed orbit leaves
// room to bank at the meadow edge and can drift towards a feeding point.
function advanceFlight(w,dt,bounds,scale,feed){
 const eagle=w.type==='eagle', edge=Math.max(.6,Math.min(10.5,bounds-1.6));
 const rx=edge*(eagle?.77:.44), rz=eagle?2.35:1.38;
 if(!w.orbit){
  w.orbit={angle:w.heading,sign:w.random()<.5?-1:1,cx:0,cz:0};
 }
 const o=w.orbit;
 const targetX=feed?clamp(feed.x,-edge+rx,edge-rx):Math.sin(w.cycle*2*Math.PI)*(edge-rx)*.82;
 const targetZ=feed?clamp(feed.z,-2.6+rz,3.1-rz):.18;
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

export function previewFeet(type,cycle){
 const p=WALK[type],travel=p.stride*p.duty;
 return p.phases.map(offset=>{
  const phase=(cycle+offset)%1;
  if(phase<p.duty)return {x:travel*(.5-phase/p.duty),y:0};
  const t=(phase-p.duty)/(1-p.duty);
  return {x:travel*(smoothUnit(t)-.5),y:p.lift*Math.sin(Math.PI*t)**2};
 });
}
