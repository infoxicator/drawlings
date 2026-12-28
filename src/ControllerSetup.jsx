import React,{useEffect,useRef,useState} from 'react';
import {Check,Gamepad2,X} from 'lucide-react';
import {onConsole} from './device.js';
import {readPads} from './gamepad.js';

const MOVED=.55,STICKS=[['Left joystick',0],['Right joystick',2]];

// Shows what the page really receives, so a player can see whether the browser
// is still keeping the joysticks for its own cursor.
export default function ControllerSetup({onClose}){
 const [connected,setConnected]=useState(false),[moved,setMoved]=useState([false,false]);
 const thumbs=useRef([]);
 useEffect(()=>{
  let frame=0;
  function tick(){
   frame=requestAnimationFrame(tick);
   const pad=readPads(navigator.getGamepads?.());
   setConnected(!!pad);
   STICKS.forEach(([,axis],i)=>{
    const x=pad?.axes[axis]??0,y=pad?.axes[axis+1]??0;
    if(thumbs.current[i])thumbs.current[i].style.transform=`translate(${(x*22).toFixed(1)}px,${(y*22).toFixed(1)}px)`;
    if(Math.hypot(x,y)>MOVED)setMoved(old=>old[i]?old:old.map((value,j)=>value||j===i));
   });
  }
  tick();
  return ()=>cancelAnimationFrame(frame);
 },[]);
 const ready=moved.every(Boolean);
 function finish(){
  onClose();
  // Leave the highlight on the ride, so the next press of A starts it.
  if(ready)requestAnimationFrame(()=>document.querySelector('.dive-launch:not(:disabled)')?.focus());
 }
 return <div className="modal-backdrop" onClick={event=>{if(event.target===event.currentTarget)onClose();}}>
  <section className="guide-modal controller-modal" role="dialog" aria-modal="true" aria-labelledby="controller-title">
   <button className="close-button" aria-label="Close controller setup" onClick={onClose}><X size={21}/></button>
   <h2 id="controller-title">Play with a controller</h2>
   <ol className="controller-steps">
    {onConsole()?<>
     <li>Hold the <b>☰ Menu</b> button on your controller.</li>
     <li>Choose <b>Use game controls</b>.</li>
    </>:<>
     <li>Connect your controller and press any button.</li>
     <li>On an Xbox, hold <b>☰ Menu</b> and choose <b>Use game controls</b>.</li>
    </>}
    <li>Move both joysticks.</li>
   </ol>
   <div className="stick-test">{STICKS.map(([label],i)=><div key={label} className={moved[i]?'moved':undefined}>
    <span className="stick-well" aria-hidden="true"><i ref={element=>{thumbs.current[i]=element;}}/></span>
    <span className="stick-label">{moved[i]&&<Check size={16} aria-hidden="true"/>}{label}{moved[i]&&<span className="sr-only"> works</span>}</span>
   </div>)}</div>
   <p className="stick-status" role="status">{ready?'Both joysticks work. You’re ready to play!':connected?'Controller found. Move both joysticks.':'Waiting for your controller…'}</p>
   <button className="primary dark" onClick={finish}><Gamepad2 size={18}/>{ready?'Start playing':'Close'}</button>
  </section>
 </div>;
}
