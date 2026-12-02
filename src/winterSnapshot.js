// Call immediately after drawing, while the default framebuffer is valid.
export async function winterSnapshot(renderer,software=false){
 const canEncode=typeof Worker!=='undefined'&&typeof OffscreenCanvas!=='undefined'&&
  typeof OffscreenCanvas.prototype.convertToBlob==='function';
 if(software||!canEncode||typeof createImageBitmap!=='function')return bufferedPicture(renderer,canEncode);
 const bitmap=await createImageBitmap(renderer.domElement);
 try{return await encodeInWorker({bitmap},[bitmap]);}
 finally{bitmap.close();}
}

async function encodeInWorker(message,transfer){
 const worker=new Worker(new URL('./winterSnapshot.worker.js',import.meta.url),{type:'module'});
 try{
  return await new Promise((resolve,reject)=>{
   worker.onmessage=({data})=>data.error?reject(new Error(data.error)):resolve(data.blob);
   worker.onerror=e=>reject(new Error(e.message||'The picture could not be saved.'));
   worker.postMessage(message,transfer);
  });
 }finally{worker.terminate();}
}

async function waitForGpu(gl){
 const fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);gl.flush();
 if(!fence)throw Error('The picture could not be saved.');
 try{
  for(;;){
   await new Promise(resolve=>setTimeout(resolve,4));
   const status=gl.clientWaitSync(fence,0,0);
   if(gl.isContextLost()||status===gl.WAIT_FAILED)throw Error('The picture was interrupted.');
   if(status!==gl.TIMEOUT_EXPIRED)return;
  }
 }finally{gl.deleteSync(fence);}
}

// Snapshot the colour buffer on the GPU before the next animation frame can
// change it. Reading that private image in strips lets the software driver
// present the village between copies, even while the sleigh is moving.
async function bufferedPicture(renderer,canEncode){
 const gl=renderer.getContext(),width=gl.drawingBufferWidth,height=gl.drawingBufferHeight;
 const attrs=gl.getContextAttributes(),premultiplied=!!(attrs?.alpha&&attrs.premultipliedAlpha);
 const rgba=gl.createTexture(),target=gl.createFramebuffer(),buffer=gl.createBuffer();
 const pixels=new Uint8Array(width*height*4);
 try{
  const texture=gl.getParameter(gl.TEXTURE_BINDING_2D),draw=gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING);
  try{
   gl.bindTexture(gl.TEXTURE_2D,rgba);gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA8,width,height);
   gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,target);
   gl.framebufferTexture2D(gl.DRAW_FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,rgba,0);
   if(gl.checkFramebufferStatus(gl.DRAW_FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('The picture could not be saved.');
   gl.blitFramebuffer(0,0,width,height,0,0,width,height,gl.COLOR_BUFFER_BIT,gl.NEAREST);
  }finally{gl.bindTexture(gl.TEXTURE_2D,texture);gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,draw);}
  await waitForGpu(gl);
  const rowsPerCopy=Math.max(1,Math.min(32,Math.floor(128*1024/(width*4))));
  for(let y=0;y<height;y+=rowsPerCopy){
   const rows=Math.min(rowsPerCopy,height-y),size=width*rows*4;
   const read=gl.getParameter(gl.READ_FRAMEBUFFER_BINDING),packed=gl.getParameter(gl.PIXEL_PACK_BUFFER_BINDING);
   try{
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER,target);gl.bindBuffer(gl.PIXEL_PACK_BUFFER,buffer);
    gl.bufferData(gl.PIXEL_PACK_BUFFER,size,gl.STREAM_READ);
    gl.readPixels(0,y,width,rows,gl.RGBA,gl.UNSIGNED_BYTE,0);
   }finally{gl.bindFramebuffer(gl.READ_FRAMEBUFFER,read);gl.bindBuffer(gl.PIXEL_PACK_BUFFER,packed);}
   await waitForGpu(gl);
   const previous=gl.getParameter(gl.PIXEL_PACK_BUFFER_BINDING);
   try{gl.bindBuffer(gl.PIXEL_PACK_BUFFER,buffer);gl.getBufferSubData(gl.PIXEL_PACK_BUFFER,0,pixels,y*width*4,size);}
   finally{gl.bindBuffer(gl.PIXEL_PACK_BUFFER,previous);}
  }
 }finally{gl.deleteBuffer(buffer);gl.deleteFramebuffer(target);gl.deleteTexture(rgba);}
 if(canEncode)return encodeInWorker({pixels,width,height,premultiplied},[pixels.buffer]);
 const {encodeWinterPng}=await import('./winterPng.js');
 return encodeWinterPng(document.createElement('canvas'),pixels,width,height,premultiplied);
}
