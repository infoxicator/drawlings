import {identifyTemplate} from './identifyTemplate.js';
import {rectifyChristmasPhoto} from './christmasPhoto.js';
import {rectify} from './scan.js';

self.onmessage=async({data:{image,operation,type,corners,reference,layout,definition,width,height,turn}})=>{
 try{
  if(operation==='transform'){
   const canvas=new OffscreenCanvas(width,height),g=canvas.getContext('2d',{willReadFrequently:true});
   if(turn){g.translate(width/2,height/2);g.rotate(turn*Math.PI/2);g.drawImage(image,-image.width/2,-image.height/2);}
   else{g.imageSmoothingQuality='high';g.drawImage(image,0,0,width,height);}
   self.postMessage({result:await canvas.convertToBlob({type:'image/png'})});return;
  }
  if(operation==='identify'){self.postMessage({result:identifyTemplate(image)});return;}
  if(operation==='coat'){
   const {colourZooPanels}=await import('./zooDrawing.js');
   const coat=colourZooPanels(image,type,layout,definition);
   const pixels=coat.getContext('2d').getImageData(0,0,coat.width,coat.height);
   self.postMessage({result:pixels},[pixels.data.buffer]);return;
  }
  const canvas=operation==='align'?rectify(image,corners):await rectifyChristmasPhoto(image,corners,type,reference);
  self.postMessage({result:await canvas.convertToBlob({type:'image/png'})});
 }catch(error){self.postMessage({error:error.message});}
 finally{image.close();reference?.close();}
};
