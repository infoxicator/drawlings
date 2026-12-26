import * as THREE from 'three';
import {crossedPatrolGate} from './patrolGate.js';
import {diveLighting,coinInstances,supplyBuoy,bubbleGate} from './diveScenery.js';
import {EQUIPMENT,loadLog,saveLog} from './diveProgress.js';
import {SAFARI_CRUISE_SPEED,SAFARI_UPGRADED_SPEED} from './safariCourse.js';
import {PATROL_FEEL} from './patrolTuning.js';
import {createActionBuffer,createAxisTracker,createRangeGrace,pickupPullRange,shouldEmitRefusal,stepCameraLens,stepTurnLookAhead} from './patrolFeel.js';

import {createBuddy} from './diveBuddy.js';

const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const clamp=THREE.MathUtils.clamp;
const deltaAngle=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
const ease=(dt,rate)=>1-Math.exp(-dt*rate);
const FOOD_CAPACITY=24,FOOD_REPEAT=.14;
const DEPTH_SPEED=2.3,DEPTH_TAP=.18;

export function createPatrol({scene,renderer,aspect,model,hatchling,residents,celebrate,onChange,onTrack,onReward,cue,safari,reducedMotion}){
  const root=new THREE.Group(),vehicle=new THREE.Group(),hull=safari?.car.group??model.clone(true);
  root.add(vehicle);vehicle.add(hull);scene.add(root);
  const motionQuery=typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):null;
  let prefersReduced=!!motionQuery?.matches;
  const syncMotion=()=>{prefersReduced=!!motionQuery?.matches;};
  motionQuery?.addEventListener?.('change',syncMotion);
  const isReducedMotion=()=>typeof reducedMotion==='function'?reducedMotion():prefersReduced;
  const baseFov=safari?PATROL_FEEL.safariBaseFovDeg:PATROL_FEEL.submarineBaseFovDeg;
  const lights=safari?null:diveLighting(scene,root,renderer);
  const camera=new THREE.PerspectiveCamera(baseFov,aspect,.08,safari?145:110);
  const props=['Impeller_L','Impeller_R'].map(name=>hull.getObjectByName(name));
  const dock=safari?.station??supplyBuoy();
  if(safari)root.add(safari.road,safari.birds);
  else{dock.position.set(1,-2.3,2);hull.scale.setScalar(.83);}
  root.add(dock);
  const currency=safari?'tokens':'shells',equipment=safari?.equipment??EQUIPMENT;
  const record=safari?resident=>resident.f:resident=>resident.fish;
  const log=loadLog(safari?.saveKey),visited=new Set(),keys=new Set(),stick=new THREE.Vector2(),velocity=V(),FORWARD=V(0,0,1);
  const point=V(),nose=V(),aim=V(),projected=V(),mount=V(),dummy=new THREE.Object3D();
  const food=new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(.13,1),
    new THREE.MeshStandardMaterial({color:'#ffa947',emissive:'#ff861c',emissiveIntensity:.9}),FOOD_CAPACITY
  );
  food.name='Patrol food';food.count=0;food.frustumCulled=false;
  food.instanceMatrix.setUsage(THREE.DynamicDrawUsage);root.add(food);
  const shots=Array.from({length:FOOD_CAPACITY},()=>({active:false,start:V(),end:V(),position:V(),side:V(),recipient:null}));
  const foodSide=V();
  const ring=new THREE.Mesh(new THREE.TorusGeometry(.48,.028,8,44),new THREE.MeshBasicMaterial({color:'#c9ffda',transparent:true,opacity:0,depthWrite:false}));root.add(ring);
  const wake=new THREE.InstancedMesh(new THREE.SphereGeometry(1,8,6),new THREE.MeshStandardMaterial({color:safari?'#ddc299':'#b8eff3',metalness:safari?0:.35,roughness:safari?1:.17,transparent:true,opacity:safari ? .32 : .48,depthWrite:false}),28);
  root.add(wake);wake.frustumCulled=false;const bubbles=Array.from({length:wake.count},()=>({p:V(),age:2}));
  const reefCourse=safari?null:new THREE.CatmullRomCurve3([
    [0.5,-0.6,2.0],[7.5,0.8,0.5],[14.2,2.4,-4.5],[15.5,-0.5,-13.0],[9.0,-2.3,-19.5],
    [1.0,-1.8,-14.5],[0.2,2.3,-7.2],[-6.8,3.1,-1.5],[-14.5,1.4,-3.5],[-16.0,-1.9,-11.5],
    [-11.5,-2.4,-19.5],[-3.5,-0.2,-20.5],[1.5,2.5,-14.0],[6.2,1.6,-6.8],[-0.5,-1.5,-3.2],[-7.2,-1.9,1.8]
  ].map(([x,y,z])=>V(x,y,z)),true,'centripetal');
  const coins=safari?safari.tokenInstances(48):coinInstances(48);root.add(coins);
  const pickups=Array.from({length:coins.count},(_,i)=>{
    // Eight sweeping ribbons along the Safari rally loop or 3D Figure-8 reef canyon slalom.
    const trail=Math.floor(i/6),step=i%6;
    const m=new THREE.Object3D();m.name=safari?'Trail token':'Treasure shell';
    if(safari)safari.tokenPosition(m.position,trail,step);
    else m.position.copy(reefCourse.getPointAt(((i/coins.count)+log.trips*.07)%1));
    root.add(m);return {m,y:m.position.y,home:m.position.clone()};
  });
  let buddy=null;
  function hatch(){if(!buddy)buddy=safari?safari.createBuddy():createBuddy(hatchling);root.add(buddy.group);buddy.group.visible=true;buddy.group.position.copy(vehicle.position);}
  const routeGateCount=5,trailGateCount=safari?10:8,gateCount=routeGateCount+trailGateCount;
  const archBatch=safari?.arches(gateCount),gateTemplate=safari?null:bubbleGate();
  if(archBatch)root.add(archBatch.mesh);
  const gates=Array.from({length:gateCount},(_,i)=>{
    const gate=safari?new THREE.Object3D():i?gateTemplate.clone(true):gateTemplate;gate.name=safari?(i<routeGateCount?'Delivery arch':'Trail arch'):(i<routeGateCount?'Delivery bubble gate':'Reef bubble gate');root.add(gate);return gate;
  });
  const previous=V();
  const distanceBetween=safari?(a,b)=>Math.hypot(a.x-b.x,a.z-b.z):(a,b)=>a.distanceTo(b);
  let route=[],routeIndex=0;const routeTarget=V();
  let gateStreak=0,coinStreak=0,coinStreakUntil=0,feedStreak=0;
  let phase='feed',fed=0,quota=safari?6:5,target=null,t=0,yaw=0,pitch=0,speed=0,helm=false,pilot=false,range=false;
  let verticalSpeed=0,depthStick=0,riseUntil=0,diveUntil=0;
  let burstUntil=0,boostDriveUntil=0,boostReady=0,ringAge=2,wakeIndex=0,wakeClock=0,earned=0;
  let message='',until=0,lastUI=null,comboUntil=0;
  let snackHeld=false,nextBurst=0,carSteering=0,offTrail=false;
  let lastStop=null;
  const horizontalAxis=createAxisTracker(['a','ArrowLeft'],['d','ArrowRight']);
  const throttleAxis=createAxisTracker(['s','ArrowDown'],['w','ArrowUp']);
  const depthAxis=createAxisTracker(['q'],['e']);
  const boostBuffer=createActionBuffer(),snackBuffer=createActionBuffer(),rangeGrace=createRangeGrace();
  let refuseBoost=0,lastRefusalAt=-Infinity,cameraLead=0,cameraBoost=0;
  function clearKeyAxes(){horizontalAxis.clear();throttleAxis.clear();depthAxis.clear();}
  function foodRange(){return safari?(log.feeder?12:8.5):(log.feeder?8.4:4.6);}
  function residentId(resident){return resident?record(resident).id:null;}
  function targetKey(){return target?residentId(target):'__school__';}
  function say(line){message=line;until=t+2.6;}
  function friends(){return residents().filter(f=>f.group.visible);}
  function selectFriend(){
    const all=friends(),pool=all.filter(f=>!visited.has(residentId(f)));
    if(!pool.length)visited.clear();
    const candidates=pool.length?pool:all;
    // Start with a child's own drawing. Later deliveries visit different residents.
    const custom=candidates.filter(f=>!record(f).id.startsWith(safari?'zoo-sample-':'sample-'));
    const choices=fed===0&&custom.length?custom:candidates;
    if(safari){target=safari.nextTarget(choices,vehicle.position,lastStop);return;}
    const offshore=choices.filter(f=>distanceBetween(f.group.position,vehicle.position)>5&&f.group.position.z<vehicle.position.z-2);
    const ordered=(offshore.length?offshore:choices).slice().sort((a,b)=>a.group.position.distanceToSquared(vehicle.position)-b.group.position.distanceToSquared(vehicle.position));
    target=ordered.length?ordered[(log.trips+fed)%Math.min(3,ordered.length)]:null;
  }
  function destination(){
    if(phase==='return'||phase==='dock')return point.copy(dock.position).addScaledVector(UP,.7);
    return feedingPoint(point,target);
  }
  function feedingPoint(out,recipient){
    if(safari)return safari.destination(out,recipient);
    if(recipient)return out.copy(recipient.group.position);
    // With the aquarium empty, feed the silversides on their schooling route.
    const a=(scene.userData.oceanTime??0)*.13;
    return out.set(Math.min(10,scene.userData.patrolBounds*.8)*Math.sin(a),1.5+.48*Math.sin(2*a),-7+2.4*Math.cos(a));
  }
  function canReachSnack(distance){
    const extra=safari?PATROL_FEEL.safariRangeGraceExtraMeters:PATROL_FEEL.submarineRangeGraceExtraMeters;
    // Keep a short coyote window when crossing the snack range boundary in both Submarine and Safari.
    return rangeGrace.canReach(t,targetKey(),distance,foodRange(),extra);
  }
  function publish(){
    const streak=Math.max(gateStreak,t<comboUntil?feedStreak:0);
    const view={phase,fed,quota,shells:log.shells,trips:log.trips,motor:log.motor,feeder:log.feeder,buddy:log.buddy,magnet:log.magnet,turbo:log.turbo,earned,streak,
      name:phase==='return'?(safari?'Ranger station':'Supply buoy'):(target?record(target).name:null)??(safari?'Meadow birds':'Silverside school'),range,pilot,offTrail,
      stop:phase==='feed'?safari?.stopName(target):null,
      boost:Math.max(0,Math.ceil(boostReady-t)),refuseBoost,message:t<until?message:''};
    for(const key in view){
      if(view[key]===lastUI?.[key])continue;
      lastUI=view;onChange(view);break;
    }
  }
  function award(n){earned+=n;log.shells+=n;saveLog(log,safari?.saveKey);}
  function awardPickup(n,position,gate){
    award(n);const p=projected.copy(position).project(camera);
    onReward(n,clamp(p.x,-.80,.80),clamp(p.y,-.52,.55),gate);
  }
  function resetTrailCourse(){
    for(const s of pickups){s.m.position.copy(s.home);s.y=s.home.y;s.m.visible=true;}
    gates.slice(routeGateCount).forEach((g,i)=>{
      if(safari){
        safari.archPosition(g.position,aim,i,trailGateCount);
        g.quaternion.setFromUnitVectors(FORWARD,aim);g.visible=true;return;
      }
      const trail=pickups.slice(i*6,i*6+6);g.position.lerpVectors(trail[2].home,trail[3].home,.5);
      aim.copy(trail[4].home).sub(trail[1].home);
      g.quaternion.setFromUnitVectors(FORWARD,aim.normalize());g.visible=true;
    });
  }
  function setOrientation(dir){yaw=Math.atan2(-dir.x,-dir.z);pitch=Math.asin(clamp(dir.y,-.76,.76));}
  function begin(){
    phase='feed';fed=0;earned=0;visited.clear();quota=safari?Math.min(9,6+Math.floor(log.trips/2)):Math.min(8,5+Math.floor(log.trips/2));pilot=false;
    lastStop=null;safari?.setBirdStop(0);
    if(safari)safari.start(vehicle.position);else vehicle.position.set(.25,-.7,4.5);
    route=[];routeIndex=0;carSteering=0;offTrail=false;
    selectFriend();
    if(safari)safari.startHeading(aim);else aim.copy(destination());
    setOrientation(aim.sub(vehicle.position).normalize());if(safari)pitch=0;
    if(log.buddy)hatch();
    speed=0;verticalSpeed=0;depthStick=0;riseUntil=diveUntil=t;
    velocity.set(0,0,0);keys.clear();clearKeyAxes();helm=false;stick.set(0,0);comboUntil=0;feedStreak=0;coinStreak=0;coinStreakUntil=0;message='';
    boostBuffer.clear();snackBuffer.clear();rangeGrace.clear();cameraLead=0;cameraBoost=0;
    resetTrailCourse();
    for(const b of bubbles)b.age=2;
    for(const shot of shots){shot.active=false;shot.recipient=null;}
    food.count=0;snackHeld=false;nextBurst=t;
    ringAge=2;boostReady=t;burstUntil=t;boostDriveUntil=t;frameCamera(1,0,0,0);layGates();archBatch?.sync(gates,frustum);publish();
  }
  const frustum=new THREE.Frustum(),projection=new THREE.Matrix4(),coinBounds=new THREE.Sphere(V(),.38);
  function frameCamera(blend,dt=0,steerTurn=0,boostIntensity=0){
    // Over the starboard shoulder. Keep the horizon level as the vehicle banks.
    const reduced=isReducedMotion();
    const boostDelta=safari?PATROL_FEEL.safariBoostFovDeltaDeg:PATROL_FEEL.submarineBoostFovDeltaDeg;
    const nextFov=stepCameraLens({currentFov:camera.fov,baseFov,boostDelta,intensity:boostIntensity,dt,reducedMotion:reduced});
    if(Math.abs(nextFov-camera.fov)>PATROL_FEEL.fovEpsilonDeg||(dt===0&&camera.fov!==nextFov)){
      camera.fov=nextFov;camera.updateProjectionMatrix();
    }
    cameraBoost=dt>0?cameraBoost+((reduced?0:boostIntensity)-cameraBoost)*ease(dt,PATROL_FEEL.fovBlendRate):(reduced?0:boostIntensity);
    const speedFactor=THREE.MathUtils.smoothstep(Math.abs(speed),.3,safari?6:2.5);
    cameraLead=stepTurnLookAhead({current:cameraLead,turn:steerTurn,speedFactor,dt,reducedMotion:reduced});
    nose.set(-Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch));
    const pace=safari&&!reduced?THREE.MathUtils.smoothstep(Math.abs(speed),4,15):0;
    const backing=safari?THREE.MathUtils.smoothstep(-speed,.15,2.75):0;
    const subBackoff=!safari&&!reduced?PATROL_FEEL.submarineBoostBackoffMeters*cameraBoost:0;
    const distance=safari?(camera.aspect<1?5.6:4.95)+1.42*pace+1.8*backing:(camera.aspect<1?5.6:4.8)+subBackoff;
    mount.copy(vehicle.position).addScaledVector(nose,-distance);
    mount.y=safari?vehicle.position.y+2.9+.65*pace+.7*backing:Math.max(-3.55,mount.y+1.30);
    const shoulder=safari ? .40 : 1.18;
    mount.x+=shoulder*Math.cos(yaw);mount.z-=shoulder*Math.sin(yaw);
    camera.position.lerp(mount,blend);
    aim.copy(vehicle.position).addScaledVector(nose,3.8-4.3*backing);aim.y+=safari?1.10:.80;
    aim.x+=cameraLead*Math.cos(yaw);aim.z-=cameraLead*Math.sin(yaw);
    camera.lookAt(aim);camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  }
  function layGates(){
    if(safari){laySafariArches();return;}
    const end=destination().clone(),start=vehicle.position;
    const direction=end.clone().sub(start),length=direction.length();direction.normalize();
    const side=V(direction.z,0,-direction.x).normalize();gateStreak=0;
    const count=length<3.6?0:Math.min(routeGateCount,Math.max(1,Math.floor(length/2.7)));
    gates.slice(0,routeGateCount).forEach((gate,i)=>{
      const f=(i+1)/(count+1);
      gate.visible=phase!=='dock'&&i<count;
      gate.position.lerpVectors(start,end,f).addScaledVector(side,.70*Math.sin(f*Math.PI*2));
      gate.quaternion.setFromUnitVectors(FORWARD,direction);gate.userData.index=i;
    });
  }
  function laySafariArches(){
    gateStreak=0;
    const end=destination();
    if(phase==='feed'&&distanceBetween(vehicle.position,end)<foodRange()){
      for(let i=0;i<routeGateCount;i++)gates[i].visible=false;
      return;
    }
    const path=[vehicle.position,...safari.route(vehicle.position,end,phase==='return')];
    const lengths=path.slice(1).map((point,i)=>distanceBetween(path[i],point));
    const distance=lengths.reduce((sum,length)=>sum+length,0);
    const count=Math.min(routeGateCount,Math.floor(distance/16));
    const direction=V();
    let segment=0,passed=0;
    for(let i=0;i<count;i++){
      const at=distance*(i+1)/(count+1);
      while(at>passed+lengths[segment])passed+=lengths[segment++];
      const start=path[segment],end=path[segment+1],gate=gates[i];
      const fraction=(at-passed)/lengths[segment];
      gate.position.set(start.x+(end.x-start.x)*fraction,0,start.z+(end.z-start.z)*fraction);
      safari.place(gate.position);
      direction.set(end.x-start.x,0,end.z-start.z).normalize();
      gate.quaternion.setFromUnitVectors(FORWARD,direction);gate.visible=true;
    }
    for(let i=count;i<routeGateCount;i++)gates[i].visible=false;
  }
  function driveWaypoint(destination){
    if(!route.length||distanceBetween(destination,routeTarget)>3.2){
      routeTarget.copy(destination);route=safari.route(vehicle.position,destination,phase==='return');routeIndex=0;
    }
    const lookAhead=1.30+Math.abs(speed)*.23;
    while(routeIndex<route.length-1&&distanceBetween(vehicle.position,route[routeIndex])<lookAhead)routeIndex++;
    return route[routeIndex];
  }
  function feedback(pos){ringAge=0;ring.position.copy(pos);}
  function shoot(fromBuffer=false){
    if(phase!=='feed')return;
    const dest=destination();
    const locked=canReachSnack(distanceBetween(vehicle.position,dest));
    if(locked)snackBuffer.clear();
    else if(!fromBuffer)snackBuffer.queue(t,PATROL_FEEL.snackBufferMs);
    foodSide.set(Math.cos(yaw),0,-Math.sin(yaw));
    let spread=-1;
    for(const shot of shots){
      if(shot.active)continue;
      shot.active=true;shot.age=0;shot.duration=.68+spread*.06;
      shot.locked=locked;shot.recipient=locked?target:null;shot.delivery=fed;
      shot.side.copy(foodSide).multiplyScalar(spread*.42);
      shot.start.copy(vehicle.position).addScaledVector(nose,safari?1.35:1.05).addScaledVector(shot.side,.5);
      if(safari)shot.start.y+=1.04;
      shot.position.copy(shot.start);
      shot.end.copy(shot.start).addScaledVector(nose,log.feeder?7:4).add(shot.side);
      if(++spread>1)break;
    }
    if(spread===-1)return;
    cue('snack',locked?1:-1);
    if(!locked&&t>=until)say('Move closer to send snacks');
  }
  function setSnackHeld(held){
    if(held&&!snackHeld&&phase==='feed'){shoot();nextBurst=t+FOOD_REPEAT;}
    snackHeld=held&&phase==='feed';
  }
  function updateFood(dt){
    if((snackHeld||keys.has(' '))&&t>=nextBurst&&phase==='feed'){
      shoot(true);nextBurst=t+FOOD_REPEAT;
    }
    let count=0;
    for(const shot of shots){
      if(!shot.active)continue;
      const recipientId=residentId(shot.recipient);
      // Pellets from an earlier volley can still land after its delivery scores.
      const currentDelivery=shot.delivery===fed&&recipientId===residentId(target);
      if(shot.locked&&(currentDelivery||shot.recipient))feedingPoint(shot.end,currentDelivery?target:shot.recipient);
      shot.age+=dt;
      const progress=Math.min(1,shot.age/shot.duration);
      if(progress===1){
        shot.active=false;shot.recipient=null;
        if(shot.locked&&currentDelivery&&phase==='feed')feedFriend();
        continue;
      }
      const arc=Math.sin(progress*Math.PI);
      shot.position.lerpVectors(shot.start,shot.end,progress).addScaledVector(shot.side,arc);
      shot.position.y+=arc*.38;
      dummy.position.copy(shot.position);dummy.rotation.set(shot.age*8,shot.age*5,0);
      dummy.scale.setScalar(1);dummy.updateMatrix();food.setMatrixAt(count++,dummy.matrix);
    }
    food.count=count;
    if(count)food.instanceMatrix.needsUpdate=true;
  }
  function boost(fromBuffer=false){
    if(phase==='dock')return;
    if(t<boostReady){
      if(!fromBuffer){
        boostBuffer.queue(t,PATROL_FEEL.boostBufferMs);
        if(boostReady-t>PATROL_FEEL.boostBufferMs/1000&&shouldEmitRefusal(t,lastRefusalAt)){
          lastRefusalAt=t;refuseBoost++;cue('refuse');publish();
        }
      }
      return;
    }
    boostBuffer.clear();
    burstUntil=t+(log.motor?3.0:1.8)+(log.turbo?.6:0);boostDriveUntil=helm?t:burstUntil;boostReady=burstUntil+(log.turbo?1.8:3.2);
    say('Turbo boost!');cue('boost');publish();
  }
  function guide(){if(phase==='dock')return;pilot=!pilot;if(pilot){route=[];cue('beacon');}keys.clear();clearKeyAxes();helm=false;publish();}
  function steer(x,y){if(phase==='dock')return;pilot=false;helm=true;boostDriveUntil=t;stick.set(clamp(x,-1,1),clamp(y,-1,1));}
  function release(){helm=false;stick.set(0,0);}
  function setDepth(value){
    if(safari||phase==='dock')return;
    depthStick=clamp(value,-1,1);
    if(depthStick)pilot=false;
  }
  function key(code,down){
    if(!down){keys.delete(code);horizontalAxis.release(code);throttleAxis.release(code);depthAxis.release(code);return;}
    if(code===' '){keys.add(code);shoot();nextBurst=t+FOOD_REPEAT;return;}
    if(code==='Shift'){boost();return;}
    horizontalAxis.press(code);throttleAxis.press(code);depthAxis.press(code);
    if(!safari){
      if(code==='e')riseUntil=t+DEPTH_TAP;
      if(code==='q')diveUntil=t+DEPTH_TAP;
    }
    pilot=false;keys.add(code);
  }
  function buy(id){
    const item=equipment.find(e=>e.id===id);
    if(phase!=='dock'||!item||log[id]||log.shells<item.cost)return;
    log.shells-=item.cost;log[id]=true;if(id==='buddy')hatch();saveLog(log,safari?.saveKey);cue('buy');publish();
  }
  function finishTrip(){phase='dock';pilot=false;release();keys.clear();clearKeyAxes();boostBuffer.clear();snackBuffer.clear();rangeGrace.clear();log.trips++;award(3);cue('dock');gates.forEach(g=>g.visible=false);publish();}
  function feedFriend(){
    const name=(target?record(target).name:null)??(safari?'Meadow birds':'Silversides');if(target){visited.add(record(target).id);celebrate(target);}
    lastStop=safari?.stopName(target);
    feedStreak=t<comboUntil?feedStreak+1:1;
    cue('feed',feedStreak-1);const reward=feedStreak>=2?3:2;comboUntil=t+18;award(reward);fed++;
    feedback(destination());
    const halfway=fed===Math.ceil(quota/2)&&fed<quota;
    if(halfway)resetTrailCourse();
    say(halfway?(name+' fed! Fresh '+currency+' ahead!'):(feedStreak>=2?name+' fed! '+feedStreak+'x streak · +'+reward+' '+currency:name+' fed! +'+reward+' '+currency));
    pilot=false;
    snackBuffer.clear();rangeGrace.clear();
    if(fed===quota){phase='return';target=null;snackHeld=false;keys.delete(' ');}
    else{safari?.setBirdStop(fed);selectFriend();}
    layGates();
  }
  function update(dt){
    t+=dt;lights?.update(t);
    if(target&&!residents().includes(target))target=residents().find(f=>record(f).id===record(target).id)??null;
    if(!target&&phase==='feed'&&!shots.some(s=>s.active&&s.locked&&s.delivery===fed&&!s.recipient))selectFriend();
    safari?.update(t,!target&&phase==='feed');
    if(phase!=='dock'&&t>=boostReady&&boostBuffer.consume(t))boost(true);
    const dest=destination(),distance=distanceBetween(vehicle.position,dest);
    const graceMs=safari?PATROL_FEEL.safariRangeGraceMs:PATROL_FEEL.submarineRangeGraceMs;
    if(phase==='feed'){
      rangeGrace.update(t,targetKey(),distance<foodRange(),graceMs);
      if(canReachSnack(distance)&&!shots.some(s=>s.active&&s.locked&&s.delivery===fed)&&snackBuffer.consume(t)){
        shoot(true);nextBurst=t+FOOD_REPEAT;
      }
    }
    const road=safari?.roadFrame(vehicle.position),roadSpeed=road?.speedFactor??1;
    offTrail=roadSpeed<.92;
    let throttle=0,turn=0,depthInput=0,depthAssist=false;
    if(phase!=='dock'){
      if(pilot){
        const waypoint=safari?driveWaypoint(dest):dest;
        if(safari)safari.guideDirection(aim,vehicle.position,waypoint,residents());
        else aim.subVectors(waypoint,vehicle.position).normalize();
        const angle=deltaAngle(yaw,Math.atan2(-aim.x,-aim.z));
        yaw+=angle*ease(dt,3.3);turn=clamp(-angle,-1,1);
        if(!safari){
          depthAssist=true;
          pitch+=(Math.asin(clamp(aim.y,-.88,.88))-pitch)*ease(dt,3);
        }
        if(safari){
          const stop=phase==='return'?1.25:5.8;
          throttle=clamp((distance-stop)/7,0,1)*Math.max(.06,Math.cos(angle))**2;
        }else throttle=clamp((distance-(phase==='return'?1:2.7))*.7,0,1);
        if(phase==='feed'&&distance<(safari?6.55:3.1)){pilot=false;say('In range! Send snacks');}
      }else{
        const horizontal=helm?stick.x:horizontalAxis.value();
        turn=horizontal;
        if(safari){
          const rawThrottle=throttleAxis.value();
          if(helm)throttle=stick.y<0?-.5*Math.sqrt(-stick.y):stick.y*.55;
          else throttle=rawThrottle>0?1:rawThrottle<0?-.5:0;
          carSteering=THREE.MathUtils.damp(carSteering,horizontal,13,dt);
          const turnRate=THREE.MathUtils.lerp(2.22,1.18,THREE.MathUtils.smoothstep(Math.abs(speed),1.4,11));
          const reversing=Math.abs(speed)>.2?speed<0:throttle<0;
          if(horizontal)yaw-=carSteering*dt*turnRate*(helm?.8:1)*(reversing?-1:1);
          if(throttle>0&&Math.abs(horizontal)<.38&&safari.followLane(aim,vehicle.position,road,yaw,Math.abs(speed))){
            const angle=deltaAngle(yaw,Math.atan2(-aim.x,-aim.z));
            if(Math.abs(angle)<1.05)yaw+=clamp(angle,-.56,.56)*ease(dt,3.1)*(1-Math.abs(horizontal)/.38);
          }
          throttle*=1-(throttle<0?.18:.44)*Math.abs(carSteering);
          turn=carSteering;
        }else{
          yaw-=horizontal*dt*(helm?1.45:1.9);
          const rawDepth=depthAxis.value();
          const rising=rawDepth>0||(rawDepth===0&&t<riseUntil),diving=rawDepth<0||(rawDepth===0&&t<diveUntil);
          depthInput=depthStick||Number(rising)-Number(diving);
          const rawThrottle=throttleAxis.value();
          throttle=helm?stick.y*(stick.y<0?.48:.62):rawThrottle>0?1:rawThrottle<0?-.6:0;
          let targetPitch=depthInput*.36;
          // Gentle depth assist while cruising on keyboard so kids reach fish and rings cleanly.
          if(!helm&&throttle>0&&!depthInput&&!rising&&!diving&&distance>2){
            depthAssist=true;
            targetPitch=clamp(Math.asin(clamp((dest.y-vehicle.position.y)/distance,-.55,.55)),-.42,.42);
          }
          pitch+=(targetPitch-pitch)*ease(dt,3.2);
        }
      }
      if(!helm&&throttle>=0&&t<boostDriveUntil){
        if(!safari)throttle=Math.max(.95,throttle);
        else if(!pilot)throttle=Math.max(.75,throttle);
      }
    }
    const cruise=safari?(log.motor?SAFARI_UPGRADED_SPEED:SAFARI_CRUISE_SPEED):(log.motor?6.2:4.6);
    const boosting=throttle>0&&t<burstUntil&&(!safari||!pilot||distance>15);
    const desired=throttle*roadSpeed*cruise*(boosting?(safari?1.46:1.85):1);
    const braking=desired===0;
    const changingDirection=desired*speed<0;
    speed+=(desired-speed)*ease(dt,braking||changingDirection?12:safari&&Math.abs(desired)<Math.abs(speed)?6.4:3.5);
    if(braking&&Math.abs(speed)<.035)speed=0;
    nose.set(-Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch));
    previous.copy(vehicle.position);
    velocity.copy(nose).multiplyScalar(speed);
    if(!safari){
      // The helm sets horizontal travel. Depth is independent of speed and pitch.
      verticalSpeed+=(depthInput*DEPTH_SPEED-verticalSpeed)*ease(dt,depthInput?7:12);
      if(!depthInput&&Math.abs(verticalSpeed)<.025)verticalSpeed=0;
      if(!depthAssist)velocity.set(-Math.sin(yaw)*speed,0,-Math.cos(yaw)*speed);
      velocity.y+=verticalSpeed;
    }
    vehicle.position.addScaledVector(velocity,dt);
    const reduced=isReducedMotion();
    if(safari){
      safari.constrain(vehicle.position,nose,residents());
      vehicle.rotation.y=yaw;safari.car.update(dt,Math.sign(speed)*distanceBetween(vehicle.position,previous)/Math.max(dt,.001),turn);
    }else{
      const stretch=Math.max(18,scene.userData.patrolBounds*2.4);
      vehicle.position.clamp(LOW.set(-stretch,-3.2,-24),HIGH.set(stretch,5.2,8));
      if((vehicle.position.y===-3.2&&verticalSpeed<0)||(vehicle.position.y===5.2&&verticalSpeed>0))verticalSpeed=0;
      const bankTarget=reduced?0:(helm?-stick.x*.23:-turn*.16);
      vehicle.rotation.set(pitch,yaw,THREE.MathUtils.lerp(vehicle.rotation.z,bankTarget,ease(dt,4)),'YXZ');
      hull.position.y=reduced?0:.034*Math.sin(t*2);props.forEach((p,i)=>{if(p)p.rotation.z+=dt*(i?1:-1)*(4+Math.abs(speed)*7);});
    }
    const boostIntensity=Math.max(t<burstUntil?1:0,THREE.MathUtils.smoothstep(Math.abs(speed),safari?10:4.8,safari?18:8.5)*(safari?.55:.45));
    frameCamera(ease(dt,5),dt,turn,boostIntensity);
    if(phase==='return'&&distance<2.35)finishTrip();
    updateFood(dt);
    for(const gate of gates){
      if(!gate.visible)continue;
      if(!safari)gate.children[0].rotation.z=t*.35;
      if(!crossedPatrolGate(previous,vehicle.position,gate,safari?2.85:1.65))continue;
      gate.visible=false;gateStreak++;const points=Math.min(log.turbo?7:5,gateStreak);awardPickup(points,gate.position,true);feedback(gate.position);cue('gate',gateStreak-1);
      burstUntil=Math.max(burstUntil,t+(log.turbo?1.65:1.2));say((safari?'Trail boost! +':'Bubble current! +')+points+' '+(points===1?currency.slice(0,-1):currency));
    }
    archBatch?.sync(gates,frustum);
    const fetched=buddy?.update(vehicle,pickups,t,dt);
    const pullRange=pickupPullRange({
      baseMeters:safari?PATROL_FEEL.safariBasePullMeters:PATROL_FEEL.submarineBasePullMeters,
      magnetMeters:safari?6.0:5.4,hasMagnet:log.magnet,speed,
    });
    const pullRate=log.magnet?PATROL_FEEL.magnetPickupPullRate:PATROL_FEEL.basePickupPullRate;
    let visibleCoins=0;
    for(const [i,s] of pickups.entries()){
      if(!s.m.visible)continue;
      if(pullRange&&phase!=='dock'){
        const d=distanceBetween(s.m.position,vehicle.position);
        if(d<pullRange&&d>.15){
          const pull=Math.min(1,dt*pullRate/Math.max(.5,d));
          s.m.position.lerp(vehicle.position,pull);
          s.y=THREE.MathUtils.lerp(s.y,vehicle.position.y+(safari?.6:0),pull);
        }
      }
      s.m.scale.setScalar(.75*THREE.MathUtils.smoothstep(s.m.position.distanceTo(camera.position),1,2.5));
      s.m.position.y=s.y+Math.sin(t*1.6+i)*.16;s.m.rotation.y=t*1.2+i;
      if(phase!=='dock'&&(s===fetched||distanceBetween(s.m.position,vehicle.position)<(safari?1.9:1.75))){
        s.m.visible=false;coinStreak=t<coinStreakUntil?coinStreak+1:1;coinStreakUntil=t+3.2;
        awardPickup(1,s.m.position,false);feedback(s.m.position);cue('shell',coinStreak-1);
        say(safari?(s===fetched?'Your dog found a token!':'Trail token +1'):(s===fetched?'Your helper found a shell!':'Treasure shell +1'));continue;
      }
      coinBounds.center.copy(s.m.position);
      if(!frustum.intersectsSphere(coinBounds)||!s.m.scale.x)continue;
      s.m.rotation.z=.12*Math.sin(i+t);s.m.updateMatrix();coins.setMatrixAt(visibleCoins++,s.m.matrix);
    }
    coins.count=visibleCoins;coins.instanceMatrix.needsUpdate=true;
    ringAge+=dt;ring.visible=ringAge<.8;ring.scale.setScalar(.6+ringAge*3);ring.quaternion.copy(camera.quaternion);ring.material.opacity=Math.max(0,1-ringAge/.8);
    wakeClock+=dt;
    if(wakeClock>.09&&(!safari||Math.abs(speed)>.55)){wakeClock=0;const b=bubbles[wakeIndex++%bubbles.length];b.age=0;b.p.copy(vehicle.position).addScaledVector(nose,-1.02);b.p.x+=Math.cos(yaw)*(wakeIndex%2?.68:-.68);b.p.z-=Math.sin(yaw)*(wakeIndex%2?.68:-.68);b.p.y+=safari ? .09 : -.19;}
    bubbles.forEach((b,i)=>{b.age+=dt;b.p.y+=dt*.44;dummy.position.copy(b.p);dummy.scale.setScalar(b.age<1.65?(.035+.045*b.age)*(1-b.age/1.65):0);dummy.updateMatrix();wake.setMatrixAt(i,dummy.matrix);});wake.instanceMatrix.needsUpdate=true;
    const currentDestination=destination();
    const currentDistance=distanceBetween(vehicle.position,currentDestination);
    if(phase==='feed'){
      rangeGrace.update(t,targetKey(),currentDistance<foodRange(),graceMs);
      range=canReachSnack(currentDistance);
    }else range=false;
    projected.copy(currentDestination);projected.y+=phase==='return'?1:.85;projected.project(camera);
    const behind=projected.z>1;
    onTrack(clamp(behind?Math.sign(projected.x)*-.9:projected.x,-.82,.82),clamp(behind?.12:projected.y,-.45,.63),Math.round(safari?currentDistance:distance),behind||Math.abs(projected.x)>.85);
    publish();
  }
  const UP=V(0,1,0),LOW=V(),HIGH=V();begin();
  return {vehicle,sub:vehicle,camera,steer,release,setDepth,key,shoot,setSnackHeld,boost,guide,buy,again(){if(phase==='dock')begin();},
    baitFor(f){
      if(target!==f)return null;
      const shot=shots.find(s=>s.active&&s.locked&&s.delivery===fed&&residentId(s.recipient)===residentId(f));
      return shot?.position??null;
    },
    resize(a){camera.aspect=a;camera.updateProjectionMatrix();},update,
    dispose(){
      motionQuery?.removeEventListener?.('change',syncMotion);
      lights?.restore();buddy?.dispose();safari?.dispose();root.removeFromParent();if(!safari)hull.removeFromParent();
      const resources=new Set();
      root.traverse(o=>{
        if(!o.geometry)return;
        resources.add(o.geometry);resources.add(o.material);
        if(o.isInstancedMesh)o.dispose();
      });
      for(const resource of resources)resource.dispose();
    }
  };
}
