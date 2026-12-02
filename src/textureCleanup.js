import LEGACY_ZOO from './zoo-legacy-definitions.json' with {type:'json'};
import {ALL_TYPES as TYPES,bodyOutline,toPaper} from './artCatalogue.js';

const WIDTH=1000,HEIGHT=640,masks=new Map();
function path(ctx,points){
 ctx.beginPath();points.forEach((p,i)=>{const [x,y]=toPaper(p);i?ctx.lineTo(x,y):ctx.moveTo(x,y);});ctx.closePath();
}
function contourMasks(type,legacyModel){
 const key=legacyModel?`legacy-${legacyModel}`:type;
 if(masks.has(key))return masks.get(key);
 const stencil=document.createElement('canvas');stencil.width=WIDTH;stencil.height=HEIGHT;
 const ctx=stencil.getContext('2d',{willReadFrequently:true});let t=legacyModel==='zoo-v1'?LEGACY_ZOO[type]:TYPES[type];
 // The original reef sheets used the unflipped silhouette; angelfish also had
 // a slightly narrower body and tail. Keep their saved artwork compatible.
 if(legacyModel==='angel'||legacyModel==='tropical'){
  const angel=legacyModel==='angel',reef=TYPES.tropical;
  t={...reef,outline:reef.outline.map(([x,y])=>[x*(angel?.9:1),-y*(angel?1.04:1)]),
   fins:reef.fins.map((fin,i)=>fin.map(([x,y])=>[x*(angel&&i===0?.94:1),-y])),
   eye:angel?[.58,.42,.17]:[.64,.40,.165],
   mouth:angel?{x:.923,y:.536,projection:.032}:{...reef.mouth,y:-reef.mouth.y}};
 }
 const shapes=[...t.fins.map((points,i)=>({points,id:i+2})).filter((_,i)=>i!==t.pectoralIndex),{points:t.outline||bodyOutline(type),id:1},...(t.pectoralIndex===undefined?[]:[{points:t.fins[t.pectoralIndex],id:t.pectoralIndex+2}])];
 ctx.fillStyle='black';ctx.fillRect(0,0,WIDTH,HEIGHT);
 for(const {points} of shapes){path(ctx,points);ctx.fillStyle='black';ctx.fill();ctx.strokeStyle='white';ctx.lineWidth=9;ctx.lineJoin='round';ctx.stroke();}
 // Facial ink is intentional; exclude eyes and smiles from the cleanup band.
 ctx.fillStyle='black';ctx.strokeStyle='black';ctx.lineWidth=7;ctx.lineCap='round';
 if(type==='jellyfish'){
  for(const x of [-.22,.22]){const [px,py]=toPaper([x,.4]);ctx.beginPath();ctx.ellipse(px,py,21,26,0,0,Math.PI*2);ctx.fill();}
 }else{
  const [x,y]=toPaper(t.eye),radius=t.eye[2]*1000/3.3+4;ctx.beginPath();ctx.ellipse(x,y,radius,radius,0,0,Math.PI*2);ctx.fill();
  if(type==='dolphin'){
   ctx.beginPath();ctx.moveTo(...toPaper([1.47,-.12]));ctx.quadraticCurveTo(...toPaper([1.12,-.18]),...toPaper([.95,-.07]));ctx.stroke();
  }else if(t.mouth){
   const m=t.mouth;ctx.beginPath();ctx.moveTo(...toPaper([m.x+m.projection,m.y]));ctx.quadraticCurveTo(...toPaper([m.x-.11,m.y-.02]),...toPaper([m.x-.20,m.y+.008]));ctx.stroke();
  }
 }
 const rgbaBand=ctx.getImageData(0,0,WIDTH,HEIGHT).data,band=new Uint8Array(WIDTH*HEIGHT);
 for(let p=0;p<band.length;p++)band[p]=rgbaBand[p*4];
 ctx.clearRect(0,0,WIDTH,HEIGHT);
 for(const {points,id} of shapes){path(ctx,points);ctx.fillStyle=`rgb(${id},0,0)`;ctx.fill();}
 const rgbaRegions=ctx.getImageData(0,0,WIDTH,HEIGHT).data,regions=new Uint8Array(WIDTH*HEIGHT);
 for(let p=0;p<regions.length;p++)regions[p]=rgbaRegions[p*4+3]>=250?rgbaRegions[p*4]:0;
 const result={band,regions};masks.set(key,result);return result;
}
function templateInk(r,g,b){
 const max=Math.max(r,g,b),min=Math.min(r,g,b),chroma=max-min;
 // Printed charcoal (and its grey antialiasing), never saturated pencil colours.
 return max<225&&(chroma<=8||(chroma<=32&&g>=r&&b>=g&&g-r>=(b-g)*1.3));
}

// Clean a render-only copy. Saved drawings and downloadable originals stay intact.
export function cleanTemplateTexture(image,type,legacyModel){
 const canvas=document.createElement('canvas');canvas.width=WIDTH;canvas.height=HEIGHT;
 const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0,WIDTH,HEIGHT);
 const data=ctx.getImageData(0,0,WIDTH,HEIGHT),original=data.data.slice(),{band,regions}=contourMasks(type,legacyModel),remove=new Uint8Array(WIDTH*HEIGHT);
 const pixels=[];let bandPixels=0;
 for(let p=0;p<remove.length;p++){
  const i=p*4;
  if(band[p]>16)bandPixels++;
  if(band[p]>16&&templateInk(original[i],original[i+1],original[i+2])){remove[p]=1;pixels.push(p);}
 }
 // An artwork-only image has no continuous printed contour to remove.
 if(pixels.length<bandPixels*.025)return canvas;
 for(const p of pixels){
  const x=p%WIDTH,y=Math.floor(p/WIDTH),i=p*4;let label=regions[p],sum=[0,0,0],weight=0;
  // Extend the nearest interior colour out across the ink, rather than sampling
  // the white paper outside the fish and introducing another visible seam.
  for(let radius=1;radius<=14;radius++){
   for(const [dx,dy] of [[0,-radius],[radius,0],[0,radius],[-radius,0],[-radius,-radius],[radius,-radius],[radius,radius],[-radius,radius]]){
    const xx=x+dx,yy=y+dy;if(xx<0||yy<0||xx>=WIDTH||yy>=HEIGHT)continue;
    const q=yy*WIDTH+xx,j=q*4;
    if(remove[q]||!regions[q]||(label&&regions[q]!==label))continue;
    if(!label)label=regions[q];
    const w=1/(dx*dx+dy*dy);for(let ch=0;ch<3;ch++)sum[ch]+=original[j+ch]*w;weight+=w;
   }
   if(weight)break;
  }
  if(!weight){
   // Very sharp tips can have no fully covered pixels with the same region ID.
   for(let radius=1;radius<=24&&!weight;radius++)for(const [dx,dy] of [[0,-radius],[radius,0],[0,radius],[-radius,0],[-radius,-radius],[radius,-radius],[radius,radius],[-radius,radius]]){
    const xx=x+dx,yy=y+dy;if(xx<0||yy<0||xx>=WIDTH||yy>=HEIGHT)continue;
    const q=yy*WIDTH+xx,j=q*4;if(remove[q]||!regions[q]||templateInk(original[j],original[j+1],original[j+2]))continue;
    for(let ch=0;ch<3;ch++)sum[ch]+=original[j+ch];weight++;
   }
  }
  if(weight)for(let ch=0;ch<3;ch++)data.data[i+ch]=Math.round(sum[ch]/weight);
 }
 ctx.putImageData(data,0,0);return canvas;
}
