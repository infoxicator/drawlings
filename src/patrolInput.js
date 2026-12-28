// Allow a little thumb drift around the centre and ease into full input.
export function patrolStick(x,y){
 const distance=Math.hypot(x,y),deadZone=.14;
 if(distance<=deadZone)return [0,0];
 const strength=((Math.min(distance,1)-deadZone)/(1-deadZone))**1.5;
 return [x/distance*strength,y/distance*strength];
}

export function bindPatrolTouch(hud,setHeld,dragDepth){
 const presses=new Map();
 function start(event){
  const control=event.target.closest('button,[data-depth-stick]');
  if(!control||control.closest('.patrol-dock'))return;

  // iPadOS can show its selection magnifier even on non-selectable controls.
  if(event.cancelable)event.preventDefault();
  const hold=control.dataset.hold,depth=control.hasAttribute('data-depth-stick');
  if(control.disabled||hold===''||(!depth&&!hold&&!event.cancelable))return;
  for(const touch of event.changedTouches){
   presses.set(touch.identifier,{control,x:touch.clientX,y:touch.clientY});
   const source='touch:'+touch.identifier;
   // A cancelled native gesture can leave the touch without a pointer press.
   if(depth)dragDepth(source,touch.clientY);
   else if(hold)setHeld(source,true);
  }
 }
 function move(event){
  for(const touch of event.changedTouches){
   if(presses.get(touch.identifier)?.control.hasAttribute('data-depth-stick'))dragDepth('touch:'+touch.identifier,touch.clientY);
  }
 }
 function end(event){
  for(const touch of event.changedTouches){
   const entry=presses.get(touch.identifier);
   presses.delete(touch.identifier);
   if(!entry)continue;
   const {control,x,y}=entry;
   if(control.hasAttribute('data-depth-stick')){
    dragDepth('touch:'+touch.identifier,null);
    continue;
   }
   if(control.dataset.hold){
    setHeld('touch:'+touch.identifier,false);
    continue;
   }
   if(event.type==='touchcancel'||control.disabled)continue;
   const inside=control.contains(hud.ownerDocument.elementFromPoint(touch.clientX,touch.clientY));
   // The target beacon moves every frame; accept a stationary tap if the button slid out from under the finger.
   const stationaryBeacon=control.classList.contains('fish-contact')&&Math.hypot(touch.clientX-x,touch.clientY-y)<12;
   if(!inside&&!stationaryBeacon)continue;

   // The cancelled touch won't generate a click. Activate on release so a
   // finger can slide away to cancel, and keep keyboard clicks independent.
   control.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,detail:1}));
  }
 }
 function reset(){
  for(const [id,{control}] of presses){
   if(control.hasAttribute('data-depth-stick'))dragDepth('touch:'+id,null);
   else if(control.dataset.hold)setHeld('touch:'+id,false);
  }
  presses.clear();
 }
 hud.addEventListener('touchstart',start,{passive:false,capture:true});
 hud.addEventListener('touchmove',move);
 hud.addEventListener('touchend',end);
 hud.addEventListener('touchcancel',end);
 return {reset,dispose(){
  reset();
  hud.removeEventListener('touchstart',start,true);
  hud.removeEventListener('touchmove',move);
  hud.removeEventListener('touchend',end);
  hud.removeEventListener('touchcancel',end);
 }};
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
