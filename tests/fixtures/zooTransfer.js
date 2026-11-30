import {markerPhoto} from './markerPhotos.js';
import {ALL_TYPES,toPaper} from '../../src/fish.js';

// Pixels on the 1000 × 640 printed drawing area, chosen inside distinct features.
// R, a blue star, and a green dot distinguish a mirrored or swapped drawing.
const marks={
 elephant:[[246,255],[499,183],[515,540]], // haunch, ear, foreleg
 rhino:[[350,248],[931,252],[520,544]], // flank, horn, foreleg
 lion:[[323,302],[535,192],[582,547]], // flank, mane, foreleg
 zebra:[[354,359],[586,160],[558,550]], // flank, mane, foreleg
 pangolin:[[535,334],[843,455],[651,564]], // scales, cheek, forefoot
 buffalo:[[270,292],[529,193],[543,541]], // flank, cape, foreleg
 eagle:[[290,228],[692,453],[445,425]], // near wing, far wing, breast
 butterfly:[[228,218],[772,218],[308,471]], // left and right forewings, left hindwing
};
export function featureMarks(g,[letter,star,dot],scale=1){
  g.save();g.translate(...letter);g.scale(scale,scale);g.strokeStyle='#e51945';g.lineWidth=8;g.lineJoin=g.lineCap='round';
  g.stroke(new Path2D('M-14 18V-18H0C21 -18 18 2 1 2H-14M0 2L16 18'));g.restore();
  g.save();g.translate(...star);g.scale(scale,scale);g.fillStyle='#194fea';g.beginPath();
  for(let i=0;i<10;i++){
   const a=i*Math.PI/5-Math.PI/2,r=i%2?10:23;
   g[i?'lineTo':'moveTo'](r*Math.cos(a),r*Math.sin(a));
  }
  g.closePath();g.fill();g.restore();
  g.fillStyle='#10ae4b';g.beginPath();g.arc(...dot,14*scale,0,2*Math.PI);g.fill();
}

export async function paintedZooPhoto(type){
 const paint=g=>featureMarks(g,marks[type]);
 const mask=document.createElement('canvas');mask.width=1000;mask.height=640;
 const ctx=mask.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,1000,640);paint(ctx);
 const photo=await markerPhoto(type,{tilted:true,turns:1,paint(g){
  if(type==='lion'){
   const d=ALL_TYPES.lion;
   for(const part of d.parts){
    g.beginPath();part.points.forEach((q,i)=>g[i?'lineTo':'moveTo'](...toPaper(q)));
    g.fillStyle=({Mane:'#b66fb6',Nose:'#1598ac'})[part.name]||d.palette[part.color];g.fill();
   }
   for(const detail of d.details){
    g.beginPath();detail.points.forEach((q,i)=>g[i?'lineTo':'moveTo'](...toPaper(q)));
    g.strokeStyle='#423943';g.lineWidth=detail.width*1000/3.3;g.stroke();
   }
   for(const e of d.eyes){
    g.beginPath();g.ellipse(...toPaper([e.x,e.y]),e.rx*1000/3.3,e.ry*1000/3.3,0,0,2*Math.PI);
    g.fillStyle='#392f39';g.fill();
   }
  }
  paint(g);
 }});
 return {photo:photo.data,mask:mask.toDataURL()};
}

export function inkChannel(data,i){
 const r=data[i],g=data[i+1],b=data[i+2];
 if(r>145&&g<85&&r>b*1.7)return 0;
 if(b>125&&b>r*1.7&&b>g*1.7)return 1;
 if(g>95&&g>r*1.7&&g>b*1.7)return 2;
 return -1;
}

export function measureMarks(actual,expected,classify=inkChannel){
 const overlap=[0,0,0],visible=[0,0,0],total=[0,0,0],found=[0,0,0];
   for(let i=0;i<actual.length;i+=4){
    const a=classify(actual,i),e=classify(expected,i);
    if(e>=0){visible[e]++;total[e]++;}
    if(a>=0){found[a]++;if(a===e)overlap[a]++;else total[a]++;}
   }
 return visible.map((pixels,i)=>({pixels,iou:total[i]?overlap[i]/total[i]:null,found:found[i],overlap:overlap[i]}));
}

export async function observeZoomInk(canvas,checkFraming=false){
 const sample=document.createElement('canvas');
 sample.width=400;sample.height=Math.round(400*canvas.height/canvas.width);
 const ctx=sample.getContext('2d',{willReadFrequently:true});
 let best=-1,image,edgePixels;
 const seen=[0,0,0];
 for(let frame=0;frame<30;frame++){
  await new Promise(requestAnimationFrame);
  ctx.drawImage(canvas,0,0,sample.width,sample.height);
  const pixels=ctx.getImageData(0,0,sample.width,sample.height).data;
  const counts=[0,0,0];
  for(let i=0;i<pixels.length;i+=4){
   const channel=inkChannel(pixels,i);
   if(channel>=0)counts[channel]++;
  }
  counts.forEach((n,i)=>seen[i]=Math.max(seen[i],n));
  const score=Math.min(...counts);
  if(score>best){
   best=score;image=canvas.toDataURL('image/png');
  }
  if(best>45)break;
 }
 if(checkFraming){
  // Measure the actual saved frame at its native resolution. The smaller
  // ink sampler can accumulate a translucent contact shadow over time.
  const saved=new Image();saved.src=image;await saved.decode();
  const w=sample.width=saved.width,h=sample.height=saved.height;
  ctx.drawImage(saved,0,0);const rgba=ctx.getImageData(0,0,w,h).data;
  const opaque=(x,y)=>Number(rgba[4*(y*w+x)+3]>180);
  edgePixels=0;
  for(let x=0;x<w;x++)edgePixels+=opaque(x,0)+opaque(x,h-1);
  for(let y=1;y<h-1;y++)edgePixels+=opaque(0,y)+opaque(w-1,y);
 }
 return {seen,image,edgePixels};
}

// Compare the actual uploaded skin to the original strokes projected through
// the independent paper UV set. Unfold the legs into their printed pose for
// registration. View the flyers from above and from the side to expose both wings and breast.
export async function compareTransferredInk(animal,reference,renderer,inspectPose){
 const THREE=await import('three');
 const img=new Image();img.src=reference;await img.decode();
 const original=new THREE.CanvasTexture(img);original.flipY=false;original.colorSpace=THREE.SRGBColorSpace;
 const {clone}=await import('three/addons/utils/SkeletonUtils.js');
 const model=clone(animal.model),scene=new THREE.Scene(),width=800,height=520;
 model.traverse(o=>{if(o.isSkinnedMesh){o.skeleton.pose();o.morphTargetInfluences?.fill(0);}});
 const target=new THREE.WebGLRenderTarget(width,height,{colorSpace:THREE.SRGBColorSpace});
 const camera=new THREE.OrthographicCamera(-1.8,1.8,1.17,-1.17,.01,20);
 const type=animal.f.type;
 const christmas=ALL_TYPES[type].habitat==='christmas';
 if(christmas){
  model.position.set(0,0,0);model.rotation.set(0,0,0);
  model.traverse(o=>{if(o.userData.joint)o.rotation.set(0,0,0);o.morphTargetInfluences?.fill(0);});
 }
 const flying=type==='butterfly'||type==='eagle'||type==='snowyowl';
 const views=flying?[[0,7,.2],[0,1,6],[0,1,-6]]:[[0,1,6]];
 const meshes=[],previous=renderer.getRenderTarget(),previousAlpha=renderer.getClearAlpha();
 model.traverse(o=>{if(o.isMesh)meshes.push(o);});
 const flat=map=>new THREE.MeshBasicMaterial({map,side:THREE.DoubleSide,toneMapped:false});
 const uploaded=flat(animal.texture),paper=flat(original);
 const paint=mat=>{
  if(mat)meshes.forEach(o=>o.material=mat);
  renderer.render(scene,camera);
  const pixels=new Uint8Array(width*height*4);
  renderer.readRenderTargetPixels(target,0,0,width,height,pixels);
  return pixels;
 };
 try{
  const channel=christmas?1:2;
  if(meshes.some(o=>o.material.map!==animal.texture||!o.geometry.attributes['uv'+channel])||animal.texture.channel!==channel)
   throw Error('A painted mesh is missing its uploaded drawing or drawing coordinates');
  scene.add(model);renderer.setRenderTarget(target);renderer.setClearAlpha(0);
  if(inspectPose)return inspectPose({THREE,model,meshes,type,scene,camera,img,width,height,paint,uploaded});
  const best=[null,null,null];
  for(const view of views){
   camera.position.set(...view);camera.lookAt(0,1,0);
   const actual=paint(uploaded),expected=paint(paper);
   measureMarks(actual,expected).forEach((mark,i)=>{
    if(!best[i]||mark.pixels>best[i].pixels)best[i]=mark;
   });
  }
  let head;
  if(type==='lion'){
   camera.position.set(6,1.34,.18);camera.lookAt(0,1.34,0);
   const actual=paint(uploaded);
   const labels=['black','red','lime','blue'].map(color=>new THREE.MeshBasicMaterial({color,toneMapped:false,side:THREE.DoubleSide}));
   try{
    for(const o of meshes){
     const id=o.name.startsWith('Paint_NosePad')?1:o.name.startsWith('Paint_Mane')?2:o.name.startsWith('Paint_Body')?3:0;
     o.material=labels[id];
    }
    const regions=paint(null);
    let nose=0,teal=0,tealNose=0,mane=0,purpleMane=0;
    for(let i=0;i<actual.length;i+=4){
     const [r,g,b]=actual.subarray(i,i+3);
     const isTeal=g>90&&b>100&&r<.48*g&&g>.7*b;
     const isPurple=r>100&&b>100&&g<.77*r&&g<.77*b;
     if(regions[i]===255){nose++;if(isTeal)tealNose++;}
     if(isTeal)teal++;
     if(regions[i+1]===255){mane++;if(isPurple)purpleMane++;}
    }
    camera.position.set(2.5,1.5,5);camera.lookAt(0,1,0);
    const sideRegions=paint(null),sideInk=paint(uploaded);
    let torso=0,fringeOnTorso=0;
    for(let i=0;i<sideInk.length;i+=4){
     if(sideRegions[i+2]!==255)continue;
     torso++;
     const [r,g,b]=sideInk.subarray(i,i+3);
     if(r>100&&b>100&&g<.77*r&&g<.77*b)fringeOnTorso++;
    }
    head={noseCoverage:tealNose/nose,nosePrecision:tealNose/teal,maneCoverage:purpleMane/mane,
     maneOnTorso:fringeOnTorso/torso};
   }finally{labels.forEach(m=>m.dispose());}
  }
  return {marks:best,head};
 }finally{
  model.traverse(o=>{if(o.isSkinnedMesh)o.skeleton.dispose();});
  renderer.setClearAlpha(previousAlpha);renderer.setRenderTarget(previous);target.dispose();original.dispose();uploaded.dispose();paper.dispose();
 }
}
