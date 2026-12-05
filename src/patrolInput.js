// Allow a little thumb drift around the centre and ease into full input.
export function patrolStick(x,y){
 const distance=Math.hypot(x,y),deadZone=.14;
 if(distance<=deadZone)return [0,0];
 const strength=((Math.min(distance,1)-deadZone)/(1-deadZone))**1.5;
 return [x/distance*strength,y/distance*strength];
}

// Bind keyboard and canvas steering once for the lifetime of a scene.
export function bindPatrolInput(canvas,getPatrol){
 const keys=new Set(['w','a','s','d','q','e','ArrowLeft','ArrowRight','ArrowUp','ArrowDown',' ','Shift']);
 let pointer=null;
 function steer(event){
  const box=canvas.getBoundingClientRect();
  getPatrol()?.steer(...patrolStick((event.clientX-box.left)/box.width*2-1,1-(event.clientY-box.top)/box.height*2));
 }
 function down(event){
  if(!getPatrol()||pointer!==null||event.button!==0||!event.isPrimary)return;
  event.preventDefault();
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
 function preventMenu(event){if(getPatrol())event.preventDefault();}
 const listeners={pointerdown:down,pointermove:move,pointerup:end,pointercancel:end,lostpointercapture:end,keydown:key,keyup:key,blur:reset,contextmenu:preventMenu};
 for(const [event,handler] of Object.entries(listeners))canvas.addEventListener(event,handler);
 function resetWhenHidden(){if(document.hidden)reset();}
 window.addEventListener('blur',reset);
 document.addEventListener('visibilitychange',resetWhenHidden);
 document.addEventListener('fullscreenchange',reset);
 function deactivate(){reset();canvas.style.touchAction='';canvas.removeAttribute('tabindex');}
 return {
  activate(){canvas.style.touchAction='none';canvas.tabIndex=0;canvas.focus({preventScroll:true});},
  deactivate,reset,
  dispose(){
   deactivate();
   window.removeEventListener('blur',reset);
   document.removeEventListener('visibilitychange',resetWhenHidden);
   document.removeEventListener('fullscreenchange',reset);
   for(const [event,handler] of Object.entries(listeners))canvas.removeEventListener(event,handler);
  }
 };
}
