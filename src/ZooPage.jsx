import React,{useEffect,useMemo,useRef,useState} from 'react';
import {Plus,Pause,Play,Camera,Maximize,Minimize,Leaf,Printer,Download,ArrowRight,X,Trash2,Volume2,VolumeX,Gift,Snowflake} from 'lucide-react';
import {stageIsFullscreen,toggleStageFullscreen} from './stageFullscreen.js';
import Zoo from './HabitatCanvas.jsx';
import PatrolControls from './PatrolControls.jsx';
import ZooCreator from './ZooCreator.jsx';
import FishArt,{printTemplate,downloadTemplate} from './Art.jsx';
import {ALL_TYPES as TYPES} from './artCatalogue.js';
import {loadFish,saveFish,removeFish} from './storage.js';
const names={zebra:'Stripes',lion:'Sunny',pangolin:'Pip',elephant:'Willow',buffalo:'Bruno',rhino:'Pebble',butterfly:'Flutter',eagle:'Sky',
 santa:'Santa',reindeer:'Juniper',snowman:'Frosty',elf:'Pippin',penguin:'Pudding',polarbear:'Marshmallow',gingerbread:'Ginger',snowyowl:'Luna'};
export default function ZooPage({notify,habitat='zoo',createScene,savedOutline,rewardsLayer}){
 const christmas=habitat==='christmas',title=christmas?'Little North Pole':'Little zoo';
 const types=useMemo(()=>Object.entries(TYPES).filter(([,t])=>t.habitat===habitat),[habitat]);
 const samples=useMemo(()=>types.map(([type,t],i)=>({id:`${habitat}-sample-${type}`,type,name:names[type],habitat,modelVersion:t.modelVersion,palette:i%6})),[types,habitat]);
 const hiddenKey=`little-${habitat}-hidden`;
 const [tab,setTab]=useState('habitat'),[custom,setCustom]=useState([]),[hidden,setHidden]=useState(()=>{try{return JSON.parse(localStorage.getItem(hiddenKey)||'[]');}catch{return[];}}),[creator,setCreator]=useState(null),[detail,setDetail]=useState(null),[paused,setPaused]=useState(false),[feed,setFeed]=useState(0),[arrival,setArrival]=useState(null),[cinema,setCinema]=useState(false),[loaded,setLoaded]=useState(false);const stage=useRef(),engine=useRef();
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
  const ctx=safariAudio.current;if(!christmas||!safariSound||tab!=='habitat'||!ctx)return;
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
 const animals=useMemo(()=>[...custom,...samples].filter(a=>!hidden.includes(a.id)),[custom,hidden,samples]);
 useEffect(()=>{let alive=true;loadFish().then(list=>{if(alive)setCustom(list.filter(f=>TYPES[f.type]?.habitat===habitat));}).catch(()=>notify('Saved friends could not be loaded.')).finally(()=>{if(alive)setLoaded(true);});return()=>{alive=false;};},[]);
 useEffect(()=>{const f=()=>setCinema(stageIsFullscreen(stage.current));document.addEventListener('fullscreenchange',f);return()=>document.removeEventListener('fullscreenchange',f);},[]);
 useEffect(()=>{if(!creator&&!detail)return;const prior=document.activeElement;const focusFrame=requestAnimationFrame(()=>document.querySelector('[role="dialog"] button')?.focus());const key=e=>{if(e.key==='Escape'){setCreator(null);setDetail(null);}if(e.key==='Tab'){const nodes=[...document.querySelectorAll('[role="dialog"] button:not(:disabled),[role="dialog"] input,[role="dialog"] select,[role="dialog"] a[href],[role="dialog"] [tabindex="0"]')].filter(e=>e.getClientRects().length);if(e.shiftKey&&document.activeElement===nodes[0]){e.preventDefault();nodes.at(-1)?.focus();}else if(!e.shiftKey&&document.activeElement===nodes.at(-1)){e.preventDefault();nodes[0]?.focus();}}};document.addEventListener('keydown',key);return()=>{cancelAnimationFrame(focusFrame);document.removeEventListener('keydown',key);prior?.focus();};},[creator,detail]);
 async function release(a){await saveFish(a);setCustom(v=>[a,...v]);setArrival(a.id);setCreator(null);setTab('habitat');setPaused(false);notify(`${a.name} is exploring ${christmas?'Little North Pole':'the zoo'}!`);}
 async function remove(a){try{if(a.id.startsWith(habitat+'-sample-')){const next=[...hidden,a.id];localStorage.setItem(hiddenKey,JSON.stringify(next));setHidden(next);}else{await removeFish(a.id);setCustom(v=>v.filter(x=>x.id!==a.id));}setDetail(null);}catch{notify('Couldn’t remove this animal. Please try again.');}}
 async function fullscreen(){try{await toggleStageFullscreen(stage.current);}catch{notify('Full screen is not available in this browser.');}}
 async function capture(){
  const scene=engine.current;if(!scene)return;
  try{
   const blob=scene.captureBlob?await scene.captureBlob():null;
   const url=blob?URL.createObjectURL(blob):scene.capture();
   const a=document.createElement('a');a.href=url;a.download=christmas?'my-little-north-pole.png':'my-little-zoo.png';a.click();
   if(blob)setTimeout(()=>URL.revokeObjectURL(url),1000);
   notify('Picture saved.');
  }catch{notify('The picture could not be saved. Please try again.');}
 }
 return <div className={christmas?"zoo-page christmas-page":"zoo-page"}><div className="zoo-heading"><div>{!christmas&&<span className="zoo-eyebrow">A WORLD OF LITTLE WONDERS</span>}<h1>{title}<span>.</span></h1><p>{christmas?'Colour a friend, then fly the sleigh to share candy canes.':'Your imagination, out in the wild.'}</p></div><button className="primary" disabled={!loaded} onClick={()=>setCreator({})}><Plus size={17}/> {christmas?'Bring a friend to life':'Bring an animal to life'}</button></div>
 <div className="zoo-tabs" role="group" aria-label={christmas?"Christmas views":"Zoo views"}>{[['habitat',christmas?'Snowy village':'The habitat'],['templates',christmas?'Christmas colouring sheets':'Animal colouring sheets'],['collection',`${christmas?"My Christmas friends":"My animals"} · ${animals.length}`]].map(([key,label])=><button key={key} aria-pressed={tab===key} className={tab===key?'active':''} onClick={()=>setTab(key)}>{label}</button>)}</div>
 {tab==='habitat'&&<><section ref={stage} className={`aquarium-stage zoo-stage ${cinema?'cinema':''}`} aria-label={christmas?"Your Little North Pole habitat":"Your Little Zoo habitat"}><Zoo createScene={createScene} habitatLabel={title} fish={animals} suspended={!!(creator||detail)} paused={paused} feedSignal={feed} arrivalId={arrival} onArrivalStarted={()=>{}} controlRef={engine} onPreparation={setPreparing} onTap={()=>setPaused(false)}/><PatrolControls RewardsLayer={rewardsLayer} preparing={christmas&&preparing} safari={!christmas} christmas={christmas} stageRef={stage} controlRef={engine} unpause={()=>setPaused(false)} blocked={!!(creator||detail)} audio={safariAudio} sound={safariSound} toggleSound={toggleSafariSound}/><div className="zoo-scene-label"><span className="live-dot"/> {christmas?'WORKSHOP VILLAGE':'THE GREEN MEADOW'}<small>{animals.length} {christmas?'Christmas friends':'little explorers'}</small></div><div className="stage-top"><div className="stage-top-actions"><button className="glass-icon" aria-label={(cinema?'Exit full-screen ':'Enter full-screen ')+habitat} onClick={fullscreen}>{cinema?<Minimize size={17}/>:<Maximize size={17}/>}</button></div></div><div className="stage-bottom"><div className="ocean-controls"><button aria-label={(paused?'Play ':'Pause ')+habitat} onClick={()=>setPaused(v=>!v)}>{paused?<Play size={15}/>:<Pause size={15}/>} {paused?'Play':'Pause'}</button><i/><button onClick={()=>{setFeed(v=>v+1);setPaused(false);}}>{christmas?<Gift size={16}/>:<Leaf size={16}/>} {christmas?'Gather for treats':'Feed animals'}</button></div><div className="stage-utilities">{christmas&&<button className="glass-icon" aria-label={safariSound?"Mute winter chimes":"Play winter chimes"} aria-pressed={safariSound} onClick={toggleSafariSound}>{safariSound?<Volume2 size={17}/>:<VolumeX size={17}/>}</button>}<button className="glass-icon" aria-label={'Save '+habitat+' picture'} onClick={capture}><Camera size={17}/></button></div></div></section><div className="zoo-caption"><span>{christmas?<Snowflake size={14}/>:<Leaf size={14}/>} {christmas?'Santa’s workshop':'A little room to roam. A whole sky to explore.'}</span><span>{christmas?'Tap a friend to say hello · Tap the snow to gather':'Tap an animal to say hello · Tap the meadow to gather'}</span></div></>}
 {tab==='templates'&&christmas&&<div className="template-buttons"><a className="outline-button" href="/templates/little-north-pole-colouring-pack.pdf" download><Download size={16}/> Download all 8 sheets · PDF</a><a className="outline-button" href="/templates/little-north-pole-png-pack.zip" download><Download size={16}/> All 8 PNGs · ZIP</a></div>}
 {tab==='templates'&&<div className="template-grid zoo-template-grid">{types.map(([key,t],i)=><article className={`template-card tone-${i%6}`} key={key}><div className="template-art"><FishArt fish={{type:key}} plain/></div><div className="template-info"><h2>{t.label}</h2><div className="template-buttons"><button className="primary dark" onClick={()=>{try{printTemplate(key);}catch(e){notify(e.message);}}}><Printer size={15}/> Print sheet</button><button className="outline-button" onClick={()=>downloadTemplate(key)}><Download size={15}/> SVG</button>{christmas&&<a className="outline-button" href={`/templates/${key}.png`} download>PNG</a>}</div><button className="text-button upload-template" onClick={()=>setCreator({initialType:key})}>I’ve coloured this one <ArrowRight size={15}/></button></div></article>)}</div>}
 {tab==='collection'&&<div className="fish-grid">{animals.map((a,i)=><button key={a.id} className={`collection-card tone-${i%6}`} onClick={()=>setDetail(a)}><div className="collection-art"><FishArt fish={a} definition={savedOutline?.(a)}/></div><div className="collection-info"><div><h2>{a.name}</h2><p>{TYPES[a.type].label}{a.artist?` · ${a.artist}`:''}</p></div><ArrowRight size={17}/></div></button>)}{!animals.length&&<p className="empty-state">{christmas?'Your village is ready for its first friend.':'Your zoo is ready for its first animal.'}</p>}</div>}
 {creator&&<ZooCreator habitat={habitat} createScene={createScene} initialType={creator.initialType} onClose={()=>setCreator(null)} onRelease={release} notify={notify}/>}
 {detail&&<div className="modal-backdrop"><section className="detail-modal" role="dialog" aria-modal="true" aria-labelledby="animal-detail-title"><button className="close-button" aria-label="Close animal details" onClick={()=>setDetail(null)}><X size={20}/></button><div className="detail-preview"><Zoo createScene={createScene} habitatLabel={title} fish={[detail]} preview habitatPortrait/></div><h2 id="animal-detail-title">Hello, {detail.name}!</h2><p>{TYPES[detail.type].label}</p><button className="text-button danger" onClick={()=>remove(detail)}><Trash2 size={15}/> Remove animal</button></section></div>}
 </div>;
}
