import {canvasPNG} from './scanCanvas.js';
import React,{useEffect,useRef,useState,useMemo} from 'react';
import {X,ArrowRight,ArrowLeft,Upload,Camera,PenLine,Printer,Check,RotateCw,Undo2,Eraser,Sparkles,ImagePlus,ZoomIn} from 'lucide-react';
import {ALL_TYPES,outlineSVG,faceSVG,TEMPLATE_VERSION} from './artCatalogue.js';
import FishArt,{printTemplate} from './Art.jsx';
import Aquarium from './HabitatCanvas.jsx';
import {normaliseZooReference} from './zooReference.js';
import {rectify,detectCorners,validCorners} from './scan.js';
import {SHEET,DRAWING_CORNERS} from './templateMarkers.js';

const pencilNames={'#eb6d8d':'pink','#f6b94f':'yellow','#fb8556':'orange','#71c5ae':'green','#5fa9e0':'blue','#a188cf':'purple','#35475c':'dark grey'};
const fullPage=DRAWING_CORNERS.map(([x,y])=>[x/SHEET.width,y/SHEET.height]);
const legacyPage=[[60/1120,110/860],[1060/1120,110/860],[1060/1120,750/860],[60/1120,750/860]];
function PencilCanvas({type,onDone,onError,initialArt}){
 const friend=ALL_TYPES[type].habitat==='christmas'?'friend':'animal';
 const [saving,setSaving]=useState(false);
 async function previewDrawing(){
  const source=ref.current;
  if(saving||!source)return;
  setSaving(true);
  try{
   const paper=document.createElement('canvas');paper.width=1000;paper.height=640;
   const ctx=paper.getContext('2d',{willReadFrequently:true});
   ctx.fillStyle='white';ctx.fillRect(0,0,1000,640);ctx.drawImage(source,0,0);
   const data=await canvasPNG(paper);
   if(ref.current===source)onDone(data);
  }catch{if(ref.current===source){setSaving(false);onError('The drawing could not be prepared. Please try again.');}}
 }
 const [cursor,setCursor]=useState([500,320]),[penDown,setPenDown]=useState(false);
 const ref=useRef(null),history=useRef([]),drawing=useRef(false),[colour,setColour]=useState('#eb6d8d'),[size,setSize]=useState(14),[eraser,setEraser]=useState(false),[canUndo,setCanUndo]=useState(false);
 useEffect(()=>{const c=ref.current,g=c.getContext('2d',{willReadFrequently:true});g.clearRect(0,0,1000,640);const im=new Image();im.onload=()=>g.drawImage(im,0,0);im.src=initialArt||'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="640">${ALL_TYPES[type].habitat==='christmas'?outlineSVG(type):faceSVG(type)}</svg>`);return()=>{im.onload=null;};},[type,initialArt]);
 function position(e){const b=ref.current.getBoundingClientRect();return[(e.clientX-b.left)*1000/b.width,(e.clientY-b.top)*640/b.height];}
 function down(e){e.preventDefault();const c=ref.current,g=c.getContext('2d');history.current.push(g.getImageData(0,0,1000,640));if(history.current.length>25)history.current.shift();setCanUndo(true);drawing.current=true;c.setPointerCapture(e.pointerId);const [x,y]=position(e);g.beginPath();g.strokeStyle=eraser?'white':colour;g.lineWidth=size;g.lineCap='round';g.lineJoin='round';g.moveTo(x,y);g.lineTo(x+.01,y);g.stroke();}
 function move(e){if(!drawing.current)return;const g=ref.current.getContext('2d'),[x,y]=position(e);g.lineTo(x,y);g.stroke();}
 function undo(){const im=history.current.pop();if(im)ref.current.getContext('2d').putImageData(im,0,0);setCanUndo(!!history.current.length);}
 function pencilKey(e){
  if(e.altKey||e.metaKey||e.ctrlKey)return;
  const g=ref.current.getContext('2d');
  if(e.key===' '){
   e.preventDefault();if(e.repeat)return;
   if(!penDown){history.current.push(g.getImageData(0,0,1000,640));if(history.current.length>25)history.current.shift();setCanUndo(true);}
   setPenDown(!penDown);return;
  }
  const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
  if(!delta)return;
  e.preventDefault();const step=e.shiftKey?20:4;
  const next=cursor.map((v,i)=>Math.min(i?639:999,Math.max(0,v+delta[i]*step)));
  if(penDown){g.beginPath();g.lineCap='round';g.strokeStyle=eraser?'white':colour;g.lineWidth=size;g.moveTo(...cursor);g.lineTo(...next);g.stroke();}
  setCursor(next);
 }
 return <div className="draw-workspace"><div className="drawing-tools"><div className="swatches">{['#eb6d8d','#f6b94f','#fb8556','#71c5ae','#5fa9e0','#a188cf','#35475c'].map(c=><button key={c} aria-label={`Use ${pencilNames[c]} pencil`} aria-pressed={colour===c&&!eraser} className={colour===c&&!eraser?'selected':''} style={{background:c}} onClick={()=>{setColour(c);setEraser(false);}}/>)}<input type="color" value={colour} aria-label="Choose a custom pencil colour" onChange={e=>{setColour(e.target.value);setEraser(false);}}/></div><label className="brush-size">Pencil size<input aria-label="Pencil size" type="range" min="3" max="50" value={size} onChange={e=>setSize(+e.target.value)}/></label><button className={`tool-button ${eraser?'selected':''}`} title="Eraser" aria-label="Eraser" aria-pressed={eraser} onClick={()=>setEraser(v=>!v)}><Eraser size={18}/></button><button className="tool-button" aria-label="Undo stroke" title="Undo stroke" disabled={!canUndo} onClick={undo}><Undo2 size={18}/></button></div><div className="pencil-surface"><canvas tabIndex={0} aria-describedby="pencil-key-help" onKeyDown={pencilKey} onBlur={()=>setPenDown(false)} ref={ref} width="1000" height="640" aria-label={'Draw colours and handwriting on your '+friend} className="drawing-canvas" style={{backgroundColor:'white',backgroundImage:`url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="640">${outlineSVG(type)}</svg>`)}")`,backgroundSize:'100% 100%'}} onPointerDown={down} onPointerMove={move} onPointerUp={()=>drawing.current=false} onPointerCancel={()=>drawing.current=false}/><span aria-hidden="true" className={'pencil-cursor'+(penDown?' marking':'')} style={{left:cursor[0]/10+'%',top:cursor[1]/6.4+'%'}}/></div><small id="pencil-key-help" className="pencil-key-help">Use arrows to move the pencil. Space lowers or lifts it. Hold Shift for larger steps.</small><button className="primary dark" disabled={saving} onClick={previewDrawing}>See my {friend} in 3D <ArrowRight size={17}/></button></div>;
}
function Alignment({image,points,setPoints}){
 const box=useRef(null),drag=useRef(null);const names=['Top left','Top right','Bottom right','Bottom left'];
 const adjust=(i,x,y)=>setPoints(p=>p.map((v,j)=>i===j?[Math.min(1,Math.max(0,x)),Math.min(1,Math.max(0,y))]:v));
 const move=e=>{if(drag.current===null)return;const b=box.current.getBoundingClientRect();adjust(drag.current,(e.clientX-b.left)/b.width,(e.clientY-b.top)/b.height);};
 return <div ref={box} className="scan-image" style={{width:Math.min(550,340*image.naturalWidth/image.naturalHeight)}} onPointerMove={move} onPointerUp={()=>drag.current=null} onPointerCancel={()=>drag.current=null}><img src={image.src} alt="Your uploaded drawing with adjustable page corners" draggable={false}/><svg viewBox="0 0 100 100" preserveAspectRatio="none" className="scan-overlay"><path d={`M0 0H100V100H0Z M${points.map(p=>`${p[0]*100} ${p[1]*100}`).join('L')}Z`} fill="rgba(8,29,34,.48)" fillRule="evenodd"/><polygon points={points.map(p=>`${p[0]*100},${p[1]*100}`).join(' ')} fill="none" stroke="#91e4c8" strokeWidth=".6" vectorEffect="non-scaling-stroke"/></svg>{points.map(([x,y],i)=><button key={i} aria-label={`${names[i]} alignment corner`} className="corner-handle" style={{left:`${x*100}%`,top:`${y*100}%`}} onPointerDown={e=>{e.preventDefault();drag.current=i;e.currentTarget.setPointerCapture(e.pointerId);}} onKeyDown={e=>{const d=.004;if(e.key==='ArrowLeft'){e.preventDefault();adjust(i,x-d,y);}if(e.key==='ArrowRight'){e.preventDefault();adjust(i,x+d,y);}if(e.key==='ArrowUp'){e.preventDefault();adjust(i,x,y-d);}if(e.key==='ArrowDown'){e.preventDefault();adjust(i,x,y+d);}}}>{i+1}</button>)}</div>;
}
export default function ZooCreator({initialType,onClose,onRelease,notify,shared=false,habitat="zoo",createScene}){
 const christmas=habitat==="christmas";
 const TYPES=useMemo(()=>Object.fromEntries(Object.entries(ALL_TYPES).filter(([,t])=>t.habitat===habitat)),[habitat]);
 const first=Object.keys(TYPES)[0],friend=christmas?'friend':'animal',defaultName=christmas?'My Christmas friend':'My little animal';
 const [draft,setDraft]=useState(null);
 const [referenceLayout,setReferenceLayout]=useState(false);
 const [type,setType]=useState(initialType||''),[step,setStep]=useState(1),[mode,setMode]=useState(''),[image,setImage]=useState(null),[points,setPoints]=useState(fullPage),[artwork,setArtwork]=useState(''),[name,setName]=useState(''),[artist,setArtist]=useState(''),[processing,setProcessing]=useState(false),[detected,setDetected]=useState(false),[previewReady,setPreviewReady]=useState(false),[error,setError]=useState(''),[identification,setIdentification]=useState(null);const input=useRef(null),camera=useRef(null);
 const modelVersion=identification?.modelVersion||(mode==='align'&&referenceLayout&&type==='lion'?2:TYPES[type]?.modelVersion);
 const previewFish=useMemo(()=>[{id:'preview',type,modelVersion,name:name||defaultName,artwork,templateLines:mode==='draw'?false:undefined}], [type,artwork,mode,modelVersion]);
 useEffect(()=>{document.body.style.overflow='hidden';return()=>{document.body.style.overflow='';};},[]);
 async function upload(file){if(!file)return;setReferenceLayout(false);setError('');if(!['image/png','image/jpeg','image/webp'].includes(file.type)){setError('Please use a JPG, PNG or WebP photo. For HEIC photos, export a JPG first.');return;}if(file.size>20*1024*1024){setError('That photo is a little too big. Please choose one smaller than 20 MB.');return;}
  setProcessing(true);
  try{const {decodeScanPhoto,identifyTemplate,rotatePhoto}=await import('./identifyTemplate.js');const scanner=christmas?await import('./christmasScan.js'):null;const photo=await decodeScanPhoto(file,scanner?.resizeChristmasPhoto);const identify=scanner?.identifyChristmas??identifyTemplate;let result=await identify(photo);const upright=result.status==='identified'?await (scanner?.rotateChristmasPhoto??rotatePhoto)(photo,-result.quarterTurns):photo;
   if(upright!==photo)result=await identify(upright);
   if(result.status==='identified'&&!TYPES[result.type])throw new Error(`Please choose a ${christmas?'Christmas friend':'zoo animal'} sheet for this habitat.`);
   const corners=result.corners||(result.method==='qr'?detectCorners(upright):null);
   // The automatic path must not paint and discard a full-size alignment
   // editor while the worker straightens the page. Keep the same coordinates
   // for “Adjust alignment” and for recovery if rectification fails.
   try{
    if(result.alignment==='automatic'){
     const paper=christmas?await scanner.christmasPaper(upright,corners,result.type,true):rectify(upright,corners).toDataURL('image/png');
     setArtwork(paper);setPreviewReady(false);setStep(2);
    }
   }finally{
    setIdentification(result);setType(result.status==='identified'?result.type:(type||''));
    setImage(upright);setPoints(corners||(result.version===4?legacyPage:fullPage));setDetected(!!corners);setMode('align');
   }}
  catch(e){setError(e.message);}finally{setProcessing(false);}}
 function changePoints(next){setPoints(next);setDetected(false);setIdentification(value=>value?{...value,alignment:'manual'}:value);}
 async function rotate(){setProcessing(true);try{const {identifyTemplate,rotatePhoto}=await import('./identifyTemplate.js');const scanner=christmas?await import('./christmasScan.js'):null;const i=await (scanner?.rotateChristmasPhoto??rotatePhoto)(image);const result=await (scanner?.identifyChristmas??identifyTemplate)(i);setImage(i);setIdentification({...result,alignment:'manual'});const p=result.corners||(result.method==='qr'?detectCorners(i):null);setPoints(p||(result.version===4?legacyPage:referenceLayout?[[0,0],[1,0],[1,1],[0,1]]:fullPage));setDetected(!!p);}catch(e){setError(e.message);}finally{setProcessing(false);}}
 async function makePreview(){if(!type||['unsupported','conflict'].includes(identification?.status))return;if(!validCorners(points)){setError('Place the corners clockwise around the page, without crossing the edges.');return;}setProcessing(true);setError('');await new Promise(resolve=>setTimeout(resolve,40));try{if(christmas)setArtwork(await (await import('./christmasScan.js')).christmasPaper(image,points,type,false));else{const c=rectify(image,points);setArtwork((referenceLayout?normaliseZooReference(c,type):c).toDataURL('image/png'));}setPreviewReady(false);setStep(2);}catch(e){setError(e.message);}finally{setProcessing(false);}}
 async function release(){setProcessing(true);setError('');try{await onRelease({id:crypto.randomUUID(),name:name.trim()||defaultName,artist:artist.trim(),type,habitat,modelVersion,artwork,templateLines:mode==='draw'?false:undefined,templateVersion:TEMPLATE_VERSION,createdAt:Date.now()});}catch(e){setError(e.message);setProcessing(false);}}
 return <div className="modal-backdrop" onClick={e=>{if(e.target===e.currentTarget)onClose();}}><section className="creator-modal" role="dialog" aria-modal="true" aria-labelledby="creator-title"><div className="modal-top"><button className="close-button" aria-label={'Close '+friend+' creator'} onClick={onClose}><X size={21}/></button></div><div className="stepper">{['Drawing','Preview'].map((s,i)=><React.Fragment key={s}><span className={(step===2?1:0)===i?'active':(step===2?1:0)>i?'complete':''}><b>{(step===2?1:0)>i?<Check size={13}/>:i+1}</b>{s}</span>{i<1&&<i/>}</React.Fragment>)}</div>
 <h2 id="creator-title">{step===0?(christmas?'Choose a Christmas friend':'Choose an animal'):step===1?(mode==='align'?'Align your photo':mode==='draw'?'Draw your '+friend:christmas?'Add a Christmas friend':'Add an animal'):'Preview your '+friend}</h2>{step===1&&mode==='align'&&<p className="modal-intro">{referenceLayout?'Place the four circles on the outside corners of the whole square page.':identification?.version===4?'Place the four circles on the outside corners of the black alignment squares.':'Place the four circles on the corners of the drawing rectangle, inside the patterned markers.'}</p>}

 {step===0&&<><div className="type-grid">{Object.entries(TYPES).map(([key,t],i)=><button key={key} className={`type-card tone-${i} ${type===key?'chosen':''}`} onClick={()=>setType(key)}><span className="type-check">{type===key?<Check size={15}/>:null}</span><FishArt fish={{type:key,palette:i,name:''}}/><strong>{t.label}</strong></button>)}</div><div className="modal-footer"><button className="primary dark" disabled={!type} onClick={()=>{setStep(1);setMode('draw');}}>Start colouring <ArrowRight size={17}/></button></div></>}
 {step===1&&<><input ref={input} className="sr-only" type="file" accept="image/jpeg,image/png,image/webp" aria-label={christmas?"Upload coloured Christmas template":"Upload coloured animal template"} onChange={e=>{upload(e.target.files[0]);e.target.value='';}}/><input ref={camera} className="sr-only" type="file" accept="image/jpeg,image/png,image/webp" capture="environment" aria-label={'Take a photo of your '+friend} onChange={e=>{upload(e.target.files[0]);e.target.value='';}}/>
 {!mode&&<><div className="source-grid"><button className="source-card" disabled={processing} onClick={()=>input.current.click()}><span className="source-icon mint"><Upload size={26}/></span><span className="source-action">{processing?'Reading your drawing…':'Upload a drawing'} <ArrowRight size={16}/></span><small>JPG, PNG or WebP · up to 20 MB</small></button><button className="source-card" disabled={processing} onClick={()=>{setType(type||first);setStep(0);setMode('');setImage(null);setIdentification(null);}}><span className="source-icon peach"><PenLine size={26}/></span><span className="source-action">Draw right here <ArrowRight size={16}/></span></button></div><div className="upload-extras"><button className="text-button" disabled={processing} onClick={()=>camera.current.click()}><Camera size={16}/> Take a photo</button><button className="text-button" onClick={()=>{try{printTemplate(type||first);}catch(e){notify(e.message);}}}><Printer size={16}/> {christmas?'Print a Christmas template':'Print an animal template'}</button></div><div className="paper-tip"><p>Photograph the whole template in good light. Keep all four patterned corner markers visible and the paper flat.</p></div></>}
 {mode==='draw'&&<PencilCanvas type={type} initialArt={christmas&&draft?.type===type?draft.art:undefined} onError={setError} onDone={art=>{if(christmas)setDraft({type,art});setArtwork(art);setPreviewReady(false);setStep(2);}}/>}
 {mode==='align'&&image&&<div className="align-workspace"><div className="template-identification" role="status">
 {identification?.status==='identified'?<><Check size={18}/><div><strong>{TYPES[type]?.label} recognised</strong>{identification.method==='markers'&&identification.alignment==='review'&&<p>{identification.markerCount<4?`We found ${identification.markerCount} of 4 markers. Retake the photo with all corners visible, or check the alignment below.`:'The photo needs an alignment check. Keep the sheet flat and all four markers sharp.'}</p>}</div></>:identification?.status==='unsupported'?<p>This sheet uses an unsupported template code. Please print a current colouring sheet.</p>:identification?.status==='conflict'?<p>The markers do not describe one complete sheet. Please photograph one sheet at a time.</p>:<div><strong>No readable template markers</strong><p>Photograph all four patterned corners, or choose the matching model and align the drawing manually. Older QR sheets still work.</p><label>Matching {friend} model<select aria-label={'Matching '+friend+' model'} value={type} onChange={e=>setType(e.target.value)}><option value="">Choose a model…</option>{Object.entries(TYPES).map(([key,t])=><option key={key} value={key}>{t.label}</option>)}</select></label>{!christmas&&<label className="reference-layout"><input type="checkbox" checked={referenceLayout} onChange={e=>{setReferenceLayout(e.target.checked);if(e.target.checked)changePoints([[0,0],[1,0],[1,1],[0,1]]);}}/> This is one of the original square animal templates</label>}{referenceLayout&&<p>Place the four corners around the whole square page. We’ll fit the drawing to its model without stretching it.</p>}</div>}
 </div><Alignment image={image} points={points} setPoints={changePoints}/><div className="alignment-tools"><span className="alignment-status"><Check size={14}/>{detected?'Check the drawing rectangle.':'Manual alignment: position the four drawing corners.'}</span><button className="text-button" disabled={processing} onClick={rotate}><RotateCw size={15}/> Rotate</button><button className="text-button" onClick={()=>changePoints([[0,0],[1,0],[1,1],[0,1]])}>Whole image</button><button className="text-button" onClick={()=>{changePoints(identification?.version===4?legacyPage:fullPage);}}>Full page</button></div><div className="modal-footer"><button className="text-button" onClick={()=>input.current.click()}><ImagePlus size={17}/> Choose another photo</button><button className="primary dark" disabled={processing||!type||!validCorners(points)||['unsupported','conflict'].includes(identification?.status)} onClick={makePreview}>{processing?'Bringing it to life…':'Preview my '+friend} <ArrowRight size={17}/></button></div></div>}
 <button className="back-link" onClick={()=>{if(mode){setMode('');setError('');}else {setType(type||first);setStep(0);}}}><ArrowLeft size={15}/>{mode?'Choose another way':'Choose a friend to draw'}</button></>}
 {step===2&&<>{image&&identification?.alignment==='automatic'&&<p className="modal-intro" role="status">Automatically aligned from all four corner markers.</p>}<div className="review-grid"><div className="review-preview"><Aquarium createScene={createScene} habitatLabel={christmas?"Little North Pole":"the zoo"} fish={previewFish} preview onReady={()=>setPreviewReady(true)}/></div><div className="name-form"><label htmlFor="fish-name">What’s your {friend} called?</label><input id="fish-name" autoCorrect="off" autoCapitalize="none" spellCheck={false} placeholder={christmas?"Holly, Pippin, Frosty…":"Sunny, Stripes, Captain Wings…"} maxLength={24} value={name} onChange={e=>setName(e.target.value)}/><label htmlFor="artist-name">Made by <span>(optional)</span></label><input id="artist-name" autoCorrect="off" autoCapitalize="none" spellCheck={false} placeholder="Your little artist’s name" maxLength={24} value={artist} onChange={e=>setArtist(e.target.value)}/><div className="privacy-note"><Check size={16}/><p>{shared?'Saved on this device and shared online with your zoo.':'Your drawings stay on this device.'}{!shared&&<><br/>No accounts, no uploads to a server.</>}</p></div><button className="primary dark release-button" disabled={processing||!previewReady} onClick={release}>{processing?'Joining…':christmas?'Visit Little North Pole':'Let my animal explore'} <Sparkles size={17}/></button></div></div><button className="back-link" onClick={()=>setStep(1)}><ArrowLeft size={15}/>{image?'Adjust alignment':'Back to my drawing'}</button></>}
 {error&&<p role="alert" className="form-error">{error}</p>}
 </section></div>;
}
