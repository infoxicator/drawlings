import React,{useState} from 'react';
import {X,Share2,Copy,RefreshCw,Link,Check} from 'lucide-react';
import qrcode from 'qrcode-generator';

export function sharingStatus(sharing){
 if(!sharing.connection)return 'Saved on this device';
 if(sharing.status==='syncing')return sharing.isViewer?'Loading shared fish…':'Sharing fish…';
 if(sharing.status==='waiting')return sharing.isViewer?'Using saved fish':'Waiting to sync';
 return sharing.isViewer?'Shared aquarium':'Aquarium shared';
}
export default function Sharing({sharing,onClose,notify,loaded}){
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[link,setLink]=useState('');
 async function act(action){setBusy(true);setError('');try{await action();}catch(e){setError(e.message);}finally{setBusy(false);}}
 async function copy(){try{await navigator.clipboard.writeText(sharing.link);notify('Aquarium link copied.');}catch{document.getElementById('aquarium-share-link')?.select();notify('Select and copy the aquarium link.');}}
 let qr='';if(sharing.link){const code=qrcode(0,'M');code.addData(sharing.link);code.make();qr=code.createSvgTag({cellSize:3,margin:12,scalable:true});}
 return <div className="modal-backdrop" onClick={e=>{if(e.target===e.currentTarget&&!busy)onClose();}}>
  <section className="sharing-modal" role="dialog" aria-modal="true" aria-labelledby="sharing-title">
   <button className="close-button" aria-label="Close aquarium sharing" onClick={onClose}><X size={21}/></button>
   <h2 id="sharing-title">Share your aquarium</h2>
   {!sharing.connection?<>
    <p>Share your creations and their names with anyone who has the link. Add and remove fish from this device.</p>
    {!sharing.configured&&<p className="share-notice">Online sharing is unavailable. Fish are saved on this device.</p>}
    <button className="primary dark" disabled={busy||!loaded||!sharing.configured} onClick={()=>act(sharing.start)}><Share2 size={17}/> Share my fish</button>
    <form className="join-aquarium" onSubmit={e=>{e.preventDefault();void act(()=>sharing.join(link));}}>
     <label htmlFor="join-aquarium-link">Open an aquarium shared with you</label>
     <input id="join-aquarium-link" type="url" placeholder="Paste the aquarium link" value={link} onChange={e=>setLink(e.target.value)} required/>
     <button className="outline-button" disabled={busy||!sharing.configured}><Link size={16}/> Open shared aquarium</button>
    </form>
   </>:<>
    <p>{sharing.isViewer?'This aquarium comes from another device. You can return to your own aquarium below.':'Copy the viewing link or scan the code to open this aquarium on another device.'}</p>
    <div className="share-state" role="status"><Check size={16}/>{sharingStatus(sharing)}{sharing.pending>0&&<span> · {sharing.pending} pending</span>}</div>
    {(sharing.isViewer||sharing.connection.provisioned)&&<>
     <label htmlFor="aquarium-share-link">Aquarium viewing link</label>
     <input id="aquarium-share-link" value={sharing.link} readOnly onFocus={e=>e.target.select()}/>
     <div className="share-link-actions"><button className="primary dark" onClick={copy}><Copy size={16}/> Copy link</button><button className="outline-button" disabled={sharing.status==='syncing'} onClick={()=>void sharing.refresh()}><RefreshCw size={16}/> Sync now</button></div>
     <div className="share-qr" role="img" aria-label="QR code for the aquarium viewing link" dangerouslySetInnerHTML={{__html:qr}}/>
    </>}
    {!sharing.connection.provisioned&&!sharing.isViewer&&<button className="outline-button" disabled={sharing.status==='syncing'} onClick={()=>void sharing.refresh()}><RefreshCw size={16}/> Retry sharing</button>}
    <button className="text-button" onClick={()=>act(sharing.leave)}>Use my local aquarium</button>
    {!sharing.isViewer&&<p className="share-footnote">Turning off syncing keeps the viewing link active. Keep this browser’s data to retain editing access.</p>}
   </>}
   {(error||sharing.error)&&<p className="form-error" role="alert">{error||sharing.error}</p>}
  </section>
 </div>;
}
