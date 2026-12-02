import * as T from 'three';
import {crossedPatrolGate} from './patrolGate.js';
import {loadLog,saveLog,SLEIGH_LOG,SLEIGH_EQUIPMENT} from './diveProgress.js';
import {starGeometry,WORKSHOP,disposeObjects} from './winterLandscape.js';

const clamp=T.MathUtils.clamp;
const course=t=>new T.Vector3(13*Math.sin(t),2.2+1.15*Math.sin(t)**2,8*Math.cos(t)-1);
export function createSleighPatrol({scene,vehicle,aspect,compact=false,reducedMotion=()=>false,residents,onChange,onTrack,onReward,cue,greet}){
 const log=loadLog(SLEIGH_LOG),camera=new T.PerspectiveCamera(56,aspect,.08,145);
 const root=new T.Group();root.name='Starlight delivery route';scene.add(root);root.add(vehicle);
 const gold=new T.MeshStandardMaterial({color:'#ffcd5b',emissive:'#b96e12',emissiveIntensity:.42,metalness:.38,roughness:.34});
 const frost=new T.MeshBasicMaterial({color:'#b8fff4'}),star=starGeometry(.28,compact);
 const berry=new T.MeshStandardMaterial({color:'#c93c55',metalness:.36,roughness:.31});
 const bauble=new T.SphereGeometry(.24,compact?8:16,compact?6:12),cap=new T.CylinderGeometry(.083,.1,.09,compact?6:12);
 const peppermint=new T.CatmullRomCurve3([[-.13,.15],[-.12,.26],[-.03,.31],[.07,.25],[.08,.13],[.08,-.26]].map(([x,y])=>new T.Vector3(x,y,0)));
 const cane=new T.TubeGeometry(peppermint,compact?14:32,.055,compact?5:8,false);
 function pickup(i){
  if(i%3===0)return new T.Mesh(star,gold);
  const piece=new T.Group();
  if(i%3===1){
   piece.add(new T.Mesh(bauble,berry));const top=new T.Mesh(cap,gold);top.position.y=.24;piece.add(top);
   const belt=new T.Mesh(new T.TorusGeometry(.237,.018,5,compact?12:24),gold);belt.rotation.x=Math.PI/2;piece.add(belt);
  }else{
   piece.add(new T.Mesh(cane,frost));for(const t of [.12,.36,.59,.82]){
    const band=new T.Mesh(new T.CylinderGeometry(.057,.057,.065,compact?6:10),berry);
    band.position.copy(peppermint.getPointAt(t));band.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),peppermint.getTangentAt(t));piece.add(band);
   }
   piece.rotation.z=-.25;
  }
  return piece;
 }
 const gates=[],pickups=[],keys=new Set(),stick=new T.Vector2();
 const destination=new T.Vector3(),ahead=new T.Vector3(),mount=new T.Vector3(),aim=new T.Vector3(),projected=new T.Vector3(),launch=new T.Vector3();
 const ringGeometry=new T.TorusGeometry(1.38,.052,compact?5:8,compact?36:64),charm=new T.Object3D();
 for(let i=0;i<32;i++){
  const t=i*Math.PI/16,p=course(t);
  if(i%4===0){
   const gate=new T.Group(),ring=new T.Mesh(ringGeometry,frost);
   const charms=new T.InstancedMesh(star,gold,8);gate.add(ring,charms);
   for(let j=0;j<8;j++){
    const angle=j*Math.PI/4;charm.scale.setScalar(j%2?.42:.69);
    charm.position.set(1.38*Math.cos(angle),1.38*Math.sin(angle),0);charm.updateMatrix();charms.setMatrixAt(j,charm.matrix);
   }
   gate.position.copy(p);gate.lookAt(course(t+.02));gates.push(gate);root.add(gate);
  }else{
   const token=pickup(i);token.position.copy(p);pickups.push(token);root.add(token);
  }
 }
 // Delivery rings follow the active recipient; the outer loop remains open
 // for free flight. All three markers share the original ring geometry.
 const deliveryGates=Array.from({length:3},()=>{
  const gate=new T.Mesh(ringGeometry,gold);gate.name='Delivery star ring';root.add(gate);return gate;
 });
 const allGates=[...gates,...deliveryGates];
 const wake=new T.InstancedMesh(star,frost,10);wake.name='Runner starlight';vehicle.add(wake);
 wake.frustumCulled=false;
 const spark=new T.Object3D();
 function posePickups(){
  for(const token of pickups){
   if(!token.visible)continue;
   token.rotation.y=clock*1.8;token.rotation.z=Math.sin(clock)*.13;
  }
 }
 function runnerTrail(){
  const pace=Math.min(1,Math.abs(speed)/9);
  for(let i=0;i<wake.count;i++){
   const age=(i/10+clock*(.45+.35*pace))%1;
   spark.position.set((i%2?.34:-.34)+.06*Math.sin(i+8*age),.06+.12*age,.72+age*(.4+1.9*pace));
   spark.scale.setScalar((1-age)*(.13+.24*pace));spark.rotation.z=age*3+i;
   spark.updateMatrix();wake.setMatrixAt(i,spark.matrix);
  }
  wake.instanceMatrix.needsUpdate=true;
 }
 const present=new T.Group(),parcel=new T.Mesh(new T.BoxGeometry(.34,.34,.34),new T.MeshStandardMaterial({color:'#bc344f'}));
 present.add(parcel);
 for(const scale of [[1.02,1.02,.17],[.17,1.02,1.02]]){
  const ribbon=new T.Mesh(parcel.geometry,gold);ribbon.scale.set(...scale);present.add(ribbon);
 }
 present.name='Delivery parcel';root.add(present);present.visible=false;
 const sprite=new T.Mesh(star,gold);sprite.name='Star sprite';root.add(sprite);sprite.visible=log.buddy;
 const eyePaint=new T.MeshBasicMaterial({color:'#573a40'}),eye=new T.SphereGeometry(.022,8,6);
 for(const x of [-.062,.062]){
  const dot=new T.Mesh(eye,eyePaint);dot.position.set(x,.012,.052);sprite.add(dot);
 }
 const spriteGoal=new T.Vector3(),travel=new T.Vector3();
 const berth=new T.Vector3(11.1,-.035,-3.85),porchView=new T.Vector3(8.3,2.2,1.5),porchFocus=new T.Vector3(9,1.4,-6.8);
 const vehiclePosition=vehicle.position,previous=new T.Vector3();
 let phase,quota,fed,earned,pilot,recipient,range,message,tripFriends=[],yaw,speed,held=false,cooldown=0,burst=0,clock=0,flight=0;
 let stopName='',lastSnapshot='',lastDelivery=-1,elapsedMessage=0,rings=0,gateStreak=0,comboUntil=-1,rangeUntil=-1,locked=false;
 const miss=new T.Vector3();
 function publish(){
  const snapshot={...log,phase,quota,fed,earned,rings,pilot,range,name:phase==='return'?'Toy Workshop':recipient?.f.name||'Workshop elves',
   stop:phase==='feed'?stopName:null,boost:Math.ceil(cooldown),message};
  const serial=JSON.stringify(snapshot);if(serial!==lastSnapshot){lastSnapshot=serial;onChange(snapshot);}
 }
 function say(text){message=text;elapsedMessage=3;}
 function selectFriend(){
  recipient=tripFriends[fed%tripFriends.length]??null;
  const position=recipient?.group.position;
  stopName=!position?'Workshop garden':position.x<-2?'Candy Cane Grove':position.x>2?'Lantern Meadow':'Workshop Green';
  rangeUntil=-1;
 }
 function layDeliveryRings(){
  const end=locate(),length=Math.hypot(end.x-vehiclePosition.x,end.z-vehiclePosition.z);
  const count=Math.min(deliveryGates.length,Math.floor(length/4.1));
  deliveryGates.forEach((gate,i)=>{
   gate.visible=i<count;if(!gate.visible)return;
   gate.position.lerpVectors(vehiclePosition,end,(i+1)/(count+1));
   gate.position.y=2.2+1.15*(gate.position.x/13)**2;
   gate.lookAt(end.x,gate.position.y,end.z);
  });
  gateStreak=0;
 }
 function locate(){
  if(phase==='return')return destination.copy(WORKSHOP);
  if(recipient){destination.copy(recipient.group.position);destination.y+=1;return destination;}
  return destination.set(-4.7,1.4,-2.6);
 }
 function measureTarget(){
  const point=locate(),distance=Math.hypot(point.x-vehiclePosition.x,point.z-vehiclePosition.z);
  const limit=log.feeder?6:3.1;
  if(distance<limit)rangeUntil=clock+.45;
  range=phase==='feed'&&(distance<limit||(clock<rangeUntil&&distance<limit+.55));
  return distance;
 }
 function reward(points,position,gate=false){
  log.shells+=points;earned+=points;saveLog(log,SLEIGH_LOG);
  projected.copy(position).project(camera);onReward?.(points,clamp(projected.x,-.85,.85),clamp(projected.y,-.7,.7),gate);
 }
 function begin(){
  lastSnapshot='';phase='feed';fed=0;earned=0;rings=0;tripFriends=[...residents()];quota=Math.min(5,3+Math.floor(log.trips/2));pilot=false;range=false;
  if(tripFriends.length){
   const custom=tripFriends.filter(a=>a.f.id&&!a.f.id.startsWith('christmas-sample-'));
   const first=custom.length?tripFriends.indexOf(custom[log.trips%custom.length]):log.trips%tripFriends.length;
   tripFriends=[...tripFriends.slice(first),...tripFriends.slice(0,first)];
  }
  comboUntil=-1;rangeUntil=-1;lastDelivery=-1;flight=0;cooldown=0;burst=0;held=false;speed=0;keys.clear();stick.set(0,0);present.visible=false;
  vehiclePosition.copy(course(-.16));yaw=-Math.PI/2;vehicle.rotation.set(0,yaw,0);
  for(const o of [...gates,...pickups])o.visible=true;
  sprite.position.copy(vehiclePosition);sprite.position.y+=.8;
  selectFriend();layDeliveryRings();posePickups();runnerTrail();say('Follow the stars or track your first delivery');updateCamera(1);publish();
 }
 function updateCamera(blend){
  ahead.set(-Math.sin(yaw),0,-Math.cos(yaw));
  const pace=reducedMotion()?0:T.MathUtils.smoothstep(Math.abs(speed),4,11);
  mount.copy(vehiclePosition).addScaledVector(ahead,-(camera.aspect<.8?6.25:4.3)-pace*.65);mount.y+=2.35+.25*pace;
  camera.position.lerp(mount,blend);aim.copy(vehiclePosition).addScaledVector(ahead,2);aim.y+=.4;
  camera.lookAt(aim);camera.updateMatrixWorld();
 }
 function moveSprite(dt,fetch){
  if(!sprite.visible)return;
  let nearest=null,best=3.35;
  if(fetch)for(const token of pickups){
   const distance=token.position.distanceTo(vehiclePosition);
   if(token.visible&&distance<best){nearest=token;best=distance;}
  }
  if(nearest)spriteGoal.copy(nearest.position);
  else spriteGoal.set(.86,.9+.12*Math.sin(clock*2.8),.26).applyQuaternion(vehicle.quaternion).add(vehiclePosition);
  travel.copy(spriteGoal).sub(sprite.position);
  sprite.position.addScaledVector(travel,Math.min(1,8*dt/Math.max(.35,travel.length())));
  sprite.quaternion.copy(camera.quaternion);sprite.rotateZ(.13*Math.sin(clock*2.3));
  if(nearest&&sprite.position.distanceTo(nearest.position)<.38){
   nearest.visible=false;reward(1,nearest.position);cue?.('shell');
  }
 }
 function boost(){
  if(cooldown>0||phase==='dock')return;
  burst=log.motor?3:1.8;cooldown=burst+3;cue?.('boost');say('Sleigh bells ringing!');publish();
 }
 function shoot(){
  if(phase!=='feed'||present.visible||clock-lastDelivery<.55)return;
  locked=range;cue?.('snack');
  if(!locked){miss.copy(vehiclePosition).addScaledVector(ahead,2.8);say('Glide closer to deliver your gift');publish();}
  launch.copy(vehiclePosition);launch.y+=.45;present.position.copy(launch);present.visible=true;flight=0;lastDelivery=clock;
 }
 function finishDelivery(){
  if(recipient)greet?.(recipient);
  const points=clock<comboUntil?4:3;comboUntil=clock+14;
  reward(points,destination);cue?.('feed');say(points===4?'Delivery streak · +4 stars':'Gift delivered!');
  fed++;pilot=false;
  if(fed===quota){phase='return';range=false;say('Return to the workshop for your bonus');}
  else selectFriend();
  layDeliveryRings();
 }
 function guide(){if(phase==='dock')return;pilot=!pilot;if(pilot)cue?.('beacon');keys.clear();stick.set(0,0);publish();}
 function fly(dt,throttle,turn){
  yaw-=turn*dt*1.95;
  speed=T.MathUtils.damp(speed,clamp(burst?Math.max(throttle,.8):throttle,-.65,1)*(burst?11:log.motor?6.4:5.1),3.5,dt);
  previous.copy(vehiclePosition);
  vehiclePosition.x=clamp(vehiclePosition.x-Math.sin(yaw)*speed*dt,-16,16);
  vehiclePosition.z=clamp(vehiclePosition.z-Math.cos(yaw)*speed*dt,-13,12);
  // Lift gently over the workshop roof and descend along its lantern-lit approach.
  const roof=Math.max(0,1-Math.hypot((vehiclePosition.x-6)/4,(vehiclePosition.z+8)/3.4));
  const altitude=2.2+1.15*(vehiclePosition.x/13)**2+roof*3.8;
  vehiclePosition.y=T.MathUtils.damp(vehiclePosition.y,altitude+(reducedMotion()?0:.085*Math.sin(clock*2)),3,dt);
  vehicle.rotation.set(reducedMotion()?0:.035*Math.sin(clock*2)-speed*.008,yaw,reducedMotion()?0:turn*Math.min(.23,Math.abs(speed)*.06),'YXZ');
  updateCamera(1-Math.exp(-5*dt));
 }
 // Exercise the same chase, attitude and camera interpolation that a pilot
 // will use, without advancing a mission or collecting anything.
 const parked=new T.Object3D(),parkedCamera=camera.clone();
 function previewDeparture(seconds,probe,draw){
  const savedClock=clock,savedSpeed=speed,savedBurst=burst,crossed=new Set();
  parked.position.copy(vehicle.position);parked.quaternion.copy(vehicle.quaternion);
  parkedCamera.copy(camera);
  try{
   const hz=60;
   for(let i=0;i<Math.round(seconds*hz);i++){
    clock+=1/hz;burst=Math.max(0,burst-1/hz);fly(1/hz,1,0);
    // The first ring changes both the sleigh's reach and the chase-camera
    // distance. Warm that real view without awarding stars or firing a cue.
    for(const gate of allGates)if(gate.visible&&!crossed.has(gate)&&crossedPatrolGate(previous,vehiclePosition,gate,1.24)){
     crossed.add(gate);burst=Math.max(burst,1.15);
    }
   }
   posePickups();runnerTrail();probe.copy(camera);draw();
  }finally{
   clock=savedClock;speed=savedSpeed;burst=savedBurst;vehicle.position.copy(parked.position);vehicle.quaternion.copy(parked.quaternion);
   camera.copy(parkedCamera);updateCamera(0);posePickups();runnerTrail();
  }
 }
 function update(dt){
  clock+=dt;cooldown=Math.max(0,cooldown-dt);burst=Math.max(0,burst-dt);
  if((elapsedMessage-=dt)<0)message='';
  if(phase==='dock'){
   const blend=1-Math.exp(-2.4*dt);
   vehiclePosition.lerp(berth,blend);
   vehicle.rotation.x*=1-blend;vehicle.rotation.z*=1-blend;
   vehicle.rotation.y+=Math.atan2(Math.sin(1.2-vehicle.rotation.y),Math.cos(1.2-vehicle.rotation.y))*blend;
   camera.position.lerp(porchView,blend);aim.lerp(porchFocus,blend);camera.lookAt(aim);
   moveSprite(dt,false);publish();return;
  }
  locate();
  const dx=destination.x-vehiclePosition.x,dz=destination.z-vehiclePosition.z;
  let throttle=stick.y+Number(keys.has('w')||keys.has('ArrowUp'))-Number(keys.has('s')||keys.has('ArrowDown'));
  let turn=stick.x+Number(keys.has('d')||keys.has('ArrowRight'))-Number(keys.has('a')||keys.has('ArrowLeft'));
  if(pilot){
   const delta=Math.atan2(Math.sin(Math.atan2(-dx,-dz)-yaw),Math.cos(Math.atan2(-dx,-dz)-yaw));
   turn=-clamp(delta*2,-1,1);throttle=clamp(Math.hypot(dx,dz)*.36,0,1)*Math.max(.12,Math.cos(delta));
  }
  fly(dt,throttle,turn);
  posePickups();
  for(const token of pickups){
   if(!token.visible)continue;
   if(Math.abs(speed)>.25&&token.position.distanceTo(vehiclePosition)<1.15){token.visible=false;reward(1,token.position);cue?.('shell');}
  }
  for(const gate of allGates)if(Math.abs(speed)>.25&&gate.visible&&crossedPatrolGate(previous,vehiclePosition,gate,1.24)){
   gate.visible=false;rings++;const points=Math.min(6,(burst?4:2)+gateStreak++);reward(points,gate.position,true);
   burst=Math.max(burst,1.15);cue?.('gate');say('Star ring boost · +'+points);
  }
  runnerTrail();moveSprite(dt,true);
  let distance=measureTarget();
  if(pilot&&range&&distance<2.45){pilot=false;speed=0;say('Your friend is ready for a gift');}
  if(held||keys.has(' '))shoot();
  if(present.visible){
   flight=Math.min(1,flight+dt*1.7);
   present.position.lerpVectors(launch,locked?destination:miss,flight);
   present.position.y+=Math.sin(flight*Math.PI)*1.15;present.rotation.y=flight*4;
   if(flight===1){
    present.visible=false;
    if(locked){finishDelivery();distance=measureTarget();}
   }
  }
  if(phase==='return'&&locate().distanceTo(vehiclePosition)<2.35){
   for(const item of [...gates,...deliveryGates,...pickups])item.visible=false;
   phase='dock';pilot=false;log.trips++;reward(3,vehiclePosition);cue?.('dock');keys.clear();stick.set(0,0);
  }
  track(distance);publish();
 }
 function track(distance=measureTarget()){
  projected.copy(locate());projected.y+=.65;projected.project(camera);
  onTrack?.(clamp(projected.x,-.78,.78),clamp(projected.y,-.32,.48),Math.round(distance),projected.z>1||Math.abs(projected.x)>.82);
 }
 begin();
 return {root,camera,vehicle,depart:begin,previewDeparture,track,update,guide,shoot,boost,
  steer(x,y){pilot=false;stick.set(x,y);},release(){stick.set(0,0);},
  key(code,down){if(!down){keys.delete(code);return;}if(code==='Shift')boost();else if(code===' '){keys.add(code);shoot();}else{pilot=false;keys.add(code);}},
  setSnackHeld(value){held=value;if(value)shoot();},again(){if(phase==='dock')begin();},
  buy(id){const item=SLEIGH_EQUIPMENT.find(item=>item.id===id);if(phase!=='dock'||!item||log[id]||log.shells<item.cost)return;
   log[id]=true;log.shells-=item.cost;
   if(id==='buddy'){sprite.position.copy(vehiclePosition);sprite.position.y+=.9;sprite.visible=true;}
   saveLog(log,SLEIGH_LOG);cue?.('buy');publish();},
  resize(aspect){camera.aspect=aspect;camera.updateProjectionMatrix();},
  dispose(){vehicle.remove(wake);wake.dispose();root.remove(vehicle);scene.remove(root);disposeObjects(root);}
 };
}
