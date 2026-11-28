import React,{useEffect,useMemo,useRef,useState} from 'react';
import {Plus,Pause,Play,Camera,Maximize,Minimize,Leaf,Printer,Download,ArrowRight,X,Trash2} from 'lucide-react';
import Zoo from './Zoo.jsx';
import PatrolControls from './PatrolControls.jsx';
import ZooCreator from './ZooCreator.jsx';
import FishArt,{printTemplate,downloadTemplate} from './Art.jsx';
import {ALL_TYPES as TYPES} from './fish.js';
import {loadFish,saveFish,removeFish} from './storage.js';
const types=Object.entries(TYPES).filter(([,t])=>t.habitat==='zoo');
const samples=types.map(([type],i)=>({id:`zoo-sample-${type}`,type,name:{zebra:'Stripes',lion:'Sunny',pangolin:'Pip',elephant:'Willow',buffalo:'Bruno',rhino:'Pebble',butterfly:'Flutter',eagle:'Sky'}[type],habitat:'zoo',modelVersion:TYPES[type].modelVersion,palette:i%6}));
export default function ZooPage({notify}){
 const [tab,setTab]=useState('habitat'),[custom,setCustom]=useState([]),[hidden,setHidden]=useState(()=>{try{return JSON.parse(localStorage.getItem('little-zoo-hidden')||'[]');}catch{return[];}}),[creator,setCreator]=useState(null),[detail,setDetail]=useState(null),[paused,setPaused]=useState(false),[feed,setFeed]=useState(0),[arrival,setArrival]=useState(null),[cinema,setCinema]=useState(false),[loaded,setLoaded]=useState(false);const stage=useRef(),engine=useRef();
 const [safariSound,setSafariSound]=useState(false),safariAudio=useRef(null);
 useEffect(()=>()=>{void safariAudio.current?.close().catch(()=>{});safariAudio.current=null;},[]);
 async function toggleSafariSound(){
  if(safariAudio.current){
   const audio=safariAudio.current;safariAudio.current=null;setSafariSound(false);await audio.close().catch(()=>{});return;
  }
  const Audio=window.AudioContext||window.webkitAudioContext;
  if(!Audio)return;
  let audio;
  try{
   audio=new Audio();safariAudio.current=audio;await audio.resume();
   if(safariAudio.current===audio)setSafariSound(true);
  }catch{
   if(safariAudio.current===audio)safariAudio.current=null;
   void audio?.close().catch(()=>{});
  }
 }
 const animals=useMemo(()=>[...custom,...samples].filter(a=>!hidden.includes(a.id)),[custom,hidden]);
 useEffect(()=>{let alive=true;loadFish().then(list=>{if(alive)setCustom(list.filter(f=>TYPES[f.type]?.habitat==='zoo'));}).catch(()=>notify('Saved animals could not be loaded.')).finally(()=>{if(alive)setLoaded(true);});return()=>{alive=false;};},[]);
 useEffect(()=>{const f=()=>setCinema(!!document.fullscreenElement);document.addEventListener('fullscreenchange',f);return()=>document.removeEventListener('fullscreenchange',f);},[]);
 useEffect(()=>{if(!creator&&!detail)return;const prior=document.activeElement;requestAnimationFrame(()=>document.querySelector('[role="dialog"] button')?.focus());const key=e=>{if(e.key==='Escape'){setCreator(null);setDetail(null);}if(e.key==='Tab'){const nodes=[...document.querySelectorAll('[role="dialog"] button:not(:disabled),[role="dialog"] input,[role="dialog"] select,[role="dialog"] a[href]')].filter(e=>e.getClientRects().length);if(e.shiftKey&&document.activeElement===nodes[0]){e.preventDefault();nodes.at(-1)?.focus();}else if(!e.shiftKey&&document.activeElement===nodes.at(-1)){e.preventDefault();nodes[0]?.focus();}}};document.addEventListener('keydown',key);return()=>{document.removeEventListener('keydown',key);prior?.focus();};},[creator,detail]);
 async function release(a){await saveFish(a);setCustom(v=>[a,...v]);setArrival(a.id);setCreator(null);setTab('habitat');setPaused(false);notify(`${a.name} is exploring the zoo!`);}
 async function remove(a){try{if(a.id.startsWith('zoo-sample-')){const next=[...hidden,a.id];localStorage.setItem('little-zoo-hidden',JSON.stringify(next));setHidden(next);}else{await removeFish(a.id);setCustom(v=>v.filter(x=>x.id!==a.id));}setDetail(null);}catch{notify('Couldn’t remove this animal. Please try again.');}}
 async function fullscreen(){try{if(document.fullscreenElement)await document.exitFullscreen();else await stage.current.requestFullscreen();}catch{notify('Full screen is not available in this browser.');}}
 function capture(){const data=engine.current?.capture();if(!data)return;const a=document.createElement('a');a.href=data;a.download='my-little-zoo.png';a.click();notify('Zoo picture saved.');}
 return <div className="zoo-page"><div className="zoo-heading"><div><span className="zoo-eyebrow">A WORLD OF LITTLE WONDERS</span><h1>Little zoo<span>.</span></h1><p>Your imagination, out in the wild.</p></div><button className="primary" disabled={!loaded} onClick={()=>setCreator({})}><Plus size={17}/> Bring an animal to life</button></div>
 <div className="zoo-tabs" role="group" aria-label="Zoo views">{[['habitat','The habitat'],['templates','Animal colouring sheets'],['collection',`My animals · ${animals.length}`]].map(([key,label])=><button key={key} aria-pressed={tab===key} className={tab===key?'active':''} onClick={()=>setTab(key)}>{label}</button>)}</div>
 {tab==='habitat'&&<><section ref={stage} className={`aquarium-stage zoo-stage ${cinema?'cinema':''}`} aria-label="Your Little Zoo habitat"><Zoo fish={animals} suspended={!!(creator||detail)} paused={paused} feedSignal={feed} arrivalId={arrival} onArrivalStarted={()=>{}} controlRef={engine} onTap={()=>setPaused(false)}/><PatrolControls safari stageRef={stage} controlRef={engine} unpause={()=>setPaused(false)} blocked={!!(creator||detail)} audio={safariAudio} sound={safariSound} toggleSound={toggleSafariSound}/><div className="zoo-scene-label"><span className="live-dot"/> THE GREEN MEADOW<small>{animals.length} little explorers</small></div><div className="stage-top"><div className="stage-top-actions"><button className="glass-icon" aria-label={cinema?'Exit full-screen zoo':'Enter full-screen zoo'} onClick={fullscreen}>{cinema?<Minimize size={17}/>:<Maximize size={17}/>}</button></div></div><div className="stage-bottom"><div className="ocean-controls"><button aria-label={paused?'Play zoo':'Pause zoo'} onClick={()=>setPaused(v=>!v)}>{paused?<Play size={15}/>:<Pause size={15}/>} {paused?'Play':'Pause'}</button><i/><button onClick={()=>{setFeed(v=>v+1);setPaused(false);}}><Leaf size={16}/> Feed animals</button></div><button className="glass-icon" aria-label="Save zoo picture" onClick={capture}><Camera size={17}/></button></div></section><div className="zoo-caption"><span><Leaf size={14}/> A little room to roam. A whole sky to explore.</span><span>Tap an animal to say hello · Tap the meadow to gather</span></div></>}
 {tab==='templates'&&<div className="template-grid zoo-template-grid">{types.map(([key,t],i)=><article className={`template-card tone-${i%6}`} key={key}><div className="template-art"><FishArt fish={{type:key}} plain/></div><div className="template-info"><h2>{t.label}</h2><div className="template-buttons"><button className="primary dark" onClick={()=>{try{printTemplate(key);}catch(e){notify(e.message);}}}><Printer size={15}/> Print sheet</button><button className="outline-button" onClick={()=>downloadTemplate(key)}><Download size={15}/> SVG</button></div><button className="text-button upload-template" onClick={()=>setCreator({initialType:key})}>I’ve coloured this one <ArrowRight size={15}/></button></div></article>)}</div>}
 {tab==='collection'&&<div className="fish-grid">{animals.map((a,i)=><button key={a.id} className={`collection-card tone-${i%6}`} onClick={()=>setDetail(a)}><div className="collection-art"><FishArt fish={a}/></div><div className="collection-info"><div><h2>{a.name}</h2><p>{TYPES[a.type].label}{a.artist?` · ${a.artist}`:''}</p></div><ArrowRight size={17}/></div></button>)}{!animals.length&&<p className="empty-state">Your zoo is ready for its first animal.</p>}</div>}
 {creator&&<ZooCreator initialType={creator.initialType} onClose={()=>setCreator(null)} onRelease={release} notify={notify}/>}
 {detail&&<div className="modal-backdrop"><section className="detail-modal" role="dialog" aria-modal="true" aria-labelledby="animal-detail-title"><button className="close-button" aria-label="Close animal details" onClick={()=>setDetail(null)}><X size={20}/></button><div className="detail-preview"><Zoo fish={[detail]} preview habitatPortrait/></div><h2 id="animal-detail-title">Hello, {detail.name}!</h2><p>{TYPES[detail.type].label}</p><button className="text-button danger" onClick={()=>remove(detail)}><Trash2 size={15}/> Remove animal</button></section></div>}
 </div>;
}
