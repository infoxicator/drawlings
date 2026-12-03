import * as THREE from 'three';
import {routeTo} from './zooMotion.js';
import {safariDirt} from './safariDirt.js';
import {COURSE_BACK,COURSE_EDGE,COURSE_FRONT,COURSE_SCALE_X,COURSE_SCALE_Z,ROAD_HALF_WIDTH,courseHeight,viewingStops} from './safariCourse.js';

const segments=640;
const corners=[
 [-9.2,4.05],[-5.8,4.25],[-3.0,1.95],[-0.2,4.15],[3.8,4.25],[7.9,4.20],
 [9.4,3.30],[9.5,0.90],[9.2,-2.00],[7.4,-3.45],[4.4,-3.52],[1.4,-1.75],
 [-1.2,-3.45],[-4.8,-3.52],[-8.2,-3.15],[-9.35,-1.55],[-4.8,-0.65],[-2.0,0.45],
 [-6.2,1.65],[-9.4,2.45]
];
const curve=new THREE.CatmullRomCurve3(corners.map(([x,z])=>new THREE.Vector3(x*COURSE_SCALE_X,0,z*COURSE_SCALE_Z)),true);
curve.arcLengthDivisions=segments*2;
const routePoints=curve.getSpacedPoints(segments).slice(0,segments);
const lake={x:5*COURSE_SCALE_X,z:.8*COURSE_SCALE_Z,width:2.8*COURSE_SCALE_X,depth:1.49*COURSE_SCALE_Z};
const rememberGround=point=>point.setY(courseHeight(point.x,point.z));
routePoints.forEach(rememberGround);
const widths=[-ROAD_HALF_WIDTH,-2.5,-1.85,-.66,-.31,0,.31,.66,1.85,2.5,ROAD_HALF_WIDTH];
const palette=['#a6ae76','#bfa879','#ceb38a','#bfa076','#ccaf83','#d4b88c',
 '#ccaf83','#bfa076','#ceb38a','#bfa879','#a6ae76'].map(value=>new THREE.Color(value));

function roadRibbon(dirt){
 const positions=[],colors=[],uvs=[],indices=[];
 const bands=widths.length;
 const repeats=Math.round(curve.getLength()/1.75);
 for(let i=0;i<=segments;i++){
  const index=i%segments;
  const center=routePoints[index],previous=routePoints[(index+segments-1)%segments],next=routePoints[(index+1)%segments];
  const dx=next.x-previous.x,dz=next.z-previous.z,length=Math.hypot(dx,dz);
  for(let j=0;j<bands;j++){
   const shoulder=widths[j]+.065*Math.sin(index*1.8+j*.44)+.044*Math.sin(index*.27);
   const x=center.x-dz/length*shoulder,z=center.z+dx/length*shoulder;
   const variation=1.03+.055*Math.sin(index*.63+j*.8)+.038*Math.cos(index*1.67+j*2.37);
   const tint=palette[j];
   const tireRut=j===3||j===7;
   positions.push(x,courseHeight(x,z)+(tireRut ? .055 : .075),z);
   uvs.push(shoulder/1.75,i*repeats/segments);
   colors.push(tint.r*variation,tint.g*variation,tint.b*variation);
   if(i<segments&&j<bands-1){
    const a=i*bands+j,b=(i+1)*bands+j;
    indices.push(a,a+1,b,b,a+1,b+1);
   }
  }
 }
 const geometry=new THREE.BufferGeometry();
 geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
 geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
 geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
 geometry.setIndex(indices);geometry.computeVertexNormals();
 const mesh=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({vertexColors:true,map:dirt.map,normalMap:dirt.normalMap,normalScale:new THREE.Vector2(.64,.64),roughness:1,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}));
 mesh.name='Safari dirt road';mesh.receiveShadow=true;
 return mesh;
}

function guidePosts(){
 const group=new THREE.Group(),count=96;
 const wood=new THREE.InstancedMesh(new THREE.BoxGeometry(.106,.50,.099),new THREE.MeshStandardMaterial({color:'#6e5136',roughness:.92}),count);
 const caps=new THREE.InstancedMesh(new THREE.BoxGeometry(.13,.10,.12),new THREE.MeshStandardMaterial({color:'#f1d28c',roughness:.65}),count);
 const pose=new THREE.Object3D();
 for(let i=0;i<count;i++){
  const index=Math.floor((i+.4)*segments/count);
  const point=routePoints[index],ahead=routePoints[(index+3)%segments];
  const angle=Math.atan2(ahead.z-point.z,ahead.x-point.x);
  const side=i%2?1:-1;
  const x=point.x-side*Math.sin(angle)*3.05,z=point.z+side*Math.cos(angle)*3.05,y=courseHeight(x,z);
  pose.rotation.y=-angle;pose.position.set(x,y+.23,z);pose.updateMatrix();wood.setMatrixAt(i,pose.matrix);
  pose.position.y=y+.48;pose.updateMatrix();caps.setMatrixAt(i,pose.matrix);
 }
 group.add(wood,caps);
 return group;
}

function closestIndex(x,z){
 let best=Infinity,index=0;
 for(let i=0;i<segments;i++){
  const point=routePoints[i],dx=x-point.x,dz=z-point.z;
  const squared=dx*dx+dz*dz;
  if(squared<best){best=squared;index=i;}
 }
 return index;
}

function sample(out,progress){
 const segment=(progress-Math.floor(progress))*segments;
 const i=Math.floor(segment)%segments;
 out.lerpVectors(routePoints[i],routePoints[(i+1)%segments],segment-Math.floor(segment));
 return rememberGround(out);
}

function roadside(out,progress,distance){
 const index=Math.floor((progress-Math.floor(progress))*segments);
 const before=routePoints[(index+segments-1)%segments],after=routePoints[(index+1)%segments];
 const dx=after.x-before.x,dz=after.z-before.z,scale=distance/Math.hypot(dx,dz);
 sample(out,progress);
 out.x-=dz*scale;out.z+=dx*scale;
 return rememberGround(out);
}

export function getSafariViewingAreas(){
 return viewingStops.map(stop=>{
  const {x,z}=roadside(new THREE.Vector3(),stop.progress,stop.side*6.25);
  return {...stop,x,z};
 });
}

function pondRoute(start,end){
 const local=point=>({x:point.x/COURSE_SCALE_X,z:point.z/COURSE_SCALE_Z});
 return routeTo(local(start),local(end),COURSE_EDGE+1.6,false,COURSE_BACK,COURSE_FRONT)
  .map(point=>rememberGround(new THREE.Vector3(point.x*COURSE_SCALE_X,0,point.z*COURSE_SCALE_Z)));
}

export function createSafariRoad(){
 const dirt=safariDirt(),group=new THREE.Group();
 group.add(roadRibbon(dirt),guidePosts());
 return {
  group,sample,roadside,lake,dispose:dirt.dispose,
  progressAt(point){return closestIndex(point.x,point.z)/segments;},
  roadFrame(position){
   const index=closestIndex(position.x,position.z),point=routePoints[index];
   const distance=Math.hypot(position.x-point.x,position.z-point.z);
   return {index,distance,speedFactor:1-.26*THREE.MathUtils.smoothstep(distance,2.65,4.7)};
  },
  speedFactor(position){
   return this.roadFrame(position).speedFactor;
  },
  followLane(out,position,{index,distance},yaw,speed){
   if(distance>3.05)return false;
   const before=routePoints[(index+segments-2)%segments],after=routePoints[(index+2)%segments];
   const dot=(after.x-before.x)*-Math.sin(yaw)+(after.z-before.z)*-Math.cos(yaw);
   const direction=dot>=0?1:-1;
   const lookAhead=Math.round(6+speed*.72);
   const target=routePoints[(index+direction*lookAhead+segments)%segments];
   out.set(target.x-position.x,0,target.z-position.z);
   return true;
  },
  route(start,end,forwardOnly=false){
   const from=closestIndex(start.x,start.z),to=closestIndex(end.x,end.z);
   const forward=(to-from+segments)%segments,backward=(from-to+segments)%segments;
   const direction=forwardOnly||forward<=backward?1:-1,distance=direction===1?forward:backward;
   const first=routePoints[from],last=routePoints[to];
   const path=pondRoute(start,first);
   for(let step=7;step<distance;step+=7)path.push(routePoints[(from+direction*step+segments)%segments]);
   if(from!==to)path.push(last);
   path.push(...pondRoute(last,end));
   return path;
  }
 };
}
