import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {demoCanvas} from './artCatalogue.js';

export const oceanModelUrl=name=>`/models/${name}.glb?v=4`;
async function imageCanvas(fish){
 if(!fish.artwork)return demoCanvas(fish.type,fish.palette||0,fish.name);
 const image=new Image();image.src=fish.artwork;await image.decode();
 if(fish.templateLines===false)return image;
 const {cleanTemplateTexture}=await import('./textureCleanup.js');
 return cleanTemplateTexture(image,fish.type,fish.legacyModel);
}

const isAnimatedPart=name=>name.startsWith('Paint_Tail_')||name.startsWith('Paint_Tentacle_')||name.startsWith('Paint_Pectoral_');

function prepareOceanModel(scene){
 scene.updateMatrixWorld(true);
 const groups=[];
 scene.traverse(o=>{if(o.name.startsWith('Fish_'))groups.push(o);});
 for(const model of groups){
  const rigidPaint=[];
  for(const o of model.children){
   if(!o.isMesh||o.children.length||isAnimatedPart(o.name))continue;
   if(o.name.startsWith('Paint_')||o.name.startsWith('Mouth_'))rigidPaint.push(o);
  }
  if(rigidPaint.length<2)continue;
  const inverse=model.matrixWorld.clone().invert(),rel=new THREE.Matrix4();
  const allIndexed=rigidPaint.every(p=>!!p.geometry.index);
  const pieces=rigidPaint.map(p=>{
   const g=allIndexed?p.geometry.clone():(p.geometry.index?p.geometry.toNonIndexed():p.geometry.clone());
   return g.applyMatrix4(rel.multiplyMatrices(inverse,p.matrixWorld));
  });
  const merged=mergeGeometries(pieces);pieces.forEach(g=>g.dispose());
  if(!merged)continue;
  const body=rigidPaint.find(p=>p.name.startsWith('Paint_Body_'))||rigidPaint[0];
  const batch=new THREE.Mesh(merged,body.material);
  batch.name=body.name;
  for(const o of rigidPaint){o.removeFromParent();o.geometry.dispose();}
  model.add(batch);
 }
}

export function disposeOceanDrawing(f){
 f.group?.removeFromParent();
 f.texture?.dispose();
 f.materials?.forEach(m=>m.dispose());
 f.modelAsset?.release();
}

export async function loadOceanDrawing(f,retainModel,anisotropy,isCurrent){
  const modelAsset=retainModel(oceanModelUrl(f.legacyModel?`legacy-${f.legacyModel}`:f.type),prepareOceanModel);
  let texture;const materials=[];
  try{
   const [sourceScene,img]=await Promise.all([modelAsset.model,imageCanvas(f)]);
   if(!isCurrent()){modelAsset.release();return null;}
   const source=sourceScene.getObjectByName(`Fish_${f.legacyModel||f.type}`);
   if(!source)throw new Error('A fish model could not be loaded.');
   const model=source.clone(true);model.position.set(0,0,0);
   texture=new THREE.CanvasTexture(img);texture.flipY=false;texture.colorSpace=THREE.SRGBColorSpace;
   texture.anisotropy=Math.min(8,anisotropy);
   const dolphin=f.type==='dolphin';
   let tail;const tentacles=[],pectoral=[],swimUniforms=[];
   function paintMaterial(originX){
    const mat=new THREE.MeshStandardMaterial({map:texture,color:'white',roughness:.9,metalness:0,emissiveMap:texture,emissive:'#ffffff',emissiveIntensity:.16,side:THREE.DoubleSide});
    const clock={value:0},amplitude={value:0},origin={value:originX};swimUniforms.push({clock,amplitude});
    mat.onBeforeCompile=shader=>{shader.uniforms.swimClock=clock;shader.uniforms.swimAmplitude=amplitude;shader.uniforms.swimOrigin=origin;shader.vertexShader='uniform float swimClock;uniform float swimAmplitude;uniform float swimOrigin;\n'+shader.vertexShader;shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>\nfloat bodyX=position.x+swimOrigin;float tailWeight=1.-smoothstep(-1.5,.65,bodyX);float bend=sin(swimClock-bodyX*3.1)*swimAmplitude*tailWeight*tailWeight;transformed.${dolphin?'y':'z'}+=bend;`);};
    mat.customProgramCacheKey=()=>dolphin?'dolphin-bend':'fish-bend';
    materials.push(mat);return mat;
   }
   model.traverse(o=>{
    if(!o.isMesh)return;
    o.userData.fishId=f.id;
    if(o.name.startsWith('Paint_')||o.name.startsWith('Mouth_'))o.material=paintMaterial(o.position.x);
    if(o.name.startsWith('Paint_Tail_'))tail=o;
    if(o.name.startsWith('Paint_Tentacle_'))tentacles.push(o);
    if(o.name.startsWith('Paint_Pectoral_'))pectoral.push(o);
   });
   model.updateMatrixWorld(true);const bounds=new THREE.Box3().setFromObject(model),collision={center:bounds.getCenter(new THREE.Vector3()),half:bounds.getSize(new THREE.Vector3()).multiplyScalar(.5).addScalar(.09)};
   return {modelAsset,model,collision,tail,tentacles,pectoral,swimUniforms,texture,materials};
  }catch(error){texture?.dispose();materials.forEach(m=>m.dispose());modelAsset.release();throw error;}
}

export function poseOceanDrawing(f,time,phase){
 const isDolphin=f.fish.type==='dolphin',isJelly=f.fish.type==='jellyfish';
   const beat=f.strokeTime*(isDolphin?3.0:f.fish.type==='puffer'?5.2:4.0)+phase;
   f.swimUniforms.forEach(u=>{u.clock.value=beat;u.amplitude.value=isJelly?0:(isDolphin?.06:.065);});
   if(f.tail){if(isDolphin){f.tail.rotation.z=Math.sin(beat+3.6)*.13;f.tail.rotation.y=0;}else f.tail.rotation.y=Math.sin(beat+3.0)*.18;}
   f.pectoral.forEach((o,i)=>{o.rotation.x=Math.sin(beat*.65+i*Math.PI)*.055;o.rotation.y=Math.sin(beat*.5+i)*.025;});
   f.tentacles.forEach((o,i)=>{o.rotation.z=Math.sin(time*1.1+i)*.02;o.rotation.x=Math.sin(time*.7+i)*.04;});
}
