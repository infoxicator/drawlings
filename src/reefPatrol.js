import * as THREE from 'three';
import {diveLighting,coinInstances,supplyBuoy,bubbleGate} from './diveScenery.js';
import {EQUIPMENT,loadLog,saveLog} from './diveProgress.js';

import {createBuddy} from './diveBuddy.js';

const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const clamp=THREE.MathUtils.clamp;
const deltaAngle=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
const ease=(dt,rate)=>1-Math.exp(-dt*rate);
const FOOD_CAPACITY=24,FOOD_REPEAT=.14;

export function createPatrol({scene,renderer,aspect,model,hatchling,residents,celebrate,onChange,onTrack,onReward,cue}){
  const root=new THREE.Group(),sub=new THREE.Group(),hull=model.clone(true);
  root.add(sub);sub.add(hull);hull.scale.setScalar(.83);scene.add(root);
  const lights=diveLighting(scene,root,renderer),camera=new THREE.PerspectiveCamera(58,aspect,.08,110);
  const props=['Impeller_L','Impeller_R'].map(name=>hull.getObjectByName(name));
  const dock=supplyBuoy();dock.position.set(1,-2.3,2);root.add(dock);
  const log=loadLog(),visited=new Set(),keys=new Set(),stick=new THREE.Vector2(),velocity=V(),FORWARD=V(0,0,1);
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
  const wake=new THREE.InstancedMesh(new THREE.SphereGeometry(1,8,6),new THREE.MeshStandardMaterial({color:'#b8eff3',metalness:.35,roughness:.17,transparent:true,opacity:.48,depthWrite:false}),28);
  root.add(wake);wake.frustumCulled=false;const bubbles=Array.from({length:wake.count},()=>({p:V(),age:2}));
  const coins=coinInstances(30);root.add(coins);
  const shells=Array.from({length:coins.count},(_,i)=>{
    // Six sweeping strings at distinct depths; each string can be followed on one thrust.
    const trail=Math.floor(i/5),step=i%5,a=trail*Math.PI/3+(step-2)*.205+log.trips*.19;
    const m=new THREE.Object3D();m.name='Treasure shell';
    m.position.set(Math.cos(a)*(6+trail%3),-1.9+(trail%3)*1.35+.46*Math.sin(step*.8+trail),-5+Math.sin(a)*6.1);
    root.add(m);return {m,y:m.position.y};
  });
  let buddy=null;
  function hatch(){if(!buddy)buddy=createBuddy(hatchling);root.add(buddy.group);buddy.group.visible=true;buddy.group.position.copy(sub.position);}
  const routeGateCount=5,gateTemplate=bubbleGate();
  const gates=Array.from({length:routeGateCount+6},(_,i)=>{
    const gate=i?gateTemplate.clone(true):gateTemplate;gate.name=i<routeGateCount?'Delivery bubble gate':'Reef bubble gate';root.add(gate);return gate;
  });
  const previous=V(),normal=V(),offset=V(),crossing=V();
  function gateCrossed(gate){
    normal.copy(FORWARD).applyQuaternion(gate.quaternion);
    const before=offset.copy(previous).sub(gate.position).dot(normal);
    const after=offset.copy(sub.position).sub(gate.position).dot(normal);
    if(before*after>0||Math.abs(before-after)<.00001)return false;
    crossing.lerpVectors(previous,sub.position,before/(before-after));
    return crossing.distanceToSquared(gate.position)<1.26**2;
  }
  let gateStreak=0;
  let phase='feed',fed=0,quota=3,target=null,t=0,yaw=0,pitch=0,speed=0,helm=false,pilot=false,range=false;
  let burstUntil=0,boostReady=0,ringAge=2,wakeIndex=0,wakeClock=0,earned=0;
  let message='',until=0,lastUI=null,comboUntil=0;
  let snackHeld=false,nextBurst=0;
  function say(line){message=line;until=t+2.6;}
  function friends(){return residents().filter(f=>f.group.visible);}
  function selectFriend(){
    const all=friends(),pool=all.filter(f=>!visited.has(f.fish.id));
    if(!pool.length)visited.clear();
    const candidates=pool.length?pool:all;
    // Start with a child's own drawing. Later deliveries visit different residents.
    const custom=candidates.filter(f=>!f.fish.id.startsWith('sample-'));
    const choices=fed===0&&custom.length?custom:candidates;
    const offshore=choices.filter(f=>f.group.position.z<sub.position.z-2&&f.group.position.distanceTo(sub.position)>5);
    const ordered=(offshore.length?offshore:choices).slice().sort((a,b)=>a.group.position.distanceToSquared(sub.position)-b.group.position.distanceToSquared(sub.position));
    target=ordered.length?ordered[(log.trips+fed)%Math.min(3,ordered.length)]:null;
  }
  function destination(){
    if(phase==='return'||phase==='dock')return point.copy(dock.position).addScaledVector(UP,.7);
    if(target)return point.copy(target.group.position);
    return schoolPosition(point);
  }
  function schoolPosition(out){
    // With an empty register, deliver to the silversides on their actual schooling route.
    const a=(scene.userData.oceanTime??0)*.13;
    return out.set(Math.min(10,scene.userData.patrolBounds*.8)*Math.sin(a),1.5+.48*Math.sin(2*a),-7+2.4*Math.cos(a));
  }
  function publish(){
    const view={phase,fed,quota,shells:log.shells,trips:log.trips,motor:log.motor,feeder:log.feeder,buddy:log.buddy,earned,
      name:phase==='return'?'Supply buoy':target?.fish.name??'Silverside school',range,pilot,
      boost:Math.max(0,Math.ceil(boostReady-t)),message:t<until?message:''};
    for(const key in view){
      if(view[key]===lastUI?.[key])continue;
      lastUI=view;onChange(view);break;
    }
  }
  function award(n){earned+=n;log.shells+=n;saveLog(log);}
  function awardPickup(n,position,gate){
    award(n);const p=projected.copy(position).project(camera);
    onReward(n,clamp(p.x,-.80,.80),clamp(p.y,-.52,.55),gate);
  }
  function setOrientation(dir){yaw=Math.atan2(-dir.x,-dir.z);pitch=Math.asin(clamp(dir.y,-.76,.76));}
  function begin(){
    phase='feed';fed=0;earned=0;visited.clear();quota=Math.min(5,3+Math.floor(log.trips/2));pilot=false;
    sub.position.set(.25,-.7,4.5);selectFriend();setOrientation(aim.copy(destination()).sub(sub.position).normalize());
    if(log.buddy)hatch();
    speed=0;velocity.set(0,0,0);keys.clear();helm=false;stick.set(0,0);comboUntil=0;message='';
    for(const s of shells)s.m.visible=true;
    for(const b of bubbles)b.age=2;
    gates.slice(routeGateCount).forEach((g,i)=>{
      const trail=shells.slice(i*5,i*5+5);g.position.lerpVectors(trail[1].m.position,trail[2].m.position,.5);
      g.quaternion.setFromUnitVectors(FORWARD,aim.copy(trail[3].m.position).sub(trail[0].m.position).normalize());g.visible=true;
    });
    for(const shot of shots){shot.active=false;shot.recipient=null;}
    food.count=0;snackHeld=false;nextBurst=t;
    ringAge=2;boostReady=t;burstUntil=t;frameCamera(1);layGates();publish();
  }
  const frustum=new THREE.Frustum(),projection=new THREE.Matrix4(),coinBounds=new THREE.Sphere(V(),.38);
  function frameCamera(blend){
    // Over the starboard shoulder. Keep the horizon level as the vehicle banks.
    nose.set(-Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch));
    const distance=camera.aspect<1?5.6:4.8;
    mount.copy(sub.position).addScaledVector(nose,-distance);mount.y=Math.max(-3.55,mount.y+1.30);
    mount.x+=1.18*Math.cos(yaw);mount.z-=1.18*Math.sin(yaw);
    camera.position.lerp(mount,blend);
    aim.copy(sub.position).addScaledVector(nose,3.8);aim.y+=.80;
    camera.lookAt(aim);camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  }
  function layGates(){
    const end=destination().clone(),start=sub.position;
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
  function feedback(pos){ringAge=0;ring.position.copy(pos);}
  function shoot(){
    if(phase!=='feed')return;
    const dest=destination(),locked=sub.position.distanceTo(dest)<(log.feeder?8.4:4.6);
    foodSide.set(Math.cos(yaw),0,-Math.sin(yaw));
    let spread=-1;
    for(const shot of shots){
      if(shot.active)continue;
      shot.active=true;shot.age=0;shot.duration=.68+spread*.06;
      shot.locked=locked;shot.recipient=locked?target:null;shot.delivery=fed;
      shot.side.copy(foodSide).multiplyScalar(spread*.42);
      shot.start.copy(sub.position).addScaledVector(nose,1.05).addScaledVector(shot.side,.5);
      shot.position.copy(shot.start);
      shot.end.copy(shot.start).addScaledVector(nose,log.feeder?7:4).add(shot.side);
      if(++spread>1)break;
    }
    if(spread===-1)return;
    cue('snack');
    if(!locked&&t>=until)say('Move closer to send snacks');
  }
  function setSnackHeld(held){
    if(held&&!snackHeld&&phase==='feed'){shoot();nextBurst=t+FOOD_REPEAT;}
    snackHeld=held&&phase==='feed';
  }
  function updateFood(dt){
    if((snackHeld||keys.has(' '))&&t>=nextBurst&&phase==='feed'){
      shoot();nextBurst=t+FOOD_REPEAT;
    }
    let count=0;
    for(const shot of shots){
      if(!shot.active)continue;
      const recipientId=shot.recipient?.fish.id;
      // Pellets from an earlier volley can still land after its delivery scores.
      const currentDelivery=shot.delivery===fed&&recipientId===target?.fish.id;
      if(shot.locked){
        const recipient=currentDelivery?target:shot.recipient;
        if(recipient)shot.end.copy(recipient.group.position);
        else schoolPosition(shot.end);
      }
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
  function boost(){if(t<boostReady||phase==='dock')return;burstUntil=t+(log.motor?2.8:1.6);boostReady=burstUntil+3.5;say('Turbo boost!');cue('boost');publish();}
  function guide(){if(phase==='dock')return;pilot=!pilot;if(pilot)cue('beacon');keys.clear();helm=false;publish();}
  function steer(x,y){if(phase==='dock')return;pilot=false;helm=true;stick.set(clamp(x,-1,1),clamp(y,-1,1));}
  function release(){helm=false;stick.set(0,0);}
  function key(code,down){
    if(!down){keys.delete(code);return;}
    if(code===' '){keys.add(code);shoot();nextBurst=t+FOOD_REPEAT;return;}
    if(code==='Shift'){boost();return;}
    pilot=false;keys.add(code);
  }
  function buy(id){
    const item=EQUIPMENT.find(e=>e.id===id);
    if(phase!=='dock'||!item||log[id]||log.shells<item.cost)return;
    log.shells-=item.cost;log[id]=true;if(id==='buddy')hatch();saveLog(log);cue('buy');publish();
  }
  function finishTrip(){phase='dock';pilot=false;release();keys.clear();log.trips++;award(2);cue('dock');gates.forEach(g=>g.visible=false);publish();}
  function feedFriend(){
    const name=target?.fish.name??'Silversides';if(target){visited.add(target.fish.id);celebrate(target);}
    cue('feed');const reward=t<comboUntil?3:2;comboUntil=t+14;award(reward);fed++;
    feedback(destination());say(name+' fed!  +'+reward+' shells');pilot=false;
    if(fed===quota){phase='return';target=null;snackHeld=false;keys.delete(' ');}else selectFriend();layGates();
  }
  function update(dt){
    t+=dt;lights.update(t);
    if(target&&!residents().includes(target))target=residents().find(f=>f.fish.id===target.fish.id)??null;
    if(!target&&phase==='feed'&&!shots.some(s=>s.active&&s.locked&&s.delivery===fed))selectFriend();
    const dest=destination(),distance=sub.position.distanceTo(dest);
    range=distance<(log.feeder?8.4:4.6);
    let throttle=0;
    if(phase!=='dock'){
      if(pilot){
        aim.copy(dest).sub(sub.position).normalize();
        yaw+=deltaAngle(yaw,Math.atan2(-aim.x,-aim.z))*ease(dt,3.3);
        pitch+=(Math.asin(clamp(aim.y,-.88,.88))-pitch)*ease(dt,3);
        throttle=clamp((distance-(phase==='return'?1:2.7))*.7,0,1);
        if(phase==='feed'&&distance<3.1){pilot=false;say('In range! Send snacks');}
      }else{
        const horizontal=helm?stick.x:Number(keys.has('d')||keys.has('ArrowRight'))-Number(keys.has('a')||keys.has('ArrowLeft'));
        yaw-=horizontal*dt*1.85;
        const vertical=helm?stick.y:Number(keys.has('ArrowUp'))-Number(keys.has('ArrowDown'));
        pitch+=(vertical*.87-pitch)*ease(dt,3.2);
        throttle=helm||keys.has('w')||keys.has('ArrowUp')||keys.has('ArrowDown')?1:keys.has('s')?-.6:0;
      }
      if(t<burstUntil)throttle=Math.max(.95,throttle);
    }
    const desired=throttle*(log.motor?4.9:3.6)*(t<burstUntil?1.85:1);
    speed+=(desired-speed)*ease(dt,3.5);
    nose.set(-Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch));
    previous.copy(sub.position);velocity.copy(nose).multiplyScalar(speed);sub.position.addScaledVector(velocity,dt);
    const stretch=Math.max(11,scene.userData.patrolBounds*1.9);
    sub.position.clamp(LOW.set(-stretch,-3.05,-16),HIGH.set(stretch,5,6));
    sub.rotation.order='YXZ';sub.rotation.set(pitch,yaw,THREE.MathUtils.lerp(sub.rotation.z,helm?-stick.x*.23:0,ease(dt,4)),'YXZ');
    hull.position.y=.034*Math.sin(t*2);props.forEach((p,i)=>{if(p)p.rotation.z+=dt*(i?1:-1)*(4+Math.abs(speed)*7);});
    frameCamera(ease(dt,5));
    if(phase==='return'&&distance<2.15)finishTrip();
    updateFood(dt);
    for(const gate of gates){
      if(!gate.visible)continue;
      gate.children[0].rotation.z=t*.35;
      if(!gateCrossed(gate))continue;
      gate.visible=false;gateStreak++;const points=Math.min(5,gateStreak);awardPickup(points,gate.position,true);feedback(gate.position);cue('gate');
      burstUntil=Math.max(burstUntil,t+1.15);say('Bubble current!  +'+points+(points===1?' shell':' shells'));
    }
    const fetched=buddy?.update(sub,shells,t,dt);
    let visibleCoins=0;
    for(const [i,s] of shells.entries()){
      if(!s.m.visible)continue;
      s.m.scale.setScalar(.75*THREE.MathUtils.smoothstep(s.m.position.distanceTo(camera.position),1,2.5));
      s.m.position.y=s.y+Math.sin(t*1.6+i)*.16;s.m.rotation.y=t*1.2+i;
      if(phase!=='dock'&&(s===fetched||s.m.position.distanceTo(sub.position)<1.4)){s.m.visible=false;awardPickup(1,s.m.position,false);feedback(s.m.position);cue('shell');say(s===fetched?'Your helper found a shell!':'Treasure shell  +1');continue;}
      coinBounds.center.copy(s.m.position);
      if(!frustum.intersectsSphere(coinBounds)||!s.m.scale.x)continue;
      s.m.rotation.z=.12*Math.sin(i+t);s.m.updateMatrix();coins.setMatrixAt(visibleCoins++,s.m.matrix);
    }
    coins.count=visibleCoins;coins.instanceMatrix.needsUpdate=true;
    ringAge+=dt;ring.visible=ringAge<.8;ring.scale.setScalar(.6+ringAge*3);ring.quaternion.copy(camera.quaternion);ring.material.opacity=Math.max(0,1-ringAge/.8);
    wakeClock+=dt;
    if(wakeClock>.09){wakeClock=0;const b=bubbles[wakeIndex++%bubbles.length];b.age=0;b.p.copy(sub.position).addScaledVector(nose,-1.02);b.p.x+=Math.cos(yaw)*(wakeIndex%2?.68:-.68);b.p.z-=Math.sin(yaw)*(wakeIndex%2?.68:-.68);b.p.y-=.19;}
    bubbles.forEach((b,i)=>{b.age+=dt;b.p.y+=dt*.44;dummy.position.copy(b.p);dummy.scale.setScalar(b.age<1.65?(.035+.045*b.age)*(1-b.age/1.65):0);dummy.updateMatrix();wake.setMatrixAt(i,dummy.matrix);});wake.instanceMatrix.needsUpdate=true;
    projected.copy(destination());projected.y+=phase==='return'?1:.85;projected.project(camera);
    const behind=projected.z>1;
    onTrack(clamp(behind?Math.sign(projected.x)*-.9:projected.x,-.82,.82),clamp(behind?.12:projected.y,-.45,.63),Math.round(distance),behind||Math.abs(projected.x)>.85);
    publish();
  }
  const UP=V(0,1,0),LOW=V(),HIGH=V();begin();
  return {sub,camera,steer,release,key,shoot,setSnackHeld,boost,guide,buy,again(){if(phase==='dock')begin();},
    baitFor(f){
      if(target!==f)return null;
      const shot=shots.find(s=>s.active&&s.locked&&s.delivery===fed&&s.recipient?.fish.id===f.fish.id);
      return shot?.position??null;
    },
    resize(a){camera.aspect=a;camera.updateProjectionMatrix();},update,
    dispose(){
      lights.restore();buddy?.dispose();root.removeFromParent();hull.removeFromParent();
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
