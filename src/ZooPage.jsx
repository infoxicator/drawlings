import React,{useEffect,useMemo,useRef,useState} from 'react';
import {ArrowUpRight,Download,Gift,Leaf,Trash2,X} from 'lucide-react';
import StageControls from './StageControls.jsx';
import {ColouringSheets,WorldToolbar} from './WorldUI.jsx';
import useDialog from './useDialog.js';
import Zoo from './HabitatCanvas.jsx';
import PatrolControls from './PatrolControls.jsx';
import ZooCreator from './ZooCreator.jsx';
import FishArt from './Art.jsx';
import {ALL_TYPES as TYPES} from './artCatalogue.js';
import {loadFish,saveFish,removeFish} from './storage.js';
import {createAnimalSamples} from './animalSamples.js';
export default function ZooPage({notify,habitat='zoo',createScene,savedOutline,rewardsLayer,tab,setTab,guideOpen,onGuide,sharing,shareButton,imports}){
 const christmas=habitat==='christmas',title=christmas?'the snowy village':'the zoo';
 const types=useMemo(()=>Object.entries(TYPES).filter(([,t])=>t.habitat===habitat),[habitat]);
 const samples=useMemo(()=>createAnimalSamples(habitat,types),[types,habitat]);
 const hiddenKey=`little-${habitat}-hidden`;
 const [custom,setCustom]=useState([]),[hidden,setHidden]=useState(()=>{try{return JSON.parse(localStorage.getItem(hiddenKey)||'[]');}catch{return[];}}),[creator,setCreator]=useState(null),[detail,setDetail]=useState(null),[paused,setPaused]=useState(false),[feed,setFeed]=useState(0),[arrival,setArrival]=useState(null),[loaded,setLoaded]=useState(false);const stage=useRef(),engine=useRef();
 const [preparing,setPreparing]=useState(false);
 const [safariSound,setSafariSound]=useState(false),safariAudio=useRef(null),audioTransition=useRef(Promise.resolve());
 async function closeAudio(ctx){
  if(!ctx)return;
  if(safariAudio.current===ctx)safariAudio.current=null;
  await audioTransition.current.catch(()=>{});
  await ctx.close().catch(()=>{});
 }
 useEffect(()=>()=>{void closeAudio(safariAudio.current);},[]);
 async function toggleSafariSound(){
  if(safariAudio.current){
   const audio=safariAudio.current;setSafariSound(false);await closeAudio(audio);return;
  }
  const Audio=window.AudioContext||window.webkitAudioContext;
  if(!Audio)return;
  let audio;
  try{
   audio=new Audio();safariAudio.current=audio;audioTransition.current=audio.resume();await audioTransition.current;
   if(safariAudio.current===audio)setSafariSound(true);
  }catch{
   if(safariAudio.current===audio)safariAudio.current=null;
   void audio?.close().catch(()=>{});
  }
 }
 useEffect(()=>{
  const ctx=safariAudio.current;if(!christmas||!safariSound||tab!=='scene'||!ctx)return;
  const notes=[659.25,783.99,987.77,783.99,587.33,739.99,880,739.99];let i=0;
  const voices=new Map();
  function releaseVoice(voice){
   voice.onended=null;voice.disconnect();voices.get(voice).disconnect();voices.delete(voice);
  }
  function chime(){if(ctx.state!=='running')return;const t=ctx.currentTime,note=notes[i++%notes.length];
   for(const harmonic of [1,2.01]){const o=ctx.createOscillator(),gain=ctx.createGain();
    o.frequency.value=note*harmonic;gain.gain.setValueAtTime(.0001,t);gain.gain.exponentialRampToValueAtTime(.033/harmonic,t+.02);
    gain.gain.exponentialRampToValueAtTime(.0001,t+1.8);o.connect(gain);gain.connect(ctx.destination);o.start(t);o.stop(t+1.9);
    voices.set(o,gain);o.onended=()=>releaseVoice(o);}
  }
  const visibility=()=>{
   const hidden=document.hidden;
   // WebKit may complete a queued resume after close and revive the context.
   // Start each state transition only when its predecessor has settled.
   audioTransition.current=audioTransition.current.then(async()=>{
    if(ctx!==safariAudio.current)return;
    if(hidden&&ctx.state==='running')await ctx.suspend();
    if(!hidden&&ctx.state==='suspended')await ctx.resume();
   }).catch(()=>{});
  };
  document.addEventListener('visibilitychange',visibility);
  chime();const timer=setInterval(chime,1800);
  return ()=>{
   document.removeEventListener('visibilitychange',visibility);clearInterval(timer);
   for(const voice of voices.keys()){
    if(ctx.state!=='closed')voice.stop();
    releaseVoice(voice);
   }
  };
 },[christmas,safariSound,tab]);
 const animals=useMemo(()=>[...(sharing.isViewer?sharing.sharedFish.filter(a=>TYPES[a.type]?.habitat===habitat):custom),...samples].filter(a=>!hidden.includes(a.id)),[custom,hidden,samples,sharing.isViewer,sharing.sharedFish,habitat]);
 useEffect(()=>{let alive=true;loadFish().then(list=>{if(alive)setCustom(list.filter(f=>TYPES[f.type]?.habitat===habitat));}).catch(()=>notify('Saved friends could not be loaded.')).finally(()=>{if(alive)setLoaded(true);});return()=>{alive=false;};},[imports]);
 const modalOpen=!!(creator||detail);
 const rememberDialogTrigger=useDialog(modalOpen,()=>{setCreator(null);setDetail(null);});
 function openCreator(event,initialType){
  rememberDialogTrigger(event);
  setCreator({initialType});
 }
 async function release(a){if(sharing.isViewer)return;await saveFish(a,sharing.ownerWorlds);if(sharing.ownerWorlds)void sharing.refresh();setCustom(v=>[a,...v]);setArrival(a.id);setCreator(null);setTab('scene');setPaused(false);notify(`${a.name} is exploring ${title}!`);}
 async function remove(a){try{if(a.id.startsWith(habitat+'-sample-')){const next=[...hidden,a.id];localStorage.setItem(hiddenKey,JSON.stringify(next));setHidden(next);}else{if(sharing.isViewer)return;await removeFish(a.id,sharing.ownerWorlds);if(sharing.ownerWorlds)void sharing.refresh();setCustom(v=>v.filter(x=>x.id!==a.id));}setDetail(null);}catch{notify('Couldn’t remove this animal. Please try again.');}}
 async function capture(){
  const scene=engine.current;if(!scene)return;
  try{
   const blob=scene.captureBlob?await scene.captureBlob():null;
   const url=blob?URL.createObjectURL(blob):scene.capture();
   const a=document.createElement('a');a.href=url;a.download=`drawlings-${habitat}.png`;a.click();
   if(blob)setTimeout(()=>URL.revokeObjectURL(url),1000);
   notify('Picture saved.');
  }catch{notify('The picture could not be saved. Please try again.');}
 }
 const blocked=modalOpen||guideOpen;
 return <div className={christmas?'zoo-page christmas-page':'zoo-page'}>
  <div inert={modalOpen||undefined}>
   <WorldToolbar world={habitat} view={tab} onView={setTab} onGuide={onGuide} onCreate={sharing.isViewer?undefined:openCreator} createDisabled={!loaded}>{shareButton}</WorldToolbar>
   {tab==='scene'&&<section ref={stage} className="aquarium-stage zoo-stage" aria-label={christmas?'Snowy village':'Zoo meadow'}>
    <Zoo createScene={createScene} world={habitat} habitatLabel={title} fish={animals} suspended={blocked} paused={paused} feedSignal={feed} arrivalId={arrival} onArrivalStarted={id=>setArrival(current=>current===id?null:current)} controlRef={engine} onPreparation={setPreparing} onTap={()=>setPaused(false)}/>
    <PatrolControls RewardsLayer={rewardsLayer} preparing={christmas&&preparing} safari={!christmas} christmas={christmas} stageRef={stage}
     controlRef={engine} unpause={()=>setPaused(false)} blocked={blocked} audio={safariAudio} sound={safariSound} toggleSound={toggleSafariSound}/>
    <StageControls stage={stage} label={habitat} paused={paused} onPause={()=>setPaused(value=>!value)}
     feed={{Icon:christmas?Gift:Leaf,label:christmas?'Gather for treats':'Feed animals',onClick:()=>{setFeed(value=>value+1);setPaused(false);}}}
     onCapture={capture} audio={christmas?{enabled:safariSound,onToggle:toggleSafariSound,muteLabel:'Mute winter chimes',playLabel:'Play winter chimes'}:null} notify={notify}/>
   </section>}
   {tab==='templates'&&<ColouringSheets world={habitat} types={types} onCreate={loaded&&!sharing.isViewer?openCreator:undefined} notify={notify}/>}
   {tab==='collection'&&<section aria-label={christmas?'Christmas collection':'Zoo collection'}>
    {!loaded?<p className="empty-state" role="status">Loading collection…</p>:!animals.length?<p className="empty-state">{christmas?'No friends yet':'No animals yet'}</p>:
     <div className="fish-grid">{animals.map((a,i)=><button key={a.id} className={`collection-card tone-${i%6}`} onClick={event=>{rememberDialogTrigger(event);setDetail(a);}}>
      <div className="collection-art" aria-hidden="true"><FishArt fish={a} definition={savedOutline?.(a)}/></div>
      <div className="collection-info"><div><h2>{a.name}</h2><p>{TYPES[a.type].label}{a.artist?` · ${a.artist}`:''}</p></div><ArrowUpRight size={19}/></div>
     </button>)}</div>}
   </section>}
  </div>
  {creator&&<ZooCreator habitat={habitat} createScene={createScene} initialType={creator.initialType} onSheets={()=>{setCreator(null);setTab('templates');}} onClose={()=>setCreator(null)} onRelease={release} shared={!!sharing.ownerWorlds}/>}
  {detail&&<div className="modal-backdrop" onClick={event=>{if(event.target===event.currentTarget)setDetail(null);}}>
   <section className="detail-modal" role="dialog" aria-modal="true" aria-labelledby="animal-detail-title">
    <button className="close-button" aria-label={christmas?'Close friend details':'Close animal details'} onClick={()=>setDetail(null)}><X size={20}/></button>
    <div className="detail-preview"><Zoo createScene={createScene} world={habitat} habitatLabel={title} fish={[detail]} preview habitatPortrait/></div>
    <h2 id="animal-detail-title">Hello, {detail.name}!</h2><p>{TYPES[detail.type].label}</p>
    <div className="detail-actions">
     {detail.artwork&&<a className="outline-button" href={detail.artwork} download={`${detail.name}-drawing.png`}><Download size={16}/> Save drawing</a>}
     {(!sharing.isViewer||detail.id.startsWith(habitat+'-sample-'))&&<button className="text-button danger" onClick={()=>remove(detail)}><Trash2 size={15}/> {christmas?'Remove friend':'Remove animal'}</button>}
    </div>
   </section>
  </div>}
 </div>;
}
