// readPixels starts at the bottom row. Browser images start at the top.
export async function encodeWinterPng(canvas,pixels,width,height,premultiplied=false){
 const image=new ImageData(width,height),stride=width*4;
 for(let y=0;y<height;y++){
  const start=(height-1-y)*stride;image.data.set(pixels.subarray(start,start+stride),y*stride);
 }
 // Canvas ImageData expects straight alpha at the antialiased portrait edges.
 if(premultiplied)for(let i=0;i<image.data.length;i+=4){
  const alpha=image.data[i+3];
  if(alpha>0&&alpha<255)for(let k=0;k<3;k++)image.data[i+k]=image.data[i+k]*255/alpha;
 }
 canvas.width=width;canvas.height=height;
 canvas.getContext('2d',{willReadFrequently:true}).putImageData(image,0,0);
 if(canvas.convertToBlob)return canvas.convertToBlob({type:'image/png'});
 return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('PNG encoding failed.')),'image/png'));
}
