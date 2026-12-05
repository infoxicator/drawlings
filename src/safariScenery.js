import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {makeWalker} from './zooMotion.js';
import {createSafariRoad,getSafariViewingAreas} from './safariRoad.js';
import {COURSE_BACK,COURSE_EDGE,COURSE_FRONT,COURSE_SCALE_X,COURSE_SCALE_Z,courseHeight} from './safariCourse.js';
import {pondLookout,rangerStation,safariArches,safariCourseSigns} from './safariProps.js';
import {safariLandscape} from './safariLandscape.js';
import {SAFARI_EQUIPMENT,SAFARI_LOG} from './diveProgress.js';

const {clamp,damp}=THREE.MathUtils;
const CAR_HALF_SPAN=1.05,CAR_RADIUS=.98;
export const SAFARI_ANIMAL_BOUNDS=8.0;

function material(color,options={}){
 return new THREE.MeshStandardMaterial({color,roughness:.75,...options});
}
function mesh(group,geometry,paint,x=0,y=0,z=0){
 const object=new THREE.Mesh(geometry,paint);
 object.position.set(x,y,z);group.add(object);
 return object;
}
function safariCar(shadowTexture,source){
 const group=new THREE.Group(),model=source.clone(true);
 group.name='Safari car';group.add(model);
 const wheels=['Wheel_FL','Wheel_FR','Wheel_RL','Wheel_RR'].map(name=>model.getObjectByName(name));
 const steering=['FrontSteer_L','FrontSteer_R'].map(name=>model.getObjectByName(name));
 if([...wheels,...steering].some(pivot=>!pivot))throw new Error('The Safari car is missing wheel pivots.');
 const radius=wheels.map(wheel=>new THREE.Box3().setFromObject(wheel).getSize(new THREE.Vector3()).y/2);
 const shadow=mesh(group,new THREE.PlaneGeometry(2.38,3.60),
  new THREE.MeshBasicMaterial({map:shadowTexture,transparent:true,opacity:.66,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}),0,.045,0);
 shadow.rotation.x=-Math.PI/2;
 return {
  group,
  update(dt,speed,turn){
   wheels.forEach((wheel,i)=>{wheel.rotation.x-=speed*dt/Math.max(.16,radius[i]);});
   steering.forEach(pivot=>{pivot.rotation.y=damp(pivot.rotation.y,-turn*.42,13,dt);});
  },
  detach(){model.removeFromParent();}
 };
}

function tokenInstances(count){
 const disc=new THREE.CylinderGeometry(.31,.31,.07,24);disc.rotateX(Math.PI/2);
 const parts=[disc.toNonIndexed()];disc.dispose();
 const leaf=new THREE.Shape();
 leaf.moveTo(-.14,-.16);leaf.quadraticCurveTo(-.19,.14,.16,.17);leaf.quadraticCurveTo(.17,-.15,-.14,-.16);
 for(const side of [-1,1]){
  const surface=new THREE.ExtrudeGeometry(leaf,{depth:.026,bevelEnabled:false,curveSegments:8});
  if(side<0)surface.rotateY(Math.PI);
  surface.translate(0,0,side*.035);surface.deleteAttribute('uv');
  parts.push(surface);
 }
 parts[0].deleteAttribute('uv');
 const geometry=mergeGeometries(parts);parts.forEach(part=>part.dispose());
 const tokens=new THREE.InstancedMesh(geometry,material('#f8ce65',{metalness:.35,roughness:.36,emissive:'#684423',emissiveIntensity:.38}),count);
 tokens.name='Safari trail tokens';tokens.frustumCulled=false;tokens.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
 return tokens;
}

// The expanded shoreline keeps the car's wheels clear of reeds and shallow water.
function place(position){
 let x=clamp(position.x/COURSE_SCALE_X,-COURSE_EDGE,COURSE_EDGE);
 let z=clamp(position.z/COURSE_SCALE_Z,COURSE_BACK,COURSE_FRONT);
 const dx=(x-5)/3.7,dz=(z-.8)/2.6,radius=Math.hypot(dx,dz);
 if(radius<1){
  if(radius<.001)x=1.3;
  else{x=5+3.7*dx/radius;z=.8+2.6*dz/radius;}
 }
 x*=COURSE_SCALE_X;z*=COURSE_SCALE_Z;
 return position.set(x,courseHeight(x,z),z);
}

function animalClearance(animal){return 1.18+animal.group.scale.x*.45;}

function slideAroundObstacle(position,center,radius,sideX=1,sideZ=0){
 const dx=position.x-center.x,dz=position.z-center.z;
 const distance=Math.hypot(dx,dz);
 if(distance>=radius)return;
 if(distance<.001){position.x=center.x+radius*sideX;position.z=center.z+radius*sideZ;return;}
 const scale=radius/distance;
 position.x=center.x+dx*scale;
 position.z=center.z+dz*scale;
}

function trailDog(){
 const group=new THREE.Group();group.name='Trail dog';
 const fur=material('#bd8759'),dark=material('#50392a'),white=material('#e9d9b6'),scarf=material('#b24333');
 const sphere=new THREE.SphereGeometry(1,10,7);
 function shape(paint,x,y,z,w,h,l){
  const part=mesh(group,sphere,paint,x,y,z);part.scale.set(w,h,l);return part;
 }
 shape(fur,0,.20,.04,.15,.14,.24);
 shape(fur,0,.29,-.20,.14,.13,.14);
 shape(white,0,.25,-.30,.09,.065,.08);
 shape(dark,0,.27,-.365,.045,.037,.029);
 shape(scarf,0,.245,-.105,.143,.031,.10);
 for(const side of [-1,1]){
  shape(dark,side*.12,.28,-.19,.047,.12,.055);
  shape(dark,side*.07,.328,-.30,.017,.019,.019);
  for(const z of [-.10,.17])shape(fur,side*.087,.11,z,.037,.105,.041);
 }
 const tail=shape(fur,0,.29,.25,.032,.10,.052),goal=new THREE.Vector3(),delta=new THREE.Vector3();
 return {group,update(car,tokens,time,dt){
  let token=null,best=4.3**2;
  for(const item of tokens){
   const distance=car.position.distanceToSquared(item.m.position);
   if(item.m.visible&&distance<best){best=distance;token=item;}
  }
  if(token)goal.copy(token.m.position);
  else goal.set(1.0,0,.9).applyQuaternion(car.quaternion).add(car.position);
  place(goal);
  delta.subVectors(goal,group.position);
  if(delta.lengthSq()>.003)group.rotation.y=Math.atan2(-delta.x,-delta.z);
  group.position.addScaledVector(delta,Math.min(1,dt*5/Math.max(.65,delta.length())));
  place(group.position);
  group.position.y+=.025*Math.sin(time*16);
  tail.rotation.z=.45*Math.sin(time*13);
  return token&&Math.hypot(group.position.x-token.m.position.x,group.position.z-token.m.position.z)<.4?token:null;
 },dispose(){group.removeFromParent();sphere.dispose();for(const paint of [fur,dark,white,scarf])paint.dispose();}};
}

export function createSafariWorld(shadowTexture,model){
 const car=safariCar(shadowTexture,model),base=rangerStation(),road=createSafariRoad();
 const lookout=pondLookout();
 road.roadside(lookout.position,.49,-4.35);
 lookout.lookAt(road.lake.x,lookout.position.y,road.lake.z);
 const zones=getSafariViewingAreas().map(area=>({...area,occupancy:0}));
 const landscape=safariLandscape(road,zones),contact=new THREE.Vector3();
 road.group.add(lookout,landscape.group);
 const signs=safariCourseSigns(zones.map(area=>{
  const position=road.roadside(new THREE.Vector3(),area.progress-.012,area.side*3.65);
  const ahead=road.sample(new THREE.Vector3(),area.progress);
  const behind=road.sample(new THREE.Vector3(),area.progress-.024);
  return {name:area.name,position,heading:Math.atan2(behind.x-ahead.x,behind.z-ahead.z)};
 }));
 road.group.add(signs.group);
 const motions=new Map();
 const birds=new THREE.Group();birds.name='Meadow birds';birds.visible=false;
 const plumage=material('#97704e'),wings=material('#64513c'),gold=material('#e6ab59');
 const sphere=new THREE.SphereGeometry(1,10,7);
 for(let i=0;i<4;i++){
  const bird=new THREE.Group();bird.position.set((i-1.5)*.28,0,Math.sin(i*2)*.21);birds.add(bird);
  mesh(bird,sphere,plumage,0,.10,0).scale.set(.083,.075,.131);
  mesh(bird,sphere,wings,0,.115,.031).scale.set(.084,.049,.094);
  mesh(bird,sphere,plumage,0,.165,-.085).scale.set(.064,.061,.063);
  mesh(bird,new THREE.ConeGeometry(.028,.062,8),gold,0,.163,-.15).rotation.x=-Math.PI/2;
 }
 road.roadside(base.group.position,.002,5.15);base.group.rotation.y=Math.PI;
 const birdStops=[zones[0],zones[2],zones[4],zones[5],zones[1]];
 let birdStop=birdStops[0];
 function setBirdStop(index){
  birdStop=birdStops[index%birdStops.length];
  place(birds.position.set(birdStop.x,0,birdStop.z));
 }
 function assignArea(animal){
  const preferred=zones.find(zone=>zone.types.includes(animal.f.type));
  const lightest=zones.reduce((best,zone)=>zone.occupancy<best.occupancy?zone:best);
  const area=preferred&&preferred.occupancy<=lightest.occupancy+1?preferred:lightest;
  const index=area.occupancy++;
  const motion=makeWalker(animal.f.type,index,SAFARI_ANIMAL_BOUNDS);
  const angle=index*2.399;
  const offset=index===0?.16:.73;
  Object.assign(motion,{area,x:area.x+Math.cos(angle)*area.width*offset,z:area.z+Math.sin(angle)*area.depth*offset});
  return motion;
 }
 setBirdStop(0);
 return {
  car,station:base.group,birds,road:road.group,place,arches:safariArches,tokenInstances,createBuddy:trailDog,saveKey:SAFARI_LOG,equipment:SAFARI_EQUIPMENT,
  start(out){return road.sample(out,.013);},
  startHeading(out){return road.sample(out,.022);},
  syncResidents(animals){
   const ids=new Set(animals.map(animal=>animal.f.id));
   for(const [id,motion] of motions)if(!ids.has(id)){motion.area.occupancy--;motions.delete(id);}
   for(const animal of animals){
    if(motions.has(animal.f.id))continue;
    const motion=assignArea(animal);
    motions.set(animal.f.id,motion);
    animal.group.position.set(motion.x,courseHeight(motion.x,motion.z),motion.z);
   }
  },
  motionFor(animal){return motions.get(animal.f.id);},
  stopName(animal){return motions.get(animal?.f.id)?.area.name??birdStop.name;},
  nextTarget(choices,vehicle,previousStop){
   const progress=road.progressAt(vehicle);
   const prior=zones.find(area=>area.name===previousStop);
   let nearest=null,best=Infinity;
   for(const animal of choices){
    const area=motions.get(animal.f.id)?.area;
    if(!area)continue;
    const distance=(area.progress-progress+1.02)%1;
    const separation=prior?(area.progress-prior.progress+1)%1:1;
    // Prefer spaced stops in course order when enough residents are present.
    const cost=distance+(separation<.18?1:0);
    if(cost<best){best=cost;nearest=animal;}
   }
   return nearest;
  },
  setBirdStop,
  roadFrame:road.roadFrame,
  followLane:road.followLane,
  destination(out,animal){
   out.copy(animal?.group.position??birds.position);
   if(!animal?.fly)out.y+=animal?animal.group.scale.y*.72:.25;
   return out;
  },
  constrain(position,heading,animals){
   place(position);
   slideAroundObstacle(position,base.group.position,1.55);
   slideAroundObstacle(position,lookout.position,1.05);
   for(const animal of animals){
    if(!animal.fly)slideAroundObstacle(position,animal.group.position,animalClearance(animal));
   }
   // Resolve against the car's footprint from front to rear, so the body
   // stays clear in reverse and can still slide past an obstacle on either side.
   for(const obstacle of landscape.obstacles){
    const along=clamp((obstacle.x-position.x)*heading.x+(obstacle.z-position.z)*heading.z,-CAR_HALF_SPAN,CAR_HALF_SPAN);
    const x=position.x+heading.x*along,z=position.z+heading.z*along;
    contact.set(x,0,z);
    slideAroundObstacle(contact,obstacle,obstacle.radius+CAR_RADIUS,heading.z,-heading.x);
    position.x+=contact.x-x;position.z+=contact.z-z;
   }
   place(position);
  },
  guideDirection(out,position,waypoint,animals){
   out.set(waypoint.x-position.x,0,waypoint.z-position.z);
   const distance=out.length();
   if(distance<.02)return out;
   out.multiplyScalar(1/distance);
   const sideX=-out.z,sideZ=out.x;
   let nearest=Math.min(3.0,distance+1.45),steer=0;
   function avoid(center,margin){
    const dx=center.x-position.x,dz=center.z-position.z;
    const ahead=dx*out.x+dz*out.z,side=dx*sideX+dz*sideZ;
    if(ahead<=0||ahead>=nearest||Math.abs(side)>=margin)return;
    nearest=ahead;
    steer=(side>=0?-1:1)*(.4+.85*(1-Math.abs(side)/margin));
   }
   for(const obstacle of landscape.obstacles)avoid(obstacle,obstacle.radius+CAR_RADIUS+.35);
   for(const animal of animals){
    if(!animal.fly)avoid(animal.group.position,animalClearance(animal)+.24);
   }
   out.x+=sideX*steer;out.z+=sideZ*steer;
   return out.normalize();
  },
  tokenPosition(out,trail,step){
   road.sample(out,(trail+.18+step*.11)/8);
   out.y+=.60;
  },
  archPosition(out,heading,index,total){
   const progress=(index+.5)/total;
   road.sample(out,progress);
   const ahead=road.sample(new THREE.Vector3(),progress+.012);
   heading.set(ahead.x-out.x,0,ahead.z-out.z).normalize();
   return place(out);
  },
  route(start,end,returning){
   const goal=place(end.clone());
   const progress=road.progressAt(start);
   return road.route(start,goal,returning&&progress>.28);
  },
  update(time,fallback){
   birds.visible=fallback;
   if(fallback)birds.children.forEach((bird,i)=>{
    bird.position.y=Math.max(0,Math.sin(time*5+i*2))*.07;
    bird.rotation.y=i*1.55+.22*Math.sin(time*3+i);
   });
  },
  dispose(){car.detach();base.dispose();road.dispose();signs.dispose();motions.clear();}
 };
}
