import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {crossedPatrolGate} from './patrolGate.js';
import {loadLog,saveLog,SLEIGH_LOG,SLEIGH_EQUIPMENT} from './diveProgress.js';
import {starGeometry,WORKSHOP,SLEIGH_TRACK,disposeObjects} from './winterLandscape.js';
import {PATROL_FEEL} from './patrolTuning.js';
import {createActionBuffer,createAxisTracker,createRangeGrace,pickupPullRange,shouldEmitRefusal,stepCameraLens,stepTurnLookAhead} from './patrolFeel.js';

const clamp=T.MathUtils.clamp;
const feedingRounds=4;
const mouths={reindeer:[.98,1.18,0],polarbear:[1.38,1.33,0],snowyowl:[.86,1.12,0],
 snowman:[0,1.31,.27],penguin:[0,1.25,.25],elf:[0,1.33,.23],santa:[0,1.38,.26],gingerbread:[0,1.43,.17]};

// Start with a family drawing when available. Choose the next stop across the
// village so flying between friends is part of the trip, even with the range upgrade.
function feedingRoute(residents,trips,count){
 if(!residents.length)return [];
 const family=residents.filter(a=>a.f.id&&!a.f.id.startsWith('christmas-sample-'));
 const first=family.length?residents.indexOf(family[trips%family.length]):trips%residents.length;
 const roster=[...residents.slice(first),...residents.slice(0,first)];
 const route=[roster[0]],visited=new Set(route);
 while(route.length<count){
  if(visited.size===roster.length)visited.clear();
  const previous=route.at(-1),from=previous.group.position;
  let next,best=-1;
  for(const friend of roster){
   if(visited.has(friend)||(roster.length>1&&friend===previous))continue;
   const to=friend.group.position,distance=(from.x-to.x)**2+(from.z-to.z)**2;
   if(distance>best){best=distance;next=friend;}
  }
  route.push(next);visited.add(next);
 }
 return route;
}
const trackSamples=SLEIGH_TRACK.getSpacedPoints(160);
const course=u=>SLEIGH_TRACK.getPointAt(((u%1)+1)%1);
function trackAltitude(x,z,y){
 let best=Infinity,height=2.3;
 for(let i=0;i<160;i++){
  const p=trackSamples[i],dx=p.x-x,dz=p.z-z,dy=p.y-y;
  // Bias gently by current altitude so overpass and underpass stay on their own level.
  const score=dx*dx+dz*dz+dy*dy*.65;
  if(score<best){best=score;height=p.y;}
 }
 const blend=T.MathUtils.smoothstep(Math.sqrt(best),9,1.8);
 return T.MathUtils.lerp(2.35,height,blend);
}
export function createSleighPatrol({scene,vehicle,aspect,compact=false,reducedMotion=()=>false,residents,onChange,onTrack,onReward,onRound,cue,greet}){
 const log=loadLog(SLEIGH_LOG),baseFov=PATROL_FEEL.sleighBaseFovDeg,camera=new T.PerspectiveCamera(baseFov,aspect,.08,145);
 const root=new T.Group();root.name='Starlight delivery route';scene.add(root);root.add(vehicle);
 const gold=new T.MeshStandardMaterial({color:'#ffcd5b',emissive:'#b96e12',emissiveIntensity:.42,metalness:.38,roughness:.34});
 const frost=new T.MeshBasicMaterial({color:'#b8fff4'}),star=starGeometry(.28,compact);
 const berry=new T.MeshStandardMaterial({color:'#c93c55',metalness:.36,roughness:.31});
 const bauble=new T.SphereGeometry(.24,compact?8:16,compact?6:12);
 const cap=new T.CylinderGeometry(.083,.1,.09,compact?6:12);cap.translate(0,.24,0);
 const belt=new T.TorusGeometry(.237,.018,5,compact?12:24);belt.rotateX(Math.PI/2);
 const baubleTrim=mergeGeometries([cap,belt]);cap.dispose();belt.dispose();
 const peppermint=new T.CatmullRomCurve3([[-.13,.15],[-.12,.26],[-.03,.31],[.07,.25],[.08,.13],[.08,-.26]].map(([x,y])=>new T.Vector3(x,y,0)));
 const cane=new T.TubeGeometry(peppermint,compact?14:32,.055,compact?5:8,false);
 const stripeProto=new T.CylinderGeometry(.057,.057,.065,compact?6:10),upAxis=new T.Vector3(0,1,0),bandQuat=new T.Quaternion(),bandMat=new T.Matrix4(),unitScale=new T.Vector3(1,1,1);
 const stripePieces=[.12,.36,.59,.82].map(t=>{
  const g=stripeProto.clone();
  bandQuat.setFromUnitVectors(upAxis,peppermint.getTangentAt(t));
  bandMat.compose(peppermint.getPointAt(t),bandQuat,unitScale);
  return g.applyMatrix4(bandMat);
 });
 const caneStripesGeo=mergeGeometries(stripePieces);stripeProto.dispose();stripePieces.forEach(g=>g.dispose());
 const candyCane=new T.Group();
 candyCane.add(new T.Mesh(cane,frost),new T.Mesh(caneStripesGeo,berry));
 const gates=[],pickups=[],keys=new Set(),stick=new T.Vector2();
 const destination=new T.Vector3(),ahead=new T.Vector3(),mount=new T.Vector3(),aim=new T.Vector3(),projected=new T.Vector3(),launch=new T.Vector3();
 const ringGeometry=new T.TorusGeometry(1.52,.055,compact?5:8,compact?36:64),charm=new T.Object3D(),gatePose=new T.Object3D(),pickupPose=new T.Object3D();
 const zeroMatrix=new T.Matrix4().makeScale(0,0,0);
 const ringMatrices=[],charmMatrices=[];
 const trackCount=80,pickupCounts=[0,0,0];
 for(let i=0;i<trackCount;i++){
  const u=i/trackCount,p=course(u);
  if(i%4===0){
   const trackIndex=gates.length;
   gatePose.position.copy(p);gatePose.lookAt(course(u+.006));gatePose.updateMatrix();
   ringMatrices.push(gatePose.matrix.clone());
   for(let j=0;j<8;j++){
    const angle=j*Math.PI/4;charm.scale.setScalar(j%2?.42:.69);charm.rotation.set(0,0,0);
    charm.position.set(1.52*Math.cos(angle),1.52*Math.sin(angle),0);charm.updateMatrix();
    charmMatrices.push(new T.Matrix4().multiplyMatrices(gatePose.matrix,charm.matrix));
   }
   gates.push({position:p.clone(),quaternion:gatePose.quaternion.clone(),visible:true,trackIndex});
  }else{
   const kind=i%3,slot=pickupCounts[kind]++;
   pickups.push({position:p.clone(),home:p.clone(),visible:true,kind,slot});
  }
 }
 const trackRings=new T.InstancedMesh(ringGeometry,frost,gates.length);trackRings.frustumCulled=false;
 const trackCharms=new T.InstancedMesh(star,gold,gates.length*8);trackCharms.frustumCulled=false;
 root.add(trackRings,trackCharms);
 const starPickups=new T.InstancedMesh(star,gold,pickupCounts[0]);
 const baubleBodies=new T.InstancedMesh(bauble,berry,pickupCounts[1]);
 const baubleTrims=new T.InstancedMesh(baubleTrim,gold,pickupCounts[1]);
 const caneBodies=new T.InstancedMesh(cane,frost,pickupCounts[2]);
 const caneStripes=new T.InstancedMesh(caneStripesGeo,berry,pickupCounts[2]);
 const pickupMeshes=[starPickups,baubleBodies,baubleTrims,caneBodies,caneStripes];
 for(const mesh of pickupMeshes){mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);root.add(mesh);}
 function syncTrackGate(gate){
  const idx=gate.trackIndex;
  trackRings.setMatrixAt(idx,gate.visible?ringMatrices[idx]:zeroMatrix);
  for(let j=0;j<8;j++)trackCharms.setMatrixAt(idx*8+j,gate.visible?charmMatrices[idx*8+j]:zeroMatrix);
 }
 function syncTrackGates(){
  for(const gate of gates)syncTrackGate(gate);
  trackRings.instanceMatrix.needsUpdate=true;trackCharms.instanceMatrix.needsUpdate=true;
 }
 // Delivery rings follow the active recipient; the outer loop remains open
 // for free flight. All four markers share the original ring geometry.
 const deliveryGates=Array.from({length:4},()=>{
  const gate=new T.Mesh(ringGeometry,gold);gate.name='Delivery star ring';root.add(gate);return gate;
 });
 const allGates=[...gates,...deliveryGates];
 const wake=new T.InstancedMesh(star,frost,10);wake.name='Runner starlight';vehicle.add(wake);
 wake.frustumCulled=false;
 const spark=new T.Object3D();
 function posePickups(){
  pickupPose.rotation.set(0,clock*1.8,Math.sin(clock)*.13);pickupPose.scale.setScalar(1);
  for(const token of pickups){
   let m=zeroMatrix;
   if(token.visible){pickupPose.position.copy(token.position);pickupPose.updateMatrix();m=pickupPose.matrix;}
   if(token.kind===0)starPickups.setMatrixAt(token.slot,m);
   else if(token.kind===1){baubleBodies.setMatrixAt(token.slot,m);baubleTrims.setMatrixAt(token.slot,m);}
   else{caneBodies.setMatrixAt(token.slot,m);caneStripes.setMatrixAt(token.slot,m);}
  }
  for(const mesh of pickupMeshes)mesh.instanceMatrix.needsUpdate=true;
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
 candyCane.name='Candy cane treat';candyCane.scale.setScalar(1.55);
 root.add(candyCane);candyCane.visible=false;
 const sprite=new T.Mesh(star,gold);sprite.name='Star sprite';root.add(sprite);sprite.visible=log.buddy;
 const eyePaint=new T.MeshBasicMaterial({color:'#573a40'}),eye=new T.SphereGeometry(.022,8,6);
 for(const x of [-.062,.062]){
  const dot=new T.Mesh(eye,eyePaint);dot.position.set(x,.012,.052);sprite.add(dot);
 }
 const spriteGoal=new T.Vector3(),travel=new T.Vector3();
 const berth=new T.Vector3(11.1,-.035,-3.85),porchView=new T.Vector3(8.3,2.2,1.5),porchFocus=new T.Vector3(9,1.4,-6.8);
 const vehiclePosition=vehicle.position,previous=new T.Vector3();
 const horizontalAxis=createAxisTracker(['a','ArrowLeft'],['d','ArrowRight']);
 const throttleAxis=createAxisTracker(['s','ArrowDown'],['w','ArrowUp']);
 const boostBuffer=createActionBuffer(),snackBuffer=createActionBuffer(),rangeGrace=createRangeGrace();
 let phase,quota,stopsPerRound,fed,earned,pilot,recipient,range,message,tripFriends=[],yaw,speed,held=false,helmActive=false,cooldown=0,burst=0,boostDriveUntil=0,clock=0,flight=0;
 let stopName='',lastSnapshot='',lastDelivery=-1,elapsedMessage=0,rings=0,gateStreak=0,coinStreak=0,coinStreakUntil=-1,feedStreak=0,comboUntil=-1,locked=false;
 let refuseBoost=0,refuseSnack=0,lastRefusalAt=-Infinity,cameraLead=0;
 const miss=new T.Vector3();
 function clearKeyAxes(){horizontalAxis.clear();throttleAxis.clear();}
 function recipientKey(){return recipient?recipient.f.id??recipient.f.name:'__elves__';}
 function publish(){
  const streak=Math.max(gateStreak,clock<comboUntil?feedStreak:0);
  const snapshot={...log,phase,quota,fed,round:Math.min(feedingRounds,1+Math.floor(fed/stopsPerRound)),rounds:feedingRounds,earned,rings,streak,pilot,range,name:phase==='return'?'Toy Workshop':recipient?.f.name||'Workshop elves',
   stop:phase==='feed'?stopName:null,boost:Math.ceil(cooldown),refuseBoost,refuseSnack,message};
  const serial=JSON.stringify(snapshot);if(serial!==lastSnapshot){lastSnapshot=serial;onChange(snapshot);}
 }
 function resetCoursePickups(){
  for(const g of gates)g.visible=true;
  syncTrackGates();
  for(const token of pickups){token.position.copy(token.home);token.visible=true;}
 }
 function say(text){message=text;elapsedMessage=3;}
 function selectFriend(){
  recipient=tripFriends[fed]??null;
  const position=recipient?.group.position;
  stopName=recipient?.patrolStop?.name??(!position?'Workshop Green':position.x<-2?'Candy Cane Grove':position.x>2?'Lantern Meadow':'Workshop Green');
  rangeGrace.clear();
 }
 function layDeliveryRings(){
  const end=locate(),length=Math.hypot(end.x-vehiclePosition.x,end.z-vehiclePosition.z);
  const count=Math.min(deliveryGates.length,Math.floor(length/5.5));
  deliveryGates.forEach((gate,i)=>{
   gate.visible=i<count;if(!gate.visible)return;
   const f=(i+1)/(count+1);
   gate.position.lerpVectors(vehiclePosition,end,f);
   gate.position.y=Math.max(2.3,trackAltitude(gate.position.x,gate.position.z,2.5));
   gate.lookAt(end.x,gate.position.y,end.z);
  });
  gateStreak=0;
 }
 function locate(){
  if(phase==='return')return destination.copy(WORKSHOP);
  if(recipient){
   const mouth=mouths[recipient.f.type];
   if(mouth&&recipient.model)return recipient.model.localToWorld(destination.fromArray(mouth));
   destination.copy(recipient.group.position);destination.y+=1;return destination;
  }
  return destination.set(-4.7,1.4,-2.6);
 }
 function measureTarget(){
  const point=locate(),distance=Math.hypot(point.x-vehiclePosition.x,point.z-vehiclePosition.z);
  const limit=log.feeder?9.5:5.4;
  if(phase==='feed'){
   rangeGrace.update(clock,recipientKey(),distance<limit,PATROL_FEEL.sleighRangeGraceMs);
   range=rangeGrace.canReach(clock,recipientKey(),distance,limit,PATROL_FEEL.sleighRangeGraceExtraMeters);
  }else range=false;
  return distance;
 }
 function reward(points,position,gate=false){
  log.shells+=points;earned+=points;saveLog(log,SLEIGH_LOG);
  projected.copy(position).project(camera);onReward?.(points,clamp(projected.x,-.85,.85),clamp(projected.y,-.7,.7),gate);
 }
 function begin(){
  lastSnapshot='';phase='feed';fed=0;earned=0;rings=0;stopsPerRound=Math.min(5,3+Math.floor(log.trips/2));
  quota=feedingRounds*stopsPerRound;onRound?.(0);tripFriends=feedingRoute(residents(),log.trips,quota);pilot=false;range=false;
  comboUntil=-1;lastDelivery=-1;flight=0;cooldown=0;burst=0;boostDriveUntil=clock;held=false;helmActive=false;speed=0;keys.clear();clearKeyAxes();stick.set(0,0);candyCane.visible=false;
  boostBuffer.clear();snackBuffer.clear();rangeGrace.clear();cameraLead=0;
  gateStreak=0;coinStreak=0;coinStreakUntil=-1;feedStreak=0;
  vehiclePosition.copy(course(-.011));yaw=-Math.PI/2;vehicle.rotation.set(0,yaw,0);
  resetCoursePickups();
  sprite.position.copy(vehiclePosition);sprite.position.y+=.8;
  selectFriend();layDeliveryRings();posePickups();runnerTrail();say('Follow the beacon to visit '+ (recipient?.f.name||'your first friend'));updateCamera(1,0,0);publish();
 }
 function updateCamera(blend,dt=0,steerTurn=0){
  const reduced=reducedMotion();
  const boostIntensity=Math.max(burst>0?1:0,T.MathUtils.smoothstep(Math.abs(speed),6,12)*.45);
  const nextFov=stepCameraLens({currentFov:camera.fov,baseFov,boostDelta:PATROL_FEEL.sleighBoostFovDeltaDeg,intensity:boostIntensity,dt,reducedMotion:reduced});
  if(Math.abs(nextFov-camera.fov)>PATROL_FEEL.fovEpsilonDeg||(dt===0&&camera.fov!==nextFov)){
   camera.fov=nextFov;camera.updateProjectionMatrix();
  }
  const speedFactor=T.MathUtils.smoothstep(Math.abs(speed),.35,5.5);
  cameraLead=stepTurnLookAhead({current:cameraLead,turn:steerTurn,speedFactor,dt,reducedMotion:reduced});
  ahead.set(-Math.sin(yaw),0,-Math.cos(yaw));
  const pace=reduced?0:T.MathUtils.smoothstep(Math.abs(speed),4,11);
  mount.copy(vehiclePosition).addScaledVector(ahead,-(camera.aspect<.8?6.25:4.3)-pace*.65);mount.y+=2.35+.25*pace;
  camera.position.lerp(mount,blend);aim.copy(vehiclePosition).addScaledVector(ahead,2);aim.y+=.4;
  aim.x+=cameraLead*Math.cos(yaw);aim.z-=cameraLead*Math.sin(yaw);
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
 function boost(fromBuffer=false){
  if(phase==='dock')return;
  if(cooldown>0){
   if(!fromBuffer){
    boostBuffer.queue(clock,PATROL_FEEL.boostBufferMs);
    if(cooldown>PATROL_FEEL.boostBufferMs/1000&&shouldEmitRefusal(clock,lastRefusalAt)){
     lastRefusalAt=clock;refuseBoost++;cue?.('refuse');publish();
    }
   }
   return;
  }
  boostBuffer.clear();
  burst=(log.motor?3.2:2.0)+(log.turbo?.6:0);boostDriveUntil=helmActive?clock:clock+burst;cooldown=burst+(log.turbo?1.8:2.8);cue?.('boost');say('Sleigh bells ringing!');publish();
 }
 function shoot(fromBuffer=false){
  if(phase!=='feed')return;
  if(candyCane.visible||clock-lastDelivery<.42){
   if(!fromBuffer){
    snackBuffer.queue(clock,PATROL_FEEL.snackBufferMs);
    const remainingFlight=candyCane.visible?(1-flight)/(locked?1.7:3.0):0;
    const remainingLock=Math.max(remainingFlight,.42-(clock-lastDelivery));
    if(remainingLock>PATROL_FEEL.snackBufferMs/1000&&shouldEmitRefusal(clock,lastRefusalAt)){
     lastRefusalAt=clock;refuseSnack++;cue?.('refuse');publish();
    }
   }
   return;
  }
  snackBuffer.clear();
  locked=range;cue?.('snack',locked?1:-1);
  if(!locked){miss.copy(vehiclePosition).addScaledVector(ahead,2.8);say('Glide closer to feed your friend');publish();}
  launch.copy(vehiclePosition);launch.y+=.45;candyCane.position.copy(launch);candyCane.visible=true;flight=0;lastDelivery=clock;
 }
 function finishDelivery(){
  if(recipient)greet?.(recipient);
  feedStreak=clock<comboUntil?feedStreak+1:1;
  const points=feedStreak>=2?4:3;comboUntil=clock+22;
  reward(points,destination);cue?.('feed',feedStreak-1);
  fed++;pilot=false;lastDelivery=-1;snackBuffer.clear();
  if(fed===quota){phase='return';range=false;rangeGrace.clear();say('Return to the workshop for your bonus');}
  else{
   const newRound=fed%stopsPerRound===0;
   if(newRound){onRound?.(Math.floor(fed/stopsPerRound),vehiclePosition,tripFriends[fed]);resetCoursePickups();}
   selectFriend();
   say(newRound?'New round! Friends moved around the valley':(feedStreak>=2?feedStreak+'x feeding streak · +4 stars':'Candy cane enjoyed!'));
  }
  layDeliveryRings();
 }
 function guide(){if(phase==='dock')return;pilot=!pilot;if(pilot)cue?.('beacon');keys.clear();clearKeyAxes();helmActive=false;stick.set(0,0);publish();}
 function fly(dt,throttle,turn){
  yaw-=turn*dt*1.95;
  const desired=clamp(throttle,-.65,1)*(burst?(log.turbo?15.5:14):log.motor?9.4:7.5);
  speed=T.MathUtils.damp(speed,desired,desired===0?12:3.5,dt);
  if(desired===0&&Math.abs(speed)<.035)speed=0;
  previous.copy(vehiclePosition);
  vehiclePosition.x=clamp(vehiclePosition.x-Math.sin(yaw)*speed*dt,-26,26);
  vehiclePosition.z=clamp(vehiclePosition.z-Math.cos(yaw)*speed*dt,-19,18);
  // Follow the 3D Figure-8 roller-coaster elevation while gently lifting over the workshop roof.
  const roof=Math.max(0,1-Math.hypot((vehiclePosition.x-6)/4,(vehiclePosition.z+8)/3.4));
  const targetDistance=Math.hypot(destination.x-vehiclePosition.x,destination.z-vehiclePosition.z);
  const coasterY=trackAltitude(vehiclePosition.x,vehiclePosition.z,vehiclePosition.y);
  const approach=phase==='feed'?T.MathUtils.smoothstep(targetDistance,10,4):0;
  const altitude=Math.max(T.MathUtils.lerp(coasterY,2.3,approach),2.2+roof*3.8);
  const climb=altitude-vehiclePosition.y;
  vehiclePosition.y=T.MathUtils.damp(vehiclePosition.y,altitude+(reducedMotion()?0:.085*Math.sin(clock*2)),3.4,dt);
  vehicle.rotation.set(reducedMotion()?0:clamp(climb*.14,-.24,.26)+.03*Math.sin(clock*2)-speed*.006,yaw,reducedMotion()?0:turn*Math.min(.28,Math.abs(speed)*.065),'YXZ');
  updateCamera(1-Math.exp(-5*dt),dt,turn);
 }
 // Exercise the same chase, attitude and camera interpolation that a pilot
 // will use, without advancing a mission or collecting anything.
 const parked=new T.Object3D(),parkedCamera=camera.clone();
 function previewDeparture(seconds,probe,draw){
  const savedClock=clock,savedSpeed=speed,savedBurst=burst,savedLead=cameraLead,crossed=new Set();
  parked.position.copy(vehicle.position);parked.quaternion.copy(vehicle.quaternion);
  parkedCamera.copy(camera);
  try{
   const hz=60;
   for(let i=0;i<Math.round(seconds*hz);i++){
    clock+=1/hz;burst=Math.max(0,burst-1/hz);fly(1/hz,1,0);
    // The first ring changes both the sleigh's reach and the chase-camera
    // distance. Warm that real view without awarding stars or firing a cue.
    for(const gate of allGates)if(gate.visible&&!crossed.has(gate)&&crossedPatrolGate(previous,vehiclePosition,gate,1.55)){
     crossed.add(gate);burst=Math.max(burst,1.15);
    }
   }
   posePickups();runnerTrail();probe.copy(camera);draw();
  }finally{
   clock=savedClock;speed=savedSpeed;burst=savedBurst;cameraLead=savedLead;vehicle.position.copy(parked.position);vehicle.quaternion.copy(parked.quaternion);
   camera.copy(parkedCamera);camera.updateProjectionMatrix();updateCamera(0,0,0);posePickups();runnerTrail();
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
  if(cooldown===0&&boostBuffer.consume(clock))boost(true);
  locate();
  const dx=destination.x-vehiclePosition.x,dz=destination.z-vehiclePosition.z;
  let throttle=helmActive?stick.y*(stick.y<0?.4:.58):throttleAxis.value();
  let turn=helmActive?stick.x*.75:horizontalAxis.value();
  if(pilot){
   const delta=Math.atan2(Math.sin(Math.atan2(-dx,-dz)-yaw),Math.cos(Math.atan2(-dx,-dz)-yaw));
   const stop=phase==='return'?1.2:2.6;
   turn=-clamp(delta*2.2,-1,1);throttle=clamp((Math.hypot(dx,dz)-stop)*.36,0,1)*Math.max(.12,Math.cos(delta));
  }
  if(clock<boostDriveUntil)throttle=Math.max(throttle,.8);
  fly(dt,throttle,turn);
  const pullRange=pickupPullRange({baseMeters:PATROL_FEEL.sleighBasePullMeters,magnetMeters:5.6,hasMagnet:log.magnet,speed});
  const pullRate=log.magnet?12:PATROL_FEEL.basePickupPullRate;
  for(const token of pickups){
   if(!token.visible)continue;
   if(pullRange){
    const d=token.position.distanceTo(vehiclePosition);
    if(d<pullRange&&d>.15)token.position.lerp(vehiclePosition,Math.min(1,dt*pullRate/Math.max(.5,d)));
   }
   if(Math.abs(speed)>.25&&token.position.distanceTo(vehiclePosition)<1.55){
    token.visible=false;coinStreak=clock<coinStreakUntil?coinStreak+1:1;coinStreakUntil=clock+3.2;
    reward(1,token.position);cue?.('shell',coinStreak-1);
   }
  }
  let gatesChanged=false;
  for(const gate of allGates)if(Math.abs(speed)>.25&&gate.visible&&crossedPatrolGate(previous,vehiclePosition,gate,1.55)){
   gate.visible=false;if(gate.trackIndex!==undefined){syncTrackGate(gate);gatesChanged=true;}
   rings++;const points=Math.min(log.turbo?8:6,(burst?4:2)+gateStreak++);reward(points,gate.position,true);
   burst=Math.max(burst,log.turbo?1.65:1.2);cue?.('gate',gateStreak-1);say('Star ring boost · +'+points);
  }
  if(gatesChanged){trackRings.instanceMatrix.needsUpdate=true;trackCharms.instanceMatrix.needsUpdate=true;}
  runnerTrail();moveSprite(dt,true);posePickups();
  let distance=measureTarget();
  if(pilot&&range&&distance<3.8){pilot=false;speed=0;say('Your friend is ready for a candy cane');}
  if(held||keys.has(' '))shoot(true);
  else if(phase==='feed'&&!candyCane.visible&&clock-lastDelivery>=.42&&snackBuffer.consume(clock))shoot(true);
  if(candyCane.visible){
   flight=Math.min(1,flight+dt*(locked?1.7:3.0));
   candyCane.position.lerpVectors(launch,locked?destination:miss,flight);
   candyCane.position.y+=Math.sin(flight*Math.PI)*1.15;candyCane.quaternion.copy(camera.quaternion);candyCane.rotateZ(-.35+flight*Math.PI*2);
   if(flight===1){
    candyCane.visible=false;
    if(locked){finishDelivery();distance=measureTarget();}
   }
  }
  if(phase==='return'&&locate().distanceTo(vehiclePosition)<2.5){
   for(const item of [...gates,...deliveryGates,...pickups])item.visible=false;
   syncTrackGates();posePickups();
   phase='dock';pilot=false;helmActive=false;boostBuffer.clear();snackBuffer.clear();rangeGrace.clear();clearKeyAxes();
   log.trips++;reward(3,vehiclePosition);cue?.('dock');keys.clear();stick.set(0,0);
  }
  track(distance);publish();
 }
 function track(distance=measureTarget()){
  projected.copy(locate());projected.y+=.65;projected.project(camera);
  onTrack?.(clamp(projected.x,-.78,.78),clamp(projected.y,-.32,.48),Math.round(distance),projected.z>1||Math.abs(projected.x)>.82);
 }
 begin();
 return {root,camera,vehicle,depart:begin,previewDeparture,track,update,guide,shoot,boost,activeTarget:()=>phase==='feed'?recipient:null,
  steer(x,y){if(phase==='dock')return;pilot=false;helmActive=true;boostDriveUntil=clock;stick.set(x,y);},release(){helmActive=false;stick.set(0,0);},
  key(code,down){if(!down){keys.delete(code);horizontalAxis.release(code);throttleAxis.release(code);return;}if(code==='Shift')boost();else if(code===' '){keys.add(code);shoot();}else{pilot=false;horizontalAxis.press(code);throttleAxis.press(code);keys.add(code);}},
  setSnackHeld(value){held=value;if(value)shoot();},again(){if(phase==='dock')begin();},
  buy(id){const item=SLEIGH_EQUIPMENT.find(item=>item.id===id);if(phase!=='dock'||!item||log[id]||log.shells<item.cost)return;
   log[id]=true;log.shells-=item.cost;
   if(id==='buddy'){sprite.position.copy(vehiclePosition);sprite.position.y+=.9;sprite.visible=true;}
   saveLog(log,SLEIGH_LOG);cue?.('buy');publish();},
  resize(aspect){camera.aspect=aspect;camera.updateProjectionMatrix();},
  dispose(){vehicle.remove(wake);wake.dispose();root.remove(vehicle);scene.remove(root);disposeObjects(root);}
 };
}
