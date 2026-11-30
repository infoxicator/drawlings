// The same paper-space transforms run in the creator and its image worker.
export function scanCanvas(){
 return typeof document==='undefined'?new OffscreenCanvas(1,1):document.createElement('canvas');
}

export function imageDataURL(blob){
 return new Promise((resolve,reject)=>{
  const reader=new FileReader();
  reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(reader.error);
  reader.readAsDataURL(blob);
 });
}

export async function canvasPNG(canvas){
 const blob=await new Promise((resolve,reject)=>canvas.toBlob(
  png=>png?resolve(png):reject(Error('The drawing could not be saved.')),'image/png'
 ));
 return imageDataURL(blob);
}
