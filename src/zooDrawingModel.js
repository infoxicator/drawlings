import * as THREE from 'three';
import {clone as cloneRig} from 'three/addons/utils/SkeletonUtils.js';
import {colourZooPanels} from './zooDrawing.js';
import {cleanTemplateTexture} from './textureCleanup.js';
import {createLandRig,rigLegacyLegs} from './zooRig.js';

export const zooModelUrl=name=>{
 const revision=name.includes('/')||name==='zoo-habitat'?'zoo-walking-joints-7':'zoo-contours-12';
 return `/models/${name}.glb?v=${revision}`;
};
const colours={zebra:'#eee9db',lion:'#e4ae54',pangolin:'#a37a50',elephant:'#a7b5b1',buffalo:'#716553',rhino:'#a7a89a',butterfly:'#e69ac7',eagle:'#668dca'};

// The loader gives every mesh its own copy of the animal's skeleton, and Three
// uploads each copy's bones every frame. One shared copy poses them the same way.
export function shareSkeletons(model){
 const shared=[];
 model.traverse(mesh=>{
  if(!mesh.isSkinnedMesh)return;
  const {bones,boneInverses}=mesh.skeleton;
  const match=shared.find(s=>s.bones.length===bones.length&&s.bones.every((bone,i)=>bone===bones[i])&&
   s.boneInverses.every((inverse,i)=>inverse.equals(boneInverses[i])));
  if(match)mesh.skeleton=match;else shared.push(mesh.skeleton);
 });
 return model;
}

export function disposeZooDrawing(a){
 a.group?.removeFromParent();
 a.materials.forEach(material=>material.dispose());a.texture?.dispose();
 a.model?.traverse(object=>{if(object.isSkinnedMesh)object.skeleton.dispose();if(object.userData.generatedLeg)object.geometry.dispose();});
 a.modelAsset.release();
}

export async function loadZooDrawing(f,retainModel,isCurrent,{prepare,receiveShadow=false}={}){
 const legacy=!!f.artwork&&(f.modelVersion??1)===1;
 const previousSheet=f.artwork&&f.modelVersion===2&&['buffalo','lion'].includes(f.type);
 const name=legacy?`zoo-v1/${f.type}`:previousSheet?`zoo-v2/${f.type}`:f.type;
 const modelAsset=retainModel(zooModelUrl(name),prepare);
 const a={f,modelAsset,materials:[]};
 try{
  const source=await modelAsset.model;
  if(!isCurrent()){modelAsset.release();return null;}
  if(f.artwork){
   const img=new Image();img.src=f.artwork;await img.decode();
   if(!isCurrent()){modelAsset.release();return null;}
   const layout=source.getObjectByName('Animal_'+f.type)?.userData.drawingPanels;
   const sheet=layout?colourZooPanels(img,f.type,JSON.parse(layout)):
    legacy&&f.templateLines!==false?cleanTemplateTexture(img,f.type,'zoo-v1'):img;
   a.texture=new THREE.CanvasTexture(sheet);const texture=a.texture;texture.channel=layout?2:legacy?0:1;
   texture.flipY=false;texture.colorSpace=THREE.SRGBColorSpace;
  }
  const model=a.model=legacy?source.clone(true):shareSkeletons(cloneRig(source)),legs=[],wings=[],wrists=[];let head,tail,trunk;
  model.traverse(o=>{
   if(o.name.startsWith('LookHead'))head=o;
   if(o.name.startsWith('TrunkTip'))trunk=o;
   if(o.name.startsWith('TailBase'))tail=o;
   if(o.name.startsWith('FlightWrist_'))wrists.push(o);
   if(o.name.startsWith('Wing_'))wings.push(o);
   if(legacy&&o.isMesh&&o.name.startsWith('Leg'))legs.push(o);
   if(!o.isMesh)return;
   o.receiveShadow=receiveShadow;o.userData.animalId=f.id;
   const painted=o.name.startsWith('Paint_')||o.name.startsWith('Mapped_')||legacy&&o.name.startsWith('Leg');
   if(painted&&(a.texture||legacy)){
    const material=o.material.clone();a.materials.push(material);o.material=material;
    if(a.texture){material.color.set('white');material.map=a.texture;}else material.color.set(colours[f.type]);
   }
  });
  const fly=['eagle','butterfly'].includes(f.type);
  if(legacy&&!fly)rigLegacyLegs(model,f.type,legs);
  const rig=fly?null:createLandRig(model,f.type);
  return Object.assign(a,{rig,fly,wings,wrists,head,tail,trunk,legacy});
 }catch(error){disposeZooDrawing(a);throw error;}
}

export function poseZooWings(a,pose,type){
 for(const wing of a.wings){
  const sign=wing.userData.flapSide||1;
  if(a.legacy)wing.rotation.y=sign*pose.shoulder;
  else{
   wing.rotation.x=-sign*pose.shoulder;
   if(type==='butterfly'&&wing.name.includes('Lower'))wing.rotation.x*=.90;
  }
 }
 for(const wrist of a.wrists){
  const sign=wrist.userData.flapSide;
  wrist.rotation.x=-sign*pose.wrist;wrist.rotation.y=-sign*pose.sweep;
 }
}
