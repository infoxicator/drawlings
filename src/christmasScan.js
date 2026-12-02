import {identifyTemplate,rotatePhoto} from './identifyTemplate.js';
import {rectifyChristmasPhoto,loadPrintedSheet} from './christmasPhoto.js';
import {rectify} from './scan.js';
import {imageDataURL,canvasPNG} from './scanCanvas.js';

const offThread=()=>typeof Worker!=='undefined'&&typeof OffscreenCanvas!=='undefined'&&typeof createImageBitmap==='function';

async function transform(image,width,height,turn){
 const blob=await processImage(image,{operation:'transform',turn,width,height});
 const result=new Image();result.src=await imageDataURL(blob);await result.decode();return result;
}

export const resizeChristmasPhoto=offThread()?(image,w,h)=>transform(image,w,h,0):undefined;

export async function rotateChristmasPhoto(image,turns=1){
 const turn=((turns%4)+4)%4;
 if(!turn)return image;
 if(!offThread())return rotatePhoto(image,turn);
 const w=image.naturalWidth,h=image.naturalHeight;
 return transform(image,turn%2?h:w,turn%2?w:h,turn);
}

async function processImage(image,options){
 const bitmap=await createImageBitmap(image);
 const worker=new Worker(new URL('./christmasScan.worker.js',import.meta.url),{type:'module'});
 try{
  return await new Promise((resolve,reject)=>{
   worker.onmessage=({data})=>data.error?reject(new Error(data.error)):resolve(data.result);
   worker.onerror=e=>reject(new Error(e.message||'The photo could not be processed.'));
   worker.postMessage({...options,image:bitmap},options.reference?[bitmap,options.reference]:[bitmap]);
  });
 }finally{worker.terminate();bitmap.close();}
}

export function identifyChristmas(image){
 return offThread()?processImage(image,{operation:'identify'}):identifyTemplate(image);
}

export async function christmasPaper(image,corners,type,automatic){
 if(!offThread()){
  const canvas=automatic?await rectifyChristmasPhoto(image,corners,type):rectify(image,corners);
  return canvasPNG(canvas);
 }
 const printed=automatic?await loadPrintedSheet(type):null;
 // Draw the SVG at its exact printed dimensions before transferring. This
 // also works in WebKit versions that cannot createImageBitmap from SVG.
 let reference=null;
 if(printed){
  const page=document.createElement('canvas');page.width=printed.naturalWidth;page.height=printed.naturalHeight;
  page.getContext('2d',{willReadFrequently:true}).drawImage(printed,0,0);
  reference=await createImageBitmap(page);
 }
 try{
  const blob=await processImage(image,{operation:automatic?'rectify':'align',corners,type,reference});
  return imageDataURL(blob);
 }finally{reference?.close();}
}

export async function christmasCoat(image,type,layout,definition){
 if(!offThread())return (await import('./zooDrawing.js')).colourZooPanels(image,type,layout,definition);
 const pixels=await processImage(image,{operation:'coat',type,layout,definition});
 const canvas=document.createElement('canvas');canvas.width=layout.width;canvas.height=layout.height;
 canvas.getContext('2d',{willReadFrequently:true}).putImageData(pixels,0,0);return canvas;
}
