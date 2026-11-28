import * as THREE from 'three';
import {routeTo} from './zooMotion.js';
import {safariDirt} from './safariDirt.js';
import {COURSE_BACK,COURSE_EDGE,COURSE_FRONT,COURSE_SCALE_X,COURSE_SCALE_Z,courseHeight} from './safariCourse.js';

const segments=256;
const corners=[
 [-8.65,3.90],[-5.4,4.14],[-1.8,3.65],[1.45,3.65],[4.3,4.26],[7.8,4.34],
 [9.2,3.7],[9.6,1.08],[9.25,-1.83],[7.45,-3.05],[4.5,-3.20],[2.1,-2.40],
 [-.8,-1.85],[-3.8,-2.48],[-7.2,-3.23],[-9.0,-2.50],[-9.35,-.45],[-9.4,2.1]
];
const curve=new THREE.CatmullRomCurve3(corners.map(([x,z])=>new THREE.Vector3(x*COURSE_SCALE_X,0,z*COURSE_SCALE_Z)),true);
const routePoints=curve.getSpacedPoints(segments).slice(0,segments);
const rememberGround=point=>point.setY(courseHeight(point.x,point.z));
routePoints.forEach(rememberGround);
const widths=[-1.48,-1.28,-.82,-.52,-.26,0,.26,.52,.82,1.28,1.48];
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
   positions.push(x,courseHeight(x,z)+(tireRut ? .021 : .036),z);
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
 const mesh=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({vertexColors:true,map:dirt.map,normalMap:dirt.normalMap,normalScale:new THREE.Vector2(.64,.64),roughness:1,polygonOffset:true,polygonOffsetFactor:-1}));
 mesh.name='Safari dirt road';mesh.receiveShadow=true;
 return mesh;
}

function guidePosts(){
 const group=new THREE.Group(),count=18;
 const wood=new THREE.InstancedMesh(new THREE.BoxGeometry(.106,.50,.099),new THREE.MeshStandardMaterial({color:'#6e5136',roughness:.92}),count);
 const caps=new THREE.InstancedMesh(new THREE.BoxGeometry(.13,.10,.12),new THREE.MeshStandardMaterial({color:'#f1d28c',roughness:.65}),count);
 const pose=new THREE.Object3D();
 for(let i=0;i<count;i++){
  const index=Math.floor((i+.4)*segments/count);
  const point=routePoints[index],ahead=routePoints[(index+3)%segments];
  const angle=Math.atan2(ahead.z-point.z,ahead.x-point.x);
  const x=point.x-Math.sin(angle)*1.67,z=point.z+Math.cos(angle)*1.67,y=courseHeight(x,z);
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

export function isOnSafariRoad(x,z){
 const point=routePoints[closestIndex(x,z)];
 return (x-point.x)**2+(z-point.z)**2<1.39**2;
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
  group,sample,dispose:dirt.dispose,
  progressAt(point){return closestIndex(point.x,point.z)/segments;},
  speedFactor(position){
   const point=routePoints[closestIndex(position.x,position.z)];
   const distance=Math.hypot(position.x-point.x,position.z-point.z);
   return 1-.38*THREE.MathUtils.smoothstep(distance,1.4,2.6);
  },
  route(start,end,forwardOnly=false){
   const from=closestIndex(start.x,start.z),to=closestIndex(end.x,end.z);
   const forward=(to-from+segments)%segments,backward=(from-to+segments)%segments;
   const direction=forwardOnly||forward<=backward?1:-1,distance=direction===1?forward:backward;
   const first=routePoints[from],last=routePoints[to];
   const path=pondRoute(start,first);
   for(let step=5;step<distance;step+=5)path.push(routePoints[(from+direction*step+segments)%segments]);
   if(from!==to)path.push(last);
   path.push(...pondRoute(last,end));
   return path;
  }
 };
}
