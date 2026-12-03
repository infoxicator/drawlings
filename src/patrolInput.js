// Bind keyboard and canvas steering once for the lifetime of a scene.
export function bindPatrolInput(canvas,getPatrol){
 const keys=new Set(['w','a','s','d','q','e','ArrowLeft','ArrowRight','ArrowUp','ArrowDown',' ','Shift']);
 let pointer=null;
 function steer(event){
  const box=canvas.getBoundingClientRect();
  getPatrol()?.steer((event.clientX-box.left)/box.width*2-1,1-(event.clientY-box.top)/box.height*2);
 }
 function down(event){
  if(!getPatrol()||pointer!==null||event.button!==0)return;
  pointer=event.pointerId;
  canvas.focus({preventScroll:true});canvas.setPointerCapture(pointer);steer(event);
 }
 function move(event){if(event.pointerId===pointer)steer(event);}
 function end(event){
  if(event.pointerId!==pointer)return;
  pointer=null;getPatrol()?.release();
 }
 function key(event){
  const patrol=getPatrol(),name=event.key.length===1?event.key.toLowerCase():event.key;
  if(!patrol||!keys.has(name))return;
  const down=event.type==='keydown';
  if(down&&(event.metaKey||event.ctrlKey||event.altKey))return;
  if(!event.repeat)patrol.key(name,down);
  if(down)event.preventDefault();
 }
 function reset(){
  const captured=pointer;pointer=null;
  if(captured!==null&&canvas.hasPointerCapture(captured))canvas.releasePointerCapture(captured);
  const patrol=getPatrol();
  if(!patrol)return;
  patrol.release();
  for(const name of keys)patrol.key(name,false);
 }
 const listeners={pointerdown:down,pointermove:move,lostpointercapture:end,keydown:key,keyup:key,blur:reset};
 for(const [event,handler] of Object.entries(listeners))canvas.addEventListener(event,handler);
 function deactivate(){reset();canvas.style.touchAction='';canvas.removeAttribute('tabindex');}
 return {
  activate(){canvas.style.touchAction='none';canvas.tabIndex=0;canvas.focus({preventScroll:true});},
  deactivate,reset,
  dispose(){
   deactivate();
   for(const [event,handler] of Object.entries(listeners))canvas.removeEventListener(event,handler);
  }
 };
}
