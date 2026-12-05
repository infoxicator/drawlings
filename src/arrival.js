import {sceneSprites} from './sceneSprites.js';
import * as THREE from 'three';

export const CHARGE_TIME=3.5,EFFECT_TIME=6.3,SPRINT_TIME=8;
export const REVEAL_TIME=EFFECT_TIME;

function paintedTexture(paint){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=128;
 paint(canvas.getContext('2d'));return new THREE.CanvasTexture(canvas);
}

export function createArrival(scene,position,random){
 const group=new THREE.Group();group.name='Hatching cloud';group.position.copy(position);scene.add(group);
 const flash=new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.ShaderMaterial({
  uniforms:{progress:{value:0},clock:{value:0}},transparent:true,depthWrite:false,depthTest:false,
  vertexShader:'varying vec2 uvFlash;void main(){uvFlash=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`varying vec2 uvFlash;uniform float progress;uniform float clock;
   void main(){vec2 p=(uvFlash-.5)*2.;float d=length(p);float angle=atan(p.y,p.x);
    float ring=exp(-pow((d-.65)/.045,2.));float halo=exp(-pow((d-.65)/.2,2.))*.24;
    float core=exp(-d*d*14.)*progress;float rays=pow(max(0.,cos(angle*10.+clock*1.8)),18.)*smoothstep(.9,.3,d)*smoothstep(.15,.4,d)*.18;
    float a=(ring+halo+core+rays)*(.35+.65*progress)*(.9+.1*sin(clock*5.));gl_FragColor=vec4(.84+.16*progress,.96,1.,a);
   }`
 }));flash.name='Hatching flash';flash.renderOrder=10;group.add(flash);
 const bubbleTexture=paintedTexture(ctx=>{
  const glow=ctx.createRadialGradient(64,64,4,64,64,60);
  glow.addColorStop(0,'rgba(255,255,255,.8)');glow.addColorStop(.68,'rgba(220,248,255,.3)');glow.addColorStop(.82,'rgba(255,255,255,1)');glow.addColorStop(1,'rgba(255,255,255,0)');
  ctx.fillStyle=glow;ctx.fillRect(0,0,128,128);ctx.fillStyle='white';ctx.beginPath();ctx.ellipse(45,37,10,5,-.7,0,Math.PI*2);ctx.fill();
 });
 const puffTexture=paintedTexture(ctx=>{
  ctx.beginPath();
  ctx.moveTo(23,94);
  ctx.bezierCurveTo(5,93,3,72,16,62);
  ctx.bezierCurveTo(5,42,22,26,40,33);
  ctx.bezierCurveTo(44,9,76,8,86,32);
  ctx.bezierCurveTo(108,24,124,43,113,61);
  ctx.bezierCurveTo(132,73,122,99,103,98);
  ctx.bezierCurveTo(92,118,70,116,59,104);
  ctx.bezierCurveTo(41,117,23,111,23,94);
  ctx.closePath();const fill=ctx.createLinearGradient(0,20,0,110);fill.addColorStop(0,'#ffffff');fill.addColorStop(.65,'#f6fdff');fill.addColorStop(1,'#c7eaf5');
  ctx.fillStyle=fill;ctx.fill();ctx.strokeStyle='#a4d6e8';ctx.lineWidth=3;ctx.stroke();
  ctx.strokeStyle='rgba(255,255,255,.95)';ctx.lineWidth=5;ctx.lineCap='round';ctx.beginPath();ctx.arc(60,61,32,3.5,4.9);ctx.stroke();
 });
 const quads=sceneSprites();
 function sprite(texture){const s=quads.create(new THREE.SpriteMaterial({map:texture,color:'white',transparent:true,depthWrite:false,fog:false}));group.add(s);return s;}
 const sparks=Array.from({length:24},(_,i)=>({sprite:sprite(bubbleTexture),angle:i*2.399,radius:2.4+random()*1.4,offset:random(),size:.09+random()*.15}));
 const puffs=Array.from({length:13},(_,i)=>({sprite:sprite(puffTexture),angle:i*2.399,radius:i?1+random()*1.1:0,size:1.3+random()*.7}));
 const bubbles=Array.from({length:48},(_,i)=>{
  const angle=i*2.399,vertical=(i+.5)/48*2-1,radial=Math.sqrt(1-vertical**2);
  return {sprite:sprite(puffTexture),direction:new THREE.Vector3(Math.cos(angle)*radial,vertical,Math.sin(angle)*radial*.55),speed:3.2+random()*2.5,size:.4+random()*.55};
 });
 let disposed=false;
 return {group,flash,bubbles,puffs,sparks,
  update(age,camera,scale){
   group.scale.setScalar(scale);flash.quaternion.copy(camera.quaternion);
   const progress=THREE.MathUtils.clamp(age/CHARGE_TIME,0,1),ease=1-(1-progress)**2;
   flash.material.uniforms.progress.value=progress;flash.material.uniforms.clock.value=age;
   flash.scale.setScalar(6.5-4.8*ease);flash.visible=age<CHARGE_TIME;
   const burst=age-CHARGE_TIME;
   for(const s of sparks){
    s.sprite.visible=age<CHARGE_TIME;
    const phase=(age*.55+s.offset)%1,radius=s.radius*(1-phase)+.12,angle=s.angle+age*.9;
    s.sprite.position.set(Math.cos(angle)*radius,Math.sin(angle)*radius,0);
    s.sprite.scale.setScalar(s.size*(.7+progress));s.sprite.material.opacity=Math.sin(phase*Math.PI)*(.45+.55*progress);
   }
   for(const p of puffs){
    p.sprite.visible=burst>=0&&burst<2.1;
    const grow=THREE.MathUtils.clamp(Math.max(0,burst)/.26,0,1),spread=1-Math.exp(-Math.max(0,burst)*2.4);
    p.sprite.position.set(Math.cos(p.angle)*p.radius*spread,Math.sin(p.angle)*p.radius*spread+Math.max(0,burst)*.25,.2);
    p.sprite.scale.setScalar(p.size*grow*(1+.5*spread));
    p.sprite.material.opacity=(1-THREE.MathUtils.smoothstep(burst,.48,1.9))*.96;
    p.sprite.material.rotation=Math.sin(burst*2+p.angle)*.08;
   }
   for(const b of bubbles){
    b.sprite.visible=burst>=0&&age<EFFECT_TIME;
    const travel=1-Math.exp(-Math.max(0,burst)*1.3);
    b.sprite.position.copy(b.direction).multiplyScalar(travel*b.speed);b.sprite.position.y+=Math.max(0,burst)**2*.2;
    b.sprite.scale.setScalar(b.size*(.5+travel));b.sprite.material.opacity=1-THREE.MathUtils.smoothstep(burst,1,2.8);
   }
  },
  dispose(){if(disposed)return;disposed=true;scene.remove(group);quads.dispose();flash.geometry.dispose();flash.material.dispose();[...bubbles,...puffs,...sparks].forEach(b=>b.sprite.material.dispose());[bubbleTexture,puffTexture].forEach(t=>t.dispose());}
 };
}
