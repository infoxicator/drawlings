import * as T from 'three';
import {clone as cloneRig} from 'three/addons/utils/SkeletonUtils.js';
import {ALL_TYPES} from './artCatalogue.js';

export function disposeChristmasDrawing(a){
 a.model?.traverse(object=>{if(object.isSkinnedMesh)object.skeleton.dispose();});
 a.group.removeFromParent();a.texture?.dispose();a.material?.dispose();a.asset.release();
}
export async function loadChristmasDrawing(f,retain,anisotropy,isCurrent){
 const asset=retain('/models/'+f.type+'.glb'),group=new T.Group(),a={f,asset,group,joints:[],bodies:[],happy:-100};

 try{
  const source=await asset.model;
  if(!isCurrent()){asset.release();return null;}
  const model=a.model=cloneRig(source);group.add(model);
  if(f.artwork){
   const img=new Image();img.src=f.artwork;await img.decode();
   if(!isCurrent()){disposeChristmasDrawing(a);return null;}
   const layout=JSON.parse(model.getObjectByName('Animal_'+f.type).userData.drawingPanels);
   const {christmasCoat}=await import('./christmasScan.js');
   const coat=await christmasCoat(img,f.type,layout,ALL_TYPES[f.type]);
   if(!isCurrent()){disposeChristmasDrawing(a);return null;}
   a.texture=new T.CanvasTexture(coat);a.texture.channel=1;
   // Preserve single-stroke writing across the broad mirrored flanks.
   // Flight wings and their steep underside still need trilinear filtering.
   if(f.type==='polarbear'||f.type==='reindeer')a.texture.minFilter=T.LinearMipmapNearestFilter;
   a.texture.anisotropy=Math.min(8,anisotropy);
   a.texture.flipY=false;a.texture.colorSpace=T.SRGBColorSpace;
   a.material=new T.MeshStandardMaterial({map:a.texture,roughness:.78});
  }
  model.traverse(o=>{if(o.userData.joint)a.joints.push(o);if(o.isMesh){o.userData.friend=f.id;if(a.material)o.material=a.material;if(o.morphTargetDictionary?.['Stride A']!==undefined)a.bodies.push(o);}});
  return a;
 }catch(error){disposeChristmasDrawing(a);throw error;}
}
