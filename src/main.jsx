import React, {useEffect, useMemo, useRef, useState} from 'react';
import {ArrowUpRight, Check, Download, Gamepad2, Share2, Shell, Trash2, X} from 'lucide-react';
import {createRoot} from 'react-dom/client';
import Aquarium from './Aquarium.jsx';
import PatrolControls from './PatrolControls.jsx';
import StageControls from './StageControls.jsx';
import Creator from './Creator.jsx';
import {ChristmasEdition, ZooEdition, RoomEdition, EditionBoundary} from './editions.jsx';
import FishArt from './Art.jsx';
import {TYPES, createSamples, demoCanvas} from './artCatalogue.js';
import {loadFish, saveFish, removeFish} from './storage.js';
import Sharing, {sharingStatus} from './Sharing.jsx';
import {Brand, ColouringSheets, WORLDS, WorldGuide, WorldToolbar} from './WorldUI.jsx';
import ControllerSetup from './ControllerSetup.jsx';
import useSharing from './useSharing.js';
import useDialog from './useDialog.js';
import {startGamepad} from './gamepad.js';
import {applyLightGraphics} from './device.js';
import './styles.css';

const SAMPLE_FISH = createSamples();
const AQUARIUM_TYPES = Object.entries(TYPES).filter(([, type]) => !type.habitat);
const roomURL=()=>{
 const url=new URL(location.href);url.searchParams.set('world','room');return url;
};
const worldFromURL=()=>new URLSearchParams(location.search).get('world')==='room'?'room':'aquarium';
function readHidden(){try{return JSON.parse(localStorage.getItem('little-ocean-hidden')||'[]');}catch{return[];}}
function App(){
 const [world,setWorld]=useState(worldFromURL);
 const [view,setView]=useState('scene');
 const [customFish,setCustomFish]=useState([]);
 const [imports,setImports]=useState(0);
 const [hidden,setHidden]=useState(readHidden);
 const [loaded,setLoaded]=useState(false);
 const [filter,setFilter]=useState('all');
 const [arrivalId,setArrivalId]=useState(null);
 const [creator,setCreator]=useState(null);
 const [detail,setDetail]=useState(null);
 const [confirmRemove,setConfirmRemove]=useState(false);
 const [guide,setGuide]=useState(false);
 const [shareOpen,setShareOpen]=useState(false);
 const [controllerOpen,setControllerOpen]=useState(false);
 const [paused,setPaused]=useState(false);
 const [feedSignal,setFeedSignal]=useState(0);
 const [feeding,setFeeding]=useState(false);
 const [sound,setSound]=useState(false);
 const [toast,setToast]=useState('');
 const stage=useRef(null),toastTimer=useRef(null),feedTimer=useRef(null),audio=useRef(null),ocean=useRef(null);
 const oceanCustomFish=useMemo(()=>customFish.filter(f=>TYPES[f.type]&&!TYPES[f.type].habitat),[customFish]);
 const sharing=useSharing(loaded);
 const activeCustomFish=sharing.isViewer?sharing.sharedFish:oceanCustomFish;
 const fish=useMemo(()=>[...activeCustomFish,...SAMPLE_FISH].filter(f=>TYPES[f.type]&&!TYPES[f.type].habitat&&!hidden.includes(f.id)),[activeCustomFish,hidden]);const selected=fish.find(f=>f.id===detail);
 const notify=message=>{setToast(message);clearTimeout(toastTimer.current);toastTimer.current=setTimeout(()=>setToast(''),5500);};
 useEffect(()=>{let alive=true;loadFish().then(f=>{if(alive)setCustomFish(f.sort((a,b)=>b.createdAt-a.createdAt));}).catch(()=>{if(alive)notify('This browser can’t save drawings. Your fish will stay for this visit.');}).finally(()=>{if(alive)setLoaded(true);});return()=>{alive=false;clearTimeout(toastTimer.current);clearTimeout(feedTimer.current);audio.current?.close();};},[]);

 async function reloadSaved(){const saved=await loadFish();setCustomFish(saved.sort((a,b)=>b.createdAt-a.createdAt));setImports(count=>count+1);}

 useEffect(startGamepad,[]);
 const modalOpen = !!(creator || selected || guide || shareOpen || controllerOpen);
 const rememberDialogTrigger = useDialog(modalOpen, () => {
  setCreator(null);
  setDetail(null);
  setGuide(false);
  setShareOpen(false);
  setControllerOpen(false);
  setConfirmRemove(false);
 });

 function openGuide(event) {
  rememberDialogTrigger(event);
  setGuide(true);
 }
 function openCreator(event, initialType) {
  rememberDialogTrigger(event);
  setCreator({initialType});
 }

 useEffect(() => {
  const context = audio.current;
  if (!sound || !context) return;
  if (world === 'aquarium' && view === 'scene') void context.resume().catch(() => {});
  else void context.suspend().catch(() => {});
 }, [world, view, sound]);

 async function release(f){if(sharing.isViewer)return;let persisted=true;try{await saveFish(f,sharing.ownerAquarium);}catch{persisted=false;}setArrivalId(f.id);setCustomFish(previous=>[f,...previous]);if(sharing.ownerAquarium)void sharing.refresh();setCreator(null);setView('scene');setPaused(false);notify(persisted?`${f.name} is making a splash!`:`${f.name} joined for this visit. This browser couldn’t save the drawing.`);}
 function feed(){setPaused(false);setFeedSignal(s=>s+1);setFeeding(true);clearTimeout(feedTimer.current);feedTimer.current=setTimeout(()=>setFeeding(false),8000);}
 async function toggleSound(){if(sound){await audio.current?.close();audio.current=null;setSound(false);return;}try{const AC=window.AudioContext||window.webkitAudioContext;const ctx=new AC();await ctx.resume();const buffer=ctx.createBuffer(1,ctx.sampleRate*3,ctx.sampleRate),data=buffer.getChannelData(0);let last=0;for(let i=0;i<data.length;i++){last=(last+Math.random()*.04-.02)/1.02;data[i]=last*3;}const source=ctx.createBufferSource();source.buffer=buffer;source.loop=true;const low=ctx.createBiquadFilter();low.type='lowpass';low.frequency.value=450;const gain=ctx.createGain();gain.gain.value=.12;source.connect(low);low.connect(gain);gain.connect(ctx.destination);source.start();audio.current=ctx;setSound(true);}catch{notify('Ocean sound isn’t available in this browser.');}}
 function capture(){try{const data=ocean.current?.capture();if(!data)throw new Error();const a=document.createElement('a');a.download='drawlings-aquarium.png';a.href=data;a.click();notify('Picture saved.');}catch{notify('The picture couldn’t be saved. Please try again once the ocean loads.');}}
 async function erase(f){if(sharing.isViewer&&!f.id.startsWith('sample-'))return;if(f.id.startsWith('sample-')){const ids=[...hidden,f.id];setHidden(ids);try{localStorage.setItem('little-ocean-hidden',JSON.stringify(ids));}catch{notify('Removed for this visit only.');}}else{try{await removeFish(f.id,sharing.ownerAquarium);}catch{notify('Couldn’t remove the saved fish. Please try again.');return;}setCustomFish(previous=>previous.filter(x=>x.id!==f.id));if(sharing.ownerAquarium)void sharing.refresh();}setDetail(null);setConfirmRemove(false);notify(`${f.name} has left the ocean.`);}

 useEffect(()=>{
  function restoreWorld(event){
   const next=worldFromURL(), previous=event.state?.drawlingsWorld;
   setWorld(next==='room'?next:previous==='zoo'||previous==='christmas'?previous:'aquarium');
   setView('scene');
  }
  window.addEventListener('popstate',restoreWorld);
  return ()=>window.removeEventListener('popstate',restoreWorld);
 },[]);

 function openWorld(next) {
  if(next==='room'&&world!==next){
   history.replaceState({...history.state,drawlingsWorld:world},'');
   history.pushState({...history.state,drawlingsWorld:next},'',roomURL());
  }else if(world==='room'&&next!==world){
   const url=new URL(location.href);
   url.searchParams.delete('world');
   history.pushState({...history.state,drawlingsWorld:next},'',url);
  }
  setWorld(next);
  setView('scene');
 }

 function openRoom(event){
  if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
  event.preventDefault();
  openWorld('room');
 }

 const displayed = fish.filter(f => filter === 'all' || (filter === 'mine' ? !f.id.startsWith('sample-') : f.id.startsWith('sample-')));
 const Edition = {zoo:ZooEdition, christmas:ChristmasEdition, room:RoomEdition}[world];
 const shareLabel = sharing.connection ? sharingStatus(sharing) : 'Share drawings';
 const shareButton = <button className="share-aquarium-button" aria-label={shareLabel} title={shareLabel} onClick={event => {rememberDialogTrigger(event);setShareOpen(true);}}><Share2 size={17}/><span>{shareLabel}</span></button>;

 return <>
  <div className="app-shell" data-world={world} inert={modalOpen || undefined}>
   <header className="site-header">
    <button className="brand-button" aria-label="Drawlings home" onClick={() => openWorld('aquarium')}><Brand/></button>
    <nav className="main-nav" aria-label="Worlds">
     {Object.entries(WORLDS).map(([key, {Icon, label}]) => key==='room' ?
      <a key={key} href={roomURL().href} aria-current={world===key?'page':undefined} onClick={openRoom}><Icon size={17} aria-hidden="true"/>{label}</a> :
      <button key={key} type="button" aria-current={world===key?'page':undefined} onClick={()=>openWorld(key)}>
       <Icon size={17} aria-hidden="true"/>{label}
      </button>)}
    </nav>
    <button className="controller-button" aria-label="Play with a controller" title="Play with a controller" onClick={event => {rememberDialogTrigger(event);setControllerOpen(true);}}><Gamepad2 size={19} aria-hidden="true"/><span>Controller</span></button>
   </header>

   <main>
    <h1 className="sr-only">{WORLDS[world].label}</h1>
    {world === 'aquarium' ? <>
     <WorldToolbar world={world} view={view} onView={setView} onGuide={openGuide} onCreate={sharing.isViewer ? undefined : openCreator} createDisabled={!loaded}>
      {shareButton}
     </WorldToolbar>
     {view === 'scene' && <section ref={stage} className="aquarium-stage" aria-label="Aquarium reef">
      <Aquarium fish={fish} suspended={modalOpen} arrivalId={arrivalId} onArrivalStarted={() => setArrivalId(null)} paused={paused} feedSignal={feedSignal} onTap={() => setPaused(false)} controlRef={ocean}/>
      <div className="stage-vignette"/>
      <PatrolControls stageRef={stage} audio={audio} sound={sound} toggleSound={toggleSound} controlRef={ocean} unpause={() => setPaused(false)} blocked={modalOpen}/>
      <StageControls stage={stage} label="aquarium" paused={paused} onPause={() => setPaused(value => !value)}
       feed={{Icon: Shell, label: 'Feed the fish', text: feeding ? 'Feeding…' : 'Feed fish', disabled: feeding || !fish.length, onClick: feed}}
       onCapture={capture} audio={{enabled: sound, onToggle: toggleSound, muteLabel: 'Mute ocean sounds', playLabel: 'Play ocean sounds'}} notify={notify}/>
     </section>}
     {view === 'templates' && <ColouringSheets world={world} types={AQUARIUM_TYPES} onCreate={loaded && !sharing.isViewer ? openCreator : undefined} notify={notify}/>}
     {view === 'collection' && <section aria-label="Aquarium collection">
      <div className="fish-filter" role="group" aria-label="Filter fish">
       {[['all','All fish'], ['mine', sharing.isViewer ? 'Shared creations' : 'Your creations'], ['demo','Ocean friends']].map(([key, label]) => <button key={key} aria-pressed={filter === key} className={filter === key ? 'active' : ''} onClick={() => setFilter(key)}>{label}</button>)}
      </div>
      {!loaded ? <p className="empty-state" role="status">Loading fish…</p> : !displayed.length ? <p className="empty-state">No fish yet</p> :
       <div className="fish-grid">{displayed.map((f, index) => <button key={f.id} className={`collection-card tone-${(f.palette || index) % 6}`} onClick={event => {rememberDialogTrigger(event);setDetail(f.id);setConfirmRemove(false);}}>
        <div className="collection-art" aria-hidden="true"><FishArt fish={f}/></div>
        <div className="collection-info"><div><h2>{f.name}</h2>{f.artist && !f.id.startsWith('sample-') && <p>{f.artist}</p>}</div><ArrowUpRight size={19}/></div>
       </button>)}</div>}
     </section>}
    </> : <EditionBoundary key={world} world={world}>
     <Edition notify={notify} tab={view} setTab={setView} guideOpen={guide||shareOpen||controllerOpen} onGuide={openGuide} sharing={sharing} shareButton={shareButton} imports={imports}/>
    </EditionBoundary>}
   </main>
  </div>

  {creator && <Creator initialType={creator.initialType} onSheets={() => {setCreator(null);setView('templates');}} onClose={() => setCreator(null)} onRelease={release} shared={!!sharing.ownerAquarium}/>}
  {selected && <div className="modal-backdrop" onClick={event => { if (event.target === event.currentTarget) setDetail(null); }}>
   <section className="detail-modal" role="dialog" aria-modal="true" aria-labelledby="detail-title">
    <button className="close-button" aria-label="Close fish details" onClick={() => setDetail(null)}><X size={21}/></button>
    <div className="detail-preview"><Aquarium fish={[selected]} preview/></div>
    <h2 id="detail-title">Hello, {selected.name}<span>!</span></h2>
    <p>{TYPES[selected.type].label}{selected.artist && !selected.id.startsWith('sample-') ? ` · Made by ${selected.artist}` : ''}</p>
    <div className="detail-actions">
     <a className="outline-button" href={selected.artwork || demoCanvas(selected.type, selected.palette, selected.name).toDataURL()} download={`${selected.name}-drawing.png`}><Download size={16}/> Save drawing</a>
     {(!sharing.isViewer || selected.id.startsWith('sample-')) && <button className="text-button danger" onClick={() => setConfirmRemove(true)}><Trash2 size={16}/> Remove fish</button>}
    </div>
    {confirmRemove && <div className="delete-confirm">
     <p>Remove {selected.name} from the aquarium?{!selected.id.startsWith('sample-') && (sharing.ownerAquarium ? ' It will also be removed from your shared drawings.' : ' Its saved drawing will be deleted.')}</p>
     <button className="outline-button" onClick={() => setConfirmRemove(false)}>Keep fish</button>
     <button className="danger-button" onClick={() => erase(selected)}>Remove fish</button>
    </div>}
   </section>
  </div>}
  {guide && <WorldGuide world={world} shared={world !== 'room' && !!(world === 'aquarium' ? sharing.ownerAquarium : sharing.ownerWorlds)} viewer={world !== 'room' && sharing.isViewer}
   onClose={() => setGuide(false)} onSheets={() => {setGuide(false);setView('templates');}}/>}
  {shareOpen && <Sharing sharing={sharing} onClose={() => setShareOpen(false)} notify={notify} loaded={loaded} onImported={reloadSaved}/>}
  {controllerOpen && <ControllerSetup onClose={() => setControllerOpen(false)}/>}
  {toast && <div className="toast" role="status"><Check size={17}/>{toast}<button aria-label="Dismiss notification" onClick={() => setToast('')}><X size={16}/></button></div>}
 </>;
}
applyLightGraphics();
createRoot(document.getElementById('root')).render(<App/>);
