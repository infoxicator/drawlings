import React,{useState} from 'react';
import {X,Download,Share2,Copy,RefreshCw,Link,Check} from 'lucide-react';
import qrcode from 'qrcode-generator';

export function sharingStatus(sharing){
 if(!sharing.connection)return 'Saved on this device';
 if(sharing.status==='syncing')return sharing.isViewer?'Loading shared drawings…':'Sharing drawings…';
 if(sharing.status==='waiting')return sharing.isViewer?'Using saved drawings':'Waiting to sync';
 return sharing.isViewer?'Shared drawings':'Drawings shared';
}
export default function Sharing({sharing,onClose,notify,loaded,onImported}){
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[link,setLink]=useState('');
 async function act(action){setBusy(true);setError('');try{await action();}catch(e){setError(e.message);}finally{setBusy(false);}}
 async function copy(){try{await navigator.clipboard.writeText(sharing.link);notify('Viewing link copied.');}catch{document.getElementById('aquarium-share-link')?.select();notify('Select and copy the viewing link.');}}
 async function importDrawings(source){
  const added=await source();await onImported();onClose();
  notify(added?`${added} ${added===1?'drawing':'drawings'} imported to this device.`:'These drawings are already on this device.');
 }
 let qr='';if(sharing.link){const code=qrcode(0,'M');code.addData(sharing.link);code.make();qr=code.createSvgTag({cellSize:3,margin:12,scalable:true});}
 const sharingOwn=!!sharing.ownerAquarium;
 const linkForm=<form className="join-aquarium" onSubmit={e=>{e.preventDefault();void act(()=>sharingOwn?importDrawings(()=>sharing.importLink(link)):sharing.join(link));}}>
  <label htmlFor="join-aquarium-link">{sharingOwn?'Import drawings from another device or address':'Open drawings shared with you'}</label>
  <input id="join-aquarium-link" type="text" autoCapitalize="characters" autoComplete="off" spellCheck={false} placeholder="5-letter code or viewing link" value={link} onChange={e=>setLink(e.target.value)} required/>
  <div className="share-link-actions">
   {!sharingOwn&&<button className="outline-button" disabled={busy||!sharing.configured}><Link size={16}/> Open shared drawings</button>}
   <button type={sharingOwn?'submit':'button'} className="outline-button" disabled={busy||!loaded||!sharing.configured} onClick={sharingOwn?undefined:e=>{if(e.currentTarget.form.reportValidity())void act(()=>importDrawings(()=>sharing.importLink(link)));}}><Download size={16}/> Import to this device</button>
  </div>
 </form>;
 return <div className="modal-backdrop" onClick={e=>{if(e.target===e.currentTarget&&!busy)onClose();}}>
  <section className="sharing-modal" role="dialog" aria-modal="true" aria-labelledby="sharing-title">
   <button className="close-button" aria-label="Close sharing" onClick={onClose}><X size={21}/></button>
   <h2 id="sharing-title">Share your drawings</h2>
   {!sharing.connection?<>
    <p>Share your Aquarium, Zoo and Christmas drawings, with their names, with anyone who has the link. Add and remove drawings from this device.</p>
    {!sharing.configured&&<p className="share-notice">Online sharing is unavailable. Drawings are saved on this device.</p>}
    <button className="primary dark" disabled={busy||!loaded||!sharing.configured} onClick={()=>act(sharing.start)}><Share2 size={17}/> Share my drawings</button>
    {linkForm}
   </>:<>
    <p>{sharing.isViewer?'These drawings come from another device. You can return to your own below.':'Type the code, copy the link or scan the QR code to open these drawings on another device.'}</p>
    <div className="share-state" role="status"><Check size={16}/>{sharingStatus(sharing)}{sharing.pending>0&&<span> · {sharing.pending} pending</span>}</div>
    {(sharing.isViewer||sharing.connection.provisioned)&&<>
     {sharing.code&&<p className="share-code" aria-label={`Viewing code ${sharing.code.split('').join(' ')}`}>{sharing.code}</p>}
     <label htmlFor="aquarium-share-link">Viewing link</label>
     <input id="aquarium-share-link" value={sharing.link} readOnly onFocus={e=>e.target.select()}/>
     <div className="share-link-actions"><button className="primary dark" onClick={copy}><Copy size={16}/> Copy link</button><button className="outline-button" disabled={sharing.status==='syncing'} onClick={()=>void sharing.refresh()}><RefreshCw size={16}/> Sync now</button></div>
     <div className="share-qr" role="img" aria-label="QR code for the viewing link" dangerouslySetInnerHTML={{__html:qr}}/>
    </>}
    {!sharing.connection.provisioned&&!sharing.isViewer&&<button className="outline-button" disabled={sharing.status==='syncing'} onClick={()=>void sharing.refresh()}><RefreshCw size={16}/> Retry sharing</button>}
    {sharing.isViewer&&<><p>Import copies to keep them on this device as your own.</p><button className="primary dark" disabled={busy||!loaded||sharing.status!=='synced'||!sharing.sharedFish.length} onClick={()=>act(()=>importDrawings(sharing.importShared))}><Download size={16}/> Import to this device</button></>}
    {sharing.ownerAquarium&&!sharing.ownerWorlds&&<><p>Only your Aquarium drawings are shared.</p><button className="outline-button" disabled={busy||!loaded||sharing.status==='syncing'} onClick={()=>act(sharing.start)}><Share2 size={16}/> Share Zoo and Christmas too</button></>}
    {sharingOwn&&sharing.connection.provisioned&&linkForm}
    <button className="text-button" onClick={()=>act(sharing.leave)}>Use my own drawings</button>
    {!sharing.isViewer&&<p className="share-footnote">Turning off syncing keeps the viewing link active. Keep this browser’s data to retain editing access.</p>}
   </>}
   {(error||sharing.error)&&<p className="form-error" role="alert">{error||sharing.error}</p>}
  </section>
 </div>;
}
