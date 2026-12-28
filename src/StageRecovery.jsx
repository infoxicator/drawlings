import React,{useState} from 'react';
import {RefreshCw} from 'lucide-react';
import {onConsole} from './device.js';

// Shown when a browser that can run the 3D worlds refuses to.
export function StageNotice({reason,onRetry}){
 return <div className="stage-notice" role="status">
  <p><strong>3D is switched off in this browser right now.</strong> {onConsole()?'If trying again doesn’t help, restart the Xbox: hold the Xbox button, then choose Restart console.':'If trying again doesn’t help, close the browser and open it again.'}</p>
  <small>Browser message: {reason||'none given'}</small>
  <button className="primary" onClick={onRetry}><RefreshCw size={17}/>Try 3D again</button>
 </div>;
}

// Remount the scene to retry 3D, or to replace a picture that has frozen.
export default function StageRecovery({Scene,...props}){
 const [attempt,setAttempt]=useState(0),[refusal,setRefusal]=useState(null);
 function restart(){
  // A ride belongs to the scene that is going away.
  document.dispatchEvent(new Event('drawlings-stage-reset'));
  setRefusal(null);setAttempt(count=>count+1);
 }
 return <>
  <Scene key={attempt} {...props} onRefused={setRefusal} onGraphicsLost={restart}/>
  {refusal&&!props.preview&&<StageNotice {...refusal} onRetry={restart}/>}
 </>;
}
