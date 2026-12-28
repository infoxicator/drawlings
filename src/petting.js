import {sceneSprites} from './sceneSprites.js';
import * as THREE from 'three';

export const PET_DURATION=3.6;
let heartCanvas;
function getHeartCanvas(){
 if(heartCanvas)return heartCanvas;
 const canvas=document.createElement('canvas');canvas.width=canvas.height=96;
 const ctx=canvas.getContext('2d');ctx.beginPath();ctx.moveTo(48,84);
 ctx.bezierCurveTo(37,73,7,51,8,28);ctx.bezierCurveTo(9,4,38,2,48,23);
 ctx.bezierCurveTo(58,2,87,4,88,28);ctx.bezierCurveTo(89,51,59,73,48,84);ctx.closePath();
 const fill=ctx.createLinearGradient(0,10,0,84);fill.addColorStop(0,'#ffadd0');fill.addColorStop(1,'#f04f89');ctx.fillStyle=fill;ctx.fill();ctx.strokeStyle='#bd376a';ctx.lineWidth=3;ctx.stroke();
 ctx.strokeStyle='white';ctx.lineWidth=5;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(20,31);ctx.quadraticCurveTo(22,17,34,19);ctx.stroke();
 heartCanvas=canvas;return canvas;
}
const _offset=new THREE.Vector3();
export function createPetting(scene,fish,random){
 const texture=new THREE.CanvasTexture(getHeartCanvas()),group=new THREE.Group();scene.add(group);
 const quads=sceneSprites();
 const hearts=Array.from({length:34},(_,i)=>{
  const sprite=quads.create(new THREE.SpriteMaterial({map:texture,transparent:true,depthWrite:false,fog:false}));sprite.visible=false;group.add(sprite);
  return {sprite,delay:i/34*1.9,origin:null,x:(random()-.5)*1.5,z:(random()-.5)*.8,rise:1.1+random()*.8,size:.19+random()*.22,phase:random()*Math.PI*2};
 });
 let disposed=false;
 return {group,hearts,
  update(age,currentFish=fish){
   for(const h of hearts){
    const life=age-h.delay;
    h.sprite.visible=life>=0&&life<1.7;
    if(!h.sprite.visible)continue;
    if(!h.origin)h.origin=currentFish.group.position.clone().add(_offset.set(h.x*.3,.3,h.z*.3));
    const scale=Math.min(1,currentFish.group.scale.x);
    h.sprite.position.copy(h.origin).add(_offset.set((h.x*life+Math.sin(life*3+h.phase)*.15)*scale,life*h.rise*scale,h.z*life*scale+.3));
    h.sprite.scale.setScalar(h.size*scale*Math.min(1,life/.12)*(1+Math.sin(life*4)*.12));
    h.sprite.material.opacity=1-THREE.MathUtils.smoothstep(life,.9,1.7);h.sprite.material.rotation=Math.sin(life*3+h.phase)*.2;
   }
  },
  dispose(){if(disposed)return;disposed=true;scene.remove(group);quads.dispose();hearts.forEach(h=>h.sprite.material.dispose());texture.dispose();}
 };
}
