import * as THREE from 'three';
import {courseHeight} from './safariCourse.js';

function grassGeometry(){
 const vertices=[],colors=[];
 for(let i=0;i<7;i++){
  const angle=i*2.399,x=Math.cos(angle),z=Math.sin(angle);
  vertices.push(x*.17-z*.075,0,z*.17+x*.075,x*.17+z*.075,0,z*.17-x*.075,x*.57,.65+(i%3)*.15,z*.57);
  colors.push(.64,.65,.54,.67,.65,.55,1.1,1.08,.88);
 }
 const geometry=new THREE.BufferGeometry();
 geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
 geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
 geometry.computeVertexNormals();
 return geometry;
}

function crownGeometry(){
 const geometry=new THREE.IcosahedronGeometry(1,2),vertices=geometry.attributes.position;
 const colors=[];
 for(let i=0;i<vertices.count;i++){
  const x=vertices.getX(i),y=vertices.getY(i),z=vertices.getZ(i);
  const scallop=Math.sin(x*7+z*4)*Math.cos(z*6+y*4);
  const radius=1+scallop*.092,light=.85+y*.20+scallop*.105;
  vertices.setXYZ(i,x*radius,y*radius,z*radius);
  colors.push(light,light,light*.91);
 }
 geometry.computeVertexNormals();
 geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
 return geometry;
}

export function safariLandscape(road,zones){
 const group=new THREE.Group();
 group.name='Safari woodland and meadow';
 let seed=8109;
 const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 const point=new THREE.Vector3(),pose=new THREE.Object3D(),tint=new THREE.Color();
 const make=(name,geometry,count,options={})=>{
  const batch=new THREE.InstancedMesh(geometry,new THREE.MeshStandardMaterial({roughness:1,...options}),count);
  batch.name=name;batch.count=0;group.add(batch);return batch;
 };
 const bark=make('Safari tree trunks',new THREE.CylinderGeometry(.55,1,1,7),400);
 const leaves=make('Safari tree crowns',crownGeometry(),560,{vertexColors:true});
 bark.castShadow=leaves.castShadow=true;
 const stones=make('Safari stones',new THREE.DodecahedronGeometry(1),80);
 const grass=make('Safari grass',grassGeometry(),1300,{side:THREE.DoubleSide,vertexColors:true});
 const hills=make('Safari distant hills',new THREE.IcosahedronGeometry(1,2),24);
 function place(batch,x,y,z,sx,sy,sz,color,yaw=0,lean=0){
  pose.position.set(x,y,z);pose.scale.set(sx,sy,sz);pose.rotation.set(0,yaw,lean);
  pose.updateMatrix();const i=batch.count++;
  batch.setMatrixAt(i,pose.matrix);batch.setColorAt(i,tint.set(color).multiplyScalar(.82+random()*.27));
 }
 function tree(x,z,size,birch){
  const y=courseHeight(x,z),height=3.4*size;
  const trunk=birch?'#a99a7e':'#66543b',canopy=birch?'#839553':'#617747';
  place(bark,x,y+height*.43,z,.23*size,height*.86,.22*size,trunk);
  for(let i=0;i<3;i++){
   const angle=random()*Math.PI*2,sideX=Math.cos(angle),sideZ=Math.sin(angle);
   place(bark,x+sideX*.55*size,y+height*.72,z+sideZ*.55*size,.125*size,height*.50,.125*size,trunk,-angle,.58);
   place(leaves,x+sideX*1.43*size,y+height*(.84+i*.055),z+sideZ*1.43*size,1.7*size,(birch?1.2:.85)*size,1.58*size,canopy,angle);
  }
  place(leaves,x,y+height,z,1.9*size,(birch?1.36:.94)*size,1.95*size,canopy);
 }
 for(let i=0;i<110;i++){
  const progress=(i+random())/110,side=i%2?1:-1;
  road.roadside(point,progress,side*(9+random()*16));
  const {x,z}=point;
  if(road.roadFrame(point).distance<6.5)continue;
  if(zones.some(zone=>Math.hypot(x-zone.x,z-zone.z)<8))continue;
  if(Math.hypot((x-road.lake.x)/road.lake.width,(z-road.lake.z)/road.lake.depth)<1.2)continue;
  if(i%2===0||progress>.51)tree(x,z,.74+random()*.64,progress>.54&&progress<.72);
  else{
   const size=.3+random()*.51;
   place(stones,x,point.y+size*.23,z,size*1.4,size*.67,size,'#a39d83',random()*6.28);
  }
 }
 for(let i=0;i<1300;i++){
  const side=i%2?1:-1;
  road.roadside(point,random(),side*(3.45+random()**2*14));
  const {x,z}=point;
  if(road.roadFrame(point).distance<3.35)continue;
  if(Math.hypot((x-road.lake.x)/road.lake.width,(z-road.lake.z)/road.lake.depth)<1.02)continue;
  const size=.34+random()*.63;
  place(grass,x,point.y-.012,z,size,size*.73,size,i%4===0?'#a2a45b':'#7b8d4d',random()*6.28);
 }
 for(let i=0;i<24;i++){
  const angle=(i+.35)*Math.PI*2/24;
  const x=Math.cos(angle)*(72+random()*18),z=Math.sin(angle)*(52+random()*14);
  const y=courseHeight(x,z),radius=10+random()*15;
  place(hills,x,y-.8,z,radius,2.4+random()*5,radius*.76,'#9eaf82');
 }
 return group;
}
