import {christmasCrayonPhoto,landmarks} from './crayonChristmas.js';
import {imageFrom} from './markerPhotos.js';
import {fitProjective} from '../../src/projectiveFit.js';
import {project} from '../../src/scan.js';
import {inkChannel} from './zooTransfer.js';

// The pencil's red–green contrast is 204 levels before glare and about 106
// at the brightest reflection. Leave room for lens blur and JPEG subsampling.
// The purple strokes across the elf's collar and snowman's scarf can have the
// same hue after compression, but retain substantially lower chroma.
export function phoneMark(data,i){
 const strict=inkChannel(data,i);
 if(strict>=0)return strict;
 const r=data[i],g=data[i+1],b=data[i+2];
 const chroma=r-g,blueOffset=b-g;
 return r>165&&chroma>76&&blueOffset>7&&blueOffset<chroma*.5?0:-1;
}

// Render the photographed surface independently of the scanner. Every exposure
// starts with the approved sheet. Only the artist's pigment is lighter on the
// low-pressure sheet; printed black and the child's darker pencil marks remain.
export async function winterPhonePhoto(type,exposure){
 const has=k=>exposure===k||exposure==='combined';
 const {photo,reference}=await christmasCrayonPhoto(type,{flat:true,pale:has('pale')});
 const paper=await imageFrom(photo),source=document.createElement('canvas');
 source.width=paper.width;source.height=paper.height;
 const ctx=source.getContext('2d');ctx.drawImage(paper,0,0);
 const pixels=ctx.getImageData(0,0,source.width,source.height).data;
 const camera=document.createElement('canvas');camera.width=1360;camera.height=1040;
 const g=camera.getContext('2d'),raster=g.createImageData(camera.width,camera.height);
 const corners=[[60,127],[1281,32],[1190,978],[151,923]];
 const back=fitProjective(corners,[[0,0],[paper.width,0],[paper.width,paper.height],[0,paper.height]]);
 for(let j=0;j<camera.height;j++)for(let i=0;i<camera.width;i++){
  const [sx,sy]=project(back,i+.5,j+.5),u=sx/paper.width,v=sy/paper.height;
  const curl=has('curl')?4.6*Math.sin(Math.PI*u)**2*(.3+.7*v):0;
  const x=Math.floor(sx),y=Math.floor(sy-curl),dst=(j*camera.width+i)*4;
  const inside=x>=0&&x<paper.width&&y>=0&&y<paper.height;
  const src=(y*paper.width+x)*4;
  const shade=has('shadow')?.52+.45*u+.026*v:.99;
  const glare=has('glare')?.48*Math.exp(-((u-.31-.24*v)**2)/.00063)*Math.exp(-((v-.51)**2)/.115):0;
  for(let c=0;c<3;c++){
   const ink=inside?pixels[src+c]:[95,88,80][c];
   const light=has('warm')?[1,.84,.65][c]:1;
   raster.data[dst+c]=inside?(ink+(255-ink)*glare)*shade*light:ink;
  }
  raster.data[dst+3]=255;
 }
 g.putImageData(raster,0,0);
 const lens=document.createElement('canvas');lens.width=camera.width;lens.height=camera.height;
 const sensor=lens.getContext('2d');if(has('blur'))sensor.filter='blur(.82px)';
 sensor.drawImage(camera,0,0);
 const jpeg=lens.toDataURL('image/jpeg',has('jpeg')?.56:.93);
 return {jpeg,reference};
}

// Compare against the child's clean paper, including pale crayon and exposed
// paper. The narrow regions around the three calibration marks are scored
// independently on the rendered coat, so they do not dominate colour error.
export async function measurePhoneColour(type,reference,artwork){
 const read=async url=>{
  const c=document.createElement('canvas');c.width=1000;c.height=640;
  const g=c.getContext('2d');g.drawImage(await imageFrom(url),0,0);
  return {c,g,p:g.getImageData(0,0,1000,640).data};
 };
 const [a,b]=await Promise.all([read(reference),read(artwork)]),colour=[],white=[];
 for(let y=12;y<628;y+=3)for(let x=12;x<988;x+=3){
  const k=(y*1000+x)*4,ink=a.p.subarray(k,k+3),hi=Math.max(...ink),lo=Math.min(...ink);
  // Physical JPEGs/blur resample individual wax grains. Compare colour in
  // a 5-pixel swatch; the independent projected marks score spatial detail.
  let error=0;
  for(let c=0;c<3;c++){
   let difference=0;
   for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){
    const sample=k+4*(1000*dy+dx)+c;difference+=a.p[sample]-b.p[sample];
   }
   error=Math.max(error,Math.abs(difference)/25);
  }
  if(hi-lo>=9&&lo>60)colour.push(error);
  if(lo>=250)white.push(error);
 }
 const q=(v,n)=>v.sort((x,y)=>x-y)[Math.floor(v.length*n)];
 const markDrift=landmarks[type].map(([,cx,cy],mark)=>{
  const centers=[a.p,b.p].map(pixels=>{
   let count=0,sx=0,sy=0;
   for(let y=cy-24;y<=cy+24;y++)for(let x=cx-24;x<=cx+24;x++){
    if(phoneMark(pixels,4*(y*1000+x))!==mark)continue;
    sx+=x;sy+=y;count++;
   }
   return count?[sx/count,sy/count]:null;
  });
  if(centers.some(c=>!c))return null;
  return Math.hypot(centers[0][0]-centers[1][0],centers[0][1]-centers[1][1]);
 });
 const [,cx,cy]=landmarks[type][0];
 const crop=document.createElement('canvas');crop.width=240;crop.height=100;
 for(const [i,image] of [a,b].entries())crop.getContext('2d').drawImage(image.c,cx-60,cy-50,120,100,i*120,0,120,100);
 return {markDrift,pigmentPixels:colour.length,pigmentMedian:q(colour,.5),pigmentP90:q(colour,.9),paperMedian:q(white,.5),crop:crop.toDataURL()};
}
