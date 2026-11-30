import {encodeWinterPng} from './winterPng.js';

self.onmessage=async({data:{bitmap,pixels,width,height,premultiplied}})=>{
 try{
  const canvas=new OffscreenCanvas(bitmap?.width??width,bitmap?.height??height);
  let blob;
  if(bitmap){
   canvas.getContext('2d',{willReadFrequently:true}).drawImage(bitmap,0,0);
   blob=await canvas.convertToBlob({type:'image/png'});
  }else blob=await encodeWinterPng(canvas,pixels,width,height,premultiplied);
  self.postMessage({blob});
 }catch(error){self.postMessage({error:error.message});}
 finally{bitmap?.close();}
};
