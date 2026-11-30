// The sheet shows only the visible side of each overlapping part. Give each
// part its own copy of that ink so turning the animal cannot reveal its neighbour.
import {scanCanvas} from './scanCanvas.js';
import {ALL_TYPES} from './artCatalogue.js';

const width=1000,height=640;
const masks=new Map();

function paperMask(type,definition){
 if(masks.has(type))return masks.get(type);
 const parts=definition.parts.filter(p=>!p.clipTo&&!p.name.startsWith('Scale_')&&!p.name.startsWith('Pattern_'));
 const labels=new Uint8Array(width*height),ids=new Map();
 for(const [index,part] of parts.entries()){
  const id=index+1;ids.set(part.name,id);
  const edges=Array.from({length:height},()=>[]);
  const points=part.points.map(([x,y])=>[500+x*1000/3.3,320-y*1000/3.3]);
  for(let i=0;i<points.length;i++){
   let a=points[i],b=points[(i+1)%points.length];if(a[1]>b[1])[a,b]=[b,a];
   for(let y=Math.max(0,Math.ceil(a[1]-.5));y<Math.min(height,Math.ceil(b[1]-.5));y++)
    edges[y].push(a[0]+(b[0]-a[0])*(y+.5-a[1])/(b[1]-a[1]));
  }
  for(let y=0;y<height;y++){
   const row=edges[y].sort((a,b)=>a-b);
   for(let i=0;i+1<row.length;i+=2)
    labels.fill(id,y*width+Math.max(0,Math.ceil(row[i]-.5)),y*width+Math.min(width,Math.ceil(row[i+1]-.5)));
  }
 }
 const result={labels,ids};masks.set(type,result);return result;
}

// Push valid interior colours into progressively coarser images, then interpolate
// back into the hidden skin. Known interior strokes keep their original pixels.
function extendInk(output,w,h){
 if(w===1&&h===1)return;
 const cw=Math.ceil(w/2),ch=Math.ceil(h/2),coarse=new Uint8ClampedArray(cw*ch*4);
 for(let y=0;y<ch;y++)for(let x=0;x<cw;x++){
  let r=0,g=0,b=0,n=0;
  for(let yy=y*2;yy<Math.min(y*2+2,h);yy++)for(let xx=x*2;xx<Math.min(x*2+2,w);xx++){
   const q=4*(yy*w+xx);if(!output[q+3])continue;
   r+=output[q];g+=output[q+1];b+=output[q+2];n++;
  }
  if(n){const p=4*(y*cw+x);coarse[p]=r/n;coarse[p+1]=g/n;coarse[p+2]=b/n;coarse[p+3]=255;}
 }
 extendInk(coarse,cw,ch);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const p=4*(y*w+x);if(output[p+3])continue;
  const fx=Math.max(0,(x-.5)/2),fy=Math.max(0,(y-.5)/2),ix=Math.floor(fx),iy=Math.floor(fy);
  const tx=fx-ix,ty=fy-iy,tl=4*(iy*cw+ix),tr=4*(iy*cw+Math.min(ix+1,cw-1));
  const step=iy+1<ch?cw*4:0;
  for(let k=0;k<3;k++)output[p+k]=(1-ty)*((1-tx)*coarse[tl+k]+tx*coarse[tr+k])+ty*((1-tx)*coarse[tl+step+k]+tx*coarse[tr+step+k]);
  output[p+3]=255;
 }
}

function putPanel(ctx,tile,[x,y]){
 // Match the four-pixel gutter reserved by the Blender packer at every edge.
 const {width:w,height:h}=tile,stride=w+8;
 const padded=ctx.createImageData(stride,h+8),out=new Uint32Array(padded.data.buffer);
 const ink=new Uint32Array(tile.data.buffer);
 for(let row=0;row<h;row++){
  const start=(row+4)*stride,src=row*w;
  out.fill(ink[src],start,start+4);
  out.set(ink.subarray(src,src+w),start+4);
  out.fill(ink[src+w-1],start+4+w,start+stride);
 }
 for(let row=0;row<4;row++){
  out.copyWithin(row*stride,4*stride,5*stride);
  out.copyWithin((h+4+row)*stride,(h+3)*stride,(h+4)*stride);
 }
 ctx.putImageData(padded,x-4,y-4);
}

// Printed eyes and smile lines belong to the face. On the reverse panel
// those pixels inherit nearby crayon from that same part of the drawing.
function tracePart(g,part){
 g.beginPath();part.points.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));
 g.closePath();
}

function reverseInkMask(definition,frontOnly=[]){
 const canvas=scanCanvas();canvas.width=width;canvas.height=height;
 const g=canvas.getContext('2d',{willReadFrequently:true});g.translate(500,320);g.scale(1000/3.3,-1000/3.3);g.lineCap=g.lineJoin='round';
 // The belt crosses over the placket on paper and continues around the coat.
 // Composite the overlays in paper order so only the exposed fastening is omitted.
 if(frontOnly.length){
  const parents=new Set(definition.parts.filter(p=>frontOnly.includes(p.name)).map(p=>p.clipTo));
  for(const part of definition.parts){
   if(!parents.has(part.clipTo))continue;
   g.globalCompositeOperation=frontOnly.includes(part.name)?'source-over':'destination-out';
   tracePart(g,part);g.fill();g.lineWidth=.024;g.stroke();
  }
  g.globalCompositeOperation='source-over';
 }
 for(const e of definition.eyes){g.beginPath();g.ellipse(e.x,e.y,e.rx+.012,e.ry+.012,0,0,Math.PI*2);g.fill();}
 for(const line of definition.details){
  if(line.afterPart)continue;g.beginPath();g.lineWidth=line.width+.026;
  line.points.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.stroke();
 }
 return new Uint32Array(g.getImageData(0,0,width,height).data.buffer);
}

// A buckle hides the middle of Santa's belt on paper. Use only exposed ink
// from the strap to reconstruct that section around his back.
function completeWrappedBands(tile,panel,definition,source,labels,keep){
 const [left,top,w,h]=panel.source;
 const shape=scanCanvas();shape.width=w;shape.height=h;
 const g=shape.getContext('2d',{willReadFrequently:true});g.translate(500-left,320-top);g.scale(1000/3.3,-1000/3.3);
 const result=new Uint32Array(tile.data.buffer);
 for(const part of definition.parts){
  if(!panel.names.includes(part.clipTo)||panel.frontOnly.includes(part.name))continue;
  g.save();g.resetTransform();g.clearRect(0,0,w,h);g.restore();
  tracePart(g,part);g.fill();
  const coverage=g.getImageData(0,0,w,h).data;
  const band=g.createImageData(w,h),ink=new Uint32Array(band.data.buffer);
  let donors=0;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const i=y*w+x,p=(top+y)*width+left+x;
   if(coverage[i*4+3]===255&&keep[labels[p]]&&keep[labels[p-3]]&&keep[labels[p+3]]&&
      keep[labels[p-3*width]]&&keep[labels[p+3*width]]){
    ink[i]=source[p];donors++;
   }
  }
  if(!donors)continue;
  extendInk(band.data,w,h);
  for(let i=0;i<ink.length;i++)if(coverage[i*4+3]>=128)result[i]=ink[i];
 }
}

export function colourZooPanels(image,type,layout,definition=ALL_TYPES[type]){
 const canvas=scanCanvas();canvas.width=layout.width;canvas.height=layout.height;
 const ctx=canvas.getContext('2d',{willReadFrequently:true}),sheet=scanCanvas();sheet.width=width;sheet.height=height;
 const pencil=sheet.getContext('2d',{willReadFrequently:true});
 pencil.drawImage(image,0,0,width,height);
 const paper=pencil.getImageData(0,0,width,height),source=new Uint32Array(paper.data.buffer);
 const {labels,ids}=paperMask(type,definition);
 const face=layout.panels.some(p=>p.reverse)?reverseInkMask(definition):null;
 for(const panel of layout.panels){
  const excluded=panel.frontOnly?.length?reverseInkMask(definition,panel.frontOnly):panel.reverse?face:null;
  const [left,top,w,h]=panel.source;
  if(!panel.names.length){putPanel(ctx,pencil.getImageData(left,top,w,h),panel.at);continue;}
  const keep=new Uint8Array(256);for(const name of panel.names)keep[ids.get(name)]=1;
  const tile=ctx.createImageData(w,h),pixels=new Uint32Array(tile.data.buffer);
  let donors=0;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const p=(top+y)*width+left+x;
   if(!excluded?.[p]&&keep[labels[p]]&&keep[labels[p-3]]&&keep[labels[p+3]]&&keep[labels[p-3*width]]&&keep[labels[p+3*width]]){
    pixels[y*w+x]=source[p];donors++;
   }
  }
  if(!donors){
   // Very thin parts may have no ink three pixels inside the contour.
   for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const p=(top+y)*width+left+x;if(!excluded?.[p]&&keep[labels[p]]){pixels[y*w+x]=source[p];donors++;}
   }
  }
  if(donors)extendInk(tile.data,w,h);
  else pixels.fill(0xffffffff);
  // Preserve a foreground piece's own outline where it crosses another
  // piece. Label numbers follow the sheet's back-to-front drawing order.
  const belongsBehind=(other,id)=>other>0&&!keep[other]&&other<id;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const p=(top+y)*width+left+x,id=labels[p];
   if(!excluded?.[p]&&keep[id]&&(belongsBehind(labels[p-3],id)||belongsBehind(labels[p+3],id)||
    belongsBehind(labels[p-3*width],id)||belongsBehind(labels[p+3*width],id)))pixels[y*w+x]=source[p];
  }
  if(panel.frontOnly?.length)completeWrappedBands(tile,panel,definition,source,labels,keep);
  putPanel(ctx,tile,panel.at);
 }
 return canvas;
}
