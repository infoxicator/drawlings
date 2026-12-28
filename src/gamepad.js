// Controller support for TVs and consoles. While a ride is under way the pad
// flies it. Everywhere else it moves a highlight between buttons, because a
// console browser hides its pointer when it hands the controller to the page.
import {onConsole} from './device.js';
import {movePadFocus,pressPadFocus,padScope,scrollPadScope} from './gamepadMenu.js';

export const PAD={A:0,B:1,X:2,Y:3,LT:6,RT:7,UP:12,DOWN:13,LEFT:14,RIGHT:15};
const PRESSED=.5,STICK=.55,WAKE=.3,REPEAT_DELAY=400,REPEAT_EVERY=150,DOCK_PAUSE=450;

// Merge every connected controller, so either child can pick one up.
export function readPads(pads){
 const known=[...pads??[]].filter(pad=>pad?.connected&&(pad.mapping==='standard'||/xbox|xinput/i.test(pad.id)));
 if(!known.length)return null;
 const buttons=Array.from({length:16},(_,i)=>Math.max(...known.map(pad=>pad.buttons[i]?.value||Number(!!pad.buttons[i]?.pressed))));
 const axes=Array.from({length:4},(_,i)=>known.reduce((best,pad)=>Math.abs(pad.axes[i]??0)>Math.abs(best)?pad.axes[i]:best,0));
 return {buttons,axes};
}

// Up is positive, as it is for the on-screen sticks. The triggers and the
// D-pad steer too, for hands that find the left stick fiddly.
export function padSteering({buttons,axes}){
 const held=i=>buttons[i]>PRESSED;
 const strongest=(...values)=>values.reduce((best,value)=>Math.abs(value)>Math.abs(best)?value:best,0);
 return {
  turn:strongest(axes[0],held(PAD.RIGHT)-held(PAD.LEFT)),
  forward:strongest(-axes[1],buttons[PAD.RT]-buttons[PAD.LT],held(PAD.UP)-held(PAD.DOWN)),
  depth:-axes[3],
 };
}

export function padDirection({buttons,axes}){
 if(buttons[PAD.UP]>PRESSED)return 'up';
 if(buttons[PAD.DOWN]>PRESSED)return 'down';
 if(buttons[PAD.LEFT]>PRESSED)return 'left';
 if(buttons[PAD.RIGHT]>PRESSED)return 'right';
 const [x,y]=axes;
 if(Math.max(Math.abs(x),Math.abs(y))<STICK)return null;
 return Math.abs(x)>Math.abs(y)?(x>0?'right':'left'):y>0?'down':'up';
}

let pilot=null,active=false;
const watchers=new Set();
export const padActive=()=>active;
export function watchPad(listener){watchers.add(listener);return ()=>watchers.delete(listener);}
function setActive(next){
 if(active===next)return;
 active=next;
 document.documentElement.toggleAttribute('data-gamepad',next);
 for(const listener of watchers)listener();
}

// A ride takes the controller by returning true from frame(). It hands the
// frame back to the menus with false, as it does at the dock.
export function flyWithPad(ride){
 pilot=ride;
 return ()=>{if(pilot===ride){ride.release();pilot=null;}};
}

export function startGamepad(){
 // Edge on Xbox starts out using the sticks for its own cursor and scrolling, and
 // sends the D-pad as arrow keys. The player hands over the controller by holding
 // Menu and choosing "Use game controls", which may not announce it again.
 let frame=0,last=[],direction=null,repeatAt=0,scope=null,scopeAt=0;
 function menus(pad,pressed,woke,now){
  const nextScope=padScope();
  // Hammering A to feed must not also press a button on the dock as it opens.
  if(nextScope!==scope){scope=nextScope;scopeAt=now;movePadFocus(scope,null);}
  const next=padDirection(pad),turned=next!==direction;
  direction=next;
  if(turned)repeatAt=now+REPEAT_DELAY;
  if(next&&(turned||now>=repeatAt)){
   if(!turned)repeatAt=now+REPEAT_EVERY;
   movePadFocus(scope,woke?null:next);
  }
  if(pressed(PAD.A)&&!(scope.matches('.patrol-dock')&&now-scopeAt<DOCK_PAUSE))pressPadFocus(scope,woke);
  if(pressed(PAD.B)&&!pilot){
   if(document.fullscreenElement)void document.exitFullscreen().catch(()=>{});
   else document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
  }
  if(Math.abs(pad.axes[3])>WAKE)scrollPadScope(scope,pad.axes[3]*22);
 }
 function tick(now){
  frame=0;
  const pad=document.hidden?null:readPads(navigator.getGamepads?.());
  if(!pad){last=[];direction=null;pilot?.release();if(document.hidden)return;setActive(false);if(onConsole())frame=requestAnimationFrame(tick);return;}
  frame=requestAnimationFrame(tick);
  const down=pad.buttons.map(value=>value>PRESSED),before=last;
  last=down;
  const pressed=i=>down[i]&&!before[i];
  const using=down.some(Boolean)||pad.axes.some(value=>Math.abs(value)>WAKE);
  const woke=using&&!active;
  if(using)setActive(true);
  if(!active)return;
  if(pilot?.frame({pad,pressed,held:i=>down[i],now})){direction=padDirection(pad);scope=null;return;}
  menus(pad,pressed,woke,now);
 }
 function start(){if(!frame)frame=requestAnimationFrame(tick);}
 function visible(){if(!document.hidden)start();}
 // Touch, mouse and keyboard hide the highlight until the pad moves again.
 function otherInput(event){if(event.isTrusted)setActive(false);}
 const listeners=[[window,'gamepadconnected',start],[document,'drawlings-console',start],[document,'visibilitychange',visible],[window,'pointerdown',otherInput],[window,'keydown',otherInput]];
 for(const [target,type,handler] of listeners)target.addEventListener(type,handler,true);
 start();
 return ()=>{
  cancelAnimationFrame(frame);frame=0;setActive(false);
  for(const [target,type,handler] of listeners)target.removeEventListener(type,handler,true);
 };
}
