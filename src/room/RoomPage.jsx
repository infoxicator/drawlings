import React, {useEffect, useMemo, useRef, useState} from 'react';
import {Camera, Check, Cookie, ImagePlus, KeyRound, PawPrint, Sparkles, Upload, X} from 'lucide-react';
import StageControls from '../StageControls.jsx';
import FishArt from '../Art.jsx';
import {ALL_TYPES, createSamples} from '../artCatalogue.js';
import {createAnimalSamples} from '../animalSamples.js';
import {loadDrawings} from '../loadDrawings.js';
import {loadFish} from '../storage.js';
import {graphicsRefusal, watchGraphics, webGL2Unavailable} from '../stageFallback.js';
import {StageNotice} from '../StageRecovery.jsx';
import {analyzePhoto, hitObject, loadHitMasks, loadRoom, localPhoto, preparePhoto, PRESETS, roomKey, saveRoomKey} from './roomData.js';
import {deletePhoto, loadPhotos, savePhoto} from './roomStorage.js';
import {createRoomScene} from './scene.js';
import './room.css';

const PARTY_KEY = 'drawlings-room-visitors';
const PHOTO_KEY = 'drawlings-room-active';
const MAX_VISITORS = 8;
const WORLDS = [['aquarium','Aquarium'], ['zoo','Zoo'], ['christmas','Christmas']];
const isDemo = friend => /^(?:zoo-|christmas-)?sample-/.test(friend.id);
const typeWorld = fish => ALL_TYPES[fish.type]?.habitat || 'aquarium';

function preference(key) {try {return localStorage.getItem(key);} catch {return null;}}
function remember(key, value) {try {localStorage.setItem(key, value);} catch { /* Works for this visit. */ }}
function initialVisitors(saved, samples) {
 const fallback = saved.length ? saved.slice(0, 5) : ['sample-7','zoo-sample-lion','christmas-sample-penguin']
  .map(id => samples.find(sample => sample.id === id));
 try {
  const selection = JSON.parse(preference(PARTY_KEY));
  if (Array.isArray(selection)) {
   const known = new Set([...saved, ...samples].map(visitor => visitor.id));
   return selection.filter(id => known.has(id)).slice(0, MAX_VISITORS);
  }
 } catch { /* A fresh party is safe. */ }
 return fallback.filter(Boolean).map(visitor => visitor.id);
}

export default function RoomPage({notify}) {
 const [room, setRoom] = useState(PRESETS[0]);
 const [rooms, setRooms] = useState([]);
 const [collection, setCollection] = useState([]);
 const [selected, setSelected] = useState([]);
 const [filter, setFilter] = useState('all');
 const [group, setGroup] = useState('saved');
 const [guestsReady, setGuestsReady] = useState(false);
 const [photo, setPhoto] = useState(null);
 const [key, setKey] = useState(roomKey);
 const [settings, setSettings] = useState(false);
 const [mapAfterKey, setMapAfterKey] = useState(false);
 const [configured, setConfigured] = useState(false);
 const [progress, setProgress] = useState(null);
 const [error, setError] = useState('');
 const [confirmRemove, setConfirmRemove] = useState(false);
 const input = useRef(), cameraInput = useRef(), keyInput = useRef(), work = useRef(), alive = useRef(false);
 const records = useMemo(() => selected.map(id => collection.find(friend => friend.id === id)).filter(Boolean), [collection, selected]);
 useEffect(() => {
  alive.current = true;
  const controller = new AbortController();
  loadPhotos().then(list => {
   if (controller.signal.aborted) return;
   setRooms(list);
   const last = [...list, ...PRESETS].find(entry => entry.id === preference(PHOTO_KEY));
   if (last) setRoom(current => current === PRESETS[0] ? last : current);
  }).catch(() => {if (!controller.signal.aborted) notify('Saved room photos couldn’t be opened.');});
  Promise.allSettled([loadDrawings('zoo'), loadDrawings('christmas'), loadFish()]).then(results => {
   if (controller.signal.aborted) return;
   const saved = (results[2].value ?? []).filter(friend => ALL_TYPES[friend.type]).sort((a,b) => b.createdAt - a.createdAt);
   const samples = [...createSamples(), ...createAnimalSamples('zoo'), ...createAnimalSamples('christmas')];
   setCollection([...saved, ...samples]);
   setSelected(initialVisitors(saved, samples));
   setGroup(saved.length ? 'saved' : 'samples');
   setGuestsReady(true);
   if (results.some(result => result.status === 'rejected')) notify('Some drawings couldn’t be opened.');
  });
  if (import.meta.env.DEV) fetch('/api/room-map', {signal:controller.signal})
   .then(response => response.json()).then(result => setConfigured(result.configured)).catch(() => {});
  return () => {alive.current = false;controller.abort();work.current?.abort();};
 }, []);

 useEffect(() => {if (settings) keyInput.current?.focus();}, [settings]);

 function choose(next) {
  setRoom(next);remember(PHOTO_KEY, next.id);setConfirmRemove(false);
 }
 function chooseGuests(next) {
  const ids = [...new Set(next)].slice(0, MAX_VISITORS);
  setSelected(ids);remember(PARTY_KEY, JSON.stringify(ids));
 }
 async function upload(event) {
  const file = event.target.files?.[0];
  event.target.value = '';
  if (!file) return;
  work.current?.abort();
  const controller = new AbortController();
  work.current = controller;setPhoto(null);setError('');setProgress('Opening your photo…');
  try {
   const next = await preparePhoto(file);
   if (!controller.signal.aborted) setPhoto(next);
  } catch (error) {
   if (!controller.signal.aborted) setError(error.message);
  } finally {
   if (!controller.signal.aborted) setProgress(null);
  }
 }
 function closePhoto() {
  work.current?.abort();setProgress(null);setPhoto(null);setMapAfterKey(false);setError('');
 }
 async function openPhoto(mapped, keyOverride) {
  const activeKey = typeof keyOverride === 'string' ? keyOverride : key;
  if (mapped && !activeKey && !configured) {
   setMapAfterKey(true);setSettings(true);setError('');
   requestAnimationFrame(() => keyInput.current?.focus());
   return;
  }
  work.current?.abort();
  const controller = new AbortController();
  work.current = controller;
  const {signal} = controller;
  setMapAfterKey(false);setSettings(false);
  setError('');setProgress(mapped ? 'Mapping your room (0 of 3)…' : 'Opening your room…');
  try {
   const result = mapped ? await analyzePhoto(photo, activeKey, count => setProgress(`Mapping your room (${count} of 3)…`), signal) : null;
   const entry = localPhoto(photo, result);
   if (mapped) await loadRoom(entry, signal); // Validate images before saving them.
   signal.throwIfAborted();
   try {await savePhoto(entry);} catch {
    if (!signal.aborted) notify('This browser couldn’t save the photo. It’s open for this visit.');
   }
   if (signal.aborted) return;
   setRooms(list => [entry, ...list]);choose(entry);closePhoto();
   if (result?.simplifiedObjects) notify('Your room is open. The furniture labels couldn’t be made.');
  } catch (error) {
   if (!signal.aborted) {setError(error.message || 'The room couldn’t be mapped. Try again or use a simple floor.');setProgress(null);}
  }
 }
 async function removePhoto() {
  try {
   await deletePhoto(room.id);
   if (!alive.current) return;
   setRooms(list => list.filter(entry => entry.id !== room.id));
   choose(PRESETS[0]);
  } catch {if (alive.current) notify('The room photo couldn’t be removed.');}
 }
 function updateKey(event) {
  event.preventDefault();
  const next = String(new FormData(event.currentTarget).get('apiKey') ?? '').trim();
  const shouldMap = mapAfterKey && !!photo;
  if (shouldMap && !next) {
   setError('Paste a Gemini API key to map your room, or play with a simple floor.');
   keyInput.current?.focus();
   return;
  }
  try {saveRoomKey(next);} catch {notify('The key is available for this visit.');}
  setKey(next);setSettings(false);setMapAfterKey(false);setError('');
  if (next && !shouldMap) notify('Gemini API key saved on this device.');
  if (!next) notify('Gemini API key removed from this device.');
  if (shouldMap && next) void openPhoto(true, next);
 }
 function clearSavedKey() {
  try {saveRoomKey('');} catch { /* Handled in memory. */ }
  setKey('');setSettings(false);setMapAfterKey(false);setError('');
  notify('Gemini API key removed from this device.');
 }
 const visible = collection.filter(friend => (group === 'samples') === isDemo(friend) && (filter === 'all' || typeWorld(friend) === filter));

 return <div className="room-page">
  <header className="room-heading">
   <div><h2>Bring your room to life</h2><p>Invite your Drawlings into a room photo and see what they discover.</p></div>
   <div className="room-photo-actions">
    <input ref={cameraInput} hidden type="file" accept="image/*" capture="environment" aria-label="Take room photo" onChange={upload}/>
    <input ref={input} hidden type="file" accept="image/*" aria-label="Choose room photo" onChange={upload}/>
    <button className="room-secondary" onClick={() => {setMapAfterKey(false);setSettings(value => !value);}}>
     <KeyRound size={16}/>{key ? 'Gemini key saved' : 'Gemini key'}
    </button>
    <button className="room-secondary" onClick={() => cameraInput.current?.click()}><Camera size={17}/>Take photo</button>
    <button className="primary" onClick={() => input.current?.click()}><Upload size={17}/>Upload photo</button>
   </div>
  </header>
  {(photo || progress || error || settings) && <section className="room-import" aria-label="Room photo setup">
   <button className="icon-button room-dismiss" aria-label="Close room photo setup" onClick={() => {closePhoto();setSettings(false);}}><X size={18}/></button>
   {photo && <img className="room-photo-preview" src={photo.image} alt="Your room photo"/>}
   <div className="room-import-content">
    {photo && <h3>{photo.name}</h3>}
    {progress && <p role="status"><span className="loading-bubble"/>{progress}</p>}
    {error && <p role="alert">{error}</p>}
    {photo && !progress && <>
     <p>{key || configured ? 'Mapping sends this photo to Google Gemini. The finished room is saved in this browser.' :
      'Add a Gemini API key for furniture and depth, or start with a simple walking floor.'}</p>
     <div className="room-import-actions">
      <button className="primary" onClick={() => openPhoto(true)}><Sparkles size={16}/>Map my room</button>
      <button className="room-secondary" onClick={() => openPhoto(false)}>Play with a simple floor</button>
     </div>
    </>}
    {settings && <form className="room-key-form" onSubmit={updateKey}>
     <label htmlFor="room-gemini-key">Gemini API key</label>
     <p>{mapAfterKey ? 'Paste your Gemini API key once — it’s saved in this device’s local storage so you won’t be asked again.' :
      'Saved in this device’s local storage so you don’t need an environment variable or have to enter it again.'}</p>
     <div>
      <input ref={keyInput} id="room-gemini-key" name="apiKey" type="password" placeholder="AIza…" defaultValue={key} autoComplete="off" spellCheck={false}/>
      <button className={mapAfterKey ? 'primary' : 'room-secondary'} type="submit">{mapAfterKey ? 'Save key & map room' : 'Save key'}</button>
      {key && <button className="room-key-button" type="button" onClick={clearSavedKey}>Remove key</button>}
     </div>
    </form>}
    {photo && !progress && !settings && <button className="room-key-button" onClick={() => {setMapAfterKey(false);setSettings(true);}}><KeyRound size={14}/>{key ? 'Change Gemini key' : 'Add Gemini key'}</button>}
   </div>
  </section>}
  <div className="room-layout">
   <div className="room-play">
    <RoomStage entry={room} records={records} notify={notify} onFailed={id => setSelected(ids => ids.filter(current => current !== id))}/>
    <div className="room-caption">
     <p><strong>{room.name}</strong><span>{room.createdAt ? 'Tap a spot to call your friends over.' : 'Tap furniture to call your friends over.'}</span></p>
     {room.createdAt && (confirmRemove ? <div className="room-remove">
      <button onClick={removePhoto}>Remove this photo</button><button onClick={() => setConfirmRemove(false)}>Keep photo</button>
     </div> : <button className="room-key-button" onClick={() => setConfirmRemove(true)}>Remove photo</button>)}
    </div>
    <section className="room-switcher" aria-label="Room photos">
     {[...PRESETS, ...rooms].map(entry => <button key={entry.id} aria-pressed={entry.id === room.id} onClick={() => choose(entry)}>
      <img src={entry.image} alt="" loading="lazy"/><span>{entry.name}</span>{entry.id === room.id && <Check size={16} aria-hidden="true"/>}
     </button>)}
    </section>
   </div>
   <aside className="room-guests" aria-label="Room visitors">
    <h3><PawPrint size={18}/>Who’s visiting?</h3>
    <div className="room-segment" role="group" aria-label="Drawing collection">
     <button aria-pressed={group === 'saved'} onClick={() => setGroup('saved')}>My drawings</button>
     <button aria-pressed={group === 'samples'} onClick={() => setGroup('samples')}>Demo friends</button>
    </div>
    <div className="room-filters" role="group" aria-label="Filter by world">
     {[['all','All worlds'], ...WORLDS].map(([id,label]) =>
      <button key={id} aria-pressed={filter === id} onClick={() => setFilter(id)}>{label}</button>)}
    </div>
    <p className="room-guest-count">{selected.length} of {MAX_VISITORS} visiting
     {selected.length > 0 && <button onClick={() => chooseGuests([])}>Clear all</button>}</p>
    {!guestsReady ? <p role="status">Opening your collection…</p> : !visible.length ? <p className="room-no-guests">No drawings here yet.</p> :
     <ul className="room-guest-list">
      {visible.map(friend => {
       const visiting = selected.includes(friend.id);
       return <li key={friend.id}><button aria-pressed={visiting} disabled={!visiting && selected.length >= MAX_VISITORS}
        onClick={() => chooseGuests(visiting ? selected.filter(id => id !== friend.id) : [...selected, friend.id])}>
        <span className={`room-guest-art tone-${(friend.palette || 0) % 6}`} aria-hidden="true"><FishArt fish={friend}/></span>
        <span><strong>{friend.name || ALL_TYPES[friend.type]?.label}</strong><small>{WORLDS.find(([id]) => id === typeWorld(friend))?.[1]}</small></span>
        <span className="room-tick">{visiting && <Check size={14}/>}</span>
       </button></li>;
      })}
     </ul>}
    <button className="room-key-button" onClick={() => {setMapAfterKey(false);setSettings(value => !value);}}><KeyRound size={14}/>Photo settings</button>
   </aside>
  </div>
 </div>;
}

function RoomStage({entry, records, notify, onFailed}) {
 const stage = useRef(), host = useRef(), engine = useRef(), currentRecords = useRef(records);
 const [ready, setReady] = useState(false), [paused, setPaused] = useState(false), [sound, setSound] = useState(false);
 const [snack, setSnack] = useState(false), [highlight, setHighlight] = useState(null), [status, setStatus] = useState(''), [failure, setFailure] = useState(false);
 const [objects, setObjects] = useState([]), [visitorCount, setVisitorCount] = useState(0);
 const [attempt, setAttempt] = useState(0), [refusal, setRefusal] = useState(null);
 const audio = useRef(), timer = useRef(), flashId = useRef(0), pausedRef = useRef(paused);
 currentRecords.current = records;pausedRef.current = paused;
 function announce(message) {
  setStatus(message);clearTimeout(timer.current);
  timer.current = setTimeout(() => {setStatus('');setHighlight(null);}, 3600);
 }
 function chime(kind) {
  const ctx = audio.current;
  if (ctx?.state !== 'running') return;
  const oscillator = ctx.createOscillator(), gain = ctx.createGain(), now = ctx.currentTime;
  oscillator.frequency.setValueAtTime(kind === 'eat' ? 780 : kind === 'pet' ? 640 : 460, now);
  oscillator.frequency.exponentialRampToValueAtTime(kind === 'eat' ? 1040 : 700, now + .15);
  gain.gain.setValueAtTime(.085, now);
  gain.gain.exponentialRampToValueAtTime(.001, now + .25);
  oscillator.connect(gain);gain.connect(ctx.destination);
  oscillator.onended = () => {oscillator.disconnect();gain.disconnect();};
  oscillator.start(now);oscillator.stop(now + .26);
 }
 useEffect(() => () => {clearTimeout(timer.current);void audio.current?.close().catch(() => {});}, []);
 useEffect(() => {
  const controller = new AbortController();
  let scene;
  setReady(false);setFailure(false);setRefusal(null);setObjects([]);setSnack(false);setStatus('');setHighlight(null);setVisitorCount(0);
  loadRoom(entry, controller.signal).then(async room => {
   if (controller.signal.aborted) return;
   const options = {
    onError:(_, f) => {
     if (f) onFailed(f.id);
     notify(`${f?.name || 'A drawing'} couldn’t join. Try choosing it again.`);
    },
    onNotice:message => {if (message) announce(message);},
    onReaction:(kind, name) => {chime(kind);announce(kind === 'eat' ? `${name} found a snack!` : `Hello, ${name}!`);},
    onVisitors:setVisitorCount,
   };
   try {
    scene = createRoomScene(host.current, room, options);
    const since = performance.now();
    watchGraphics(scene.state.renderer, () => setAttempt(count => count + 1), () => ({world: 'room', since}));
   } catch (error) {
    if (!webGL2Unavailable(error)) throw error;
    setRefusal(graphicsRefusal());
    const {createCanvasStage} = await import('../fallback/canvasStage.js');
    if (controller.signal.aborted) return;
    scene = createCanvasStage(host.current, {...options, world:'room', room});
   }
   engine.current = scene;
   scene.setPaused(pausedRef.current);
   void scene.setVisitors(currentRecords.current);
   setReady(true);
   return loadHitMasks(room.objects ?? []).then(masks => {if (!controller.signal.aborted) setObjects(masks);});
  }).catch(() => {if (!controller.signal.aborted) setFailure(true);});
  return () => {controller.abort();scene?.dispose();engine.current = null;clearTimeout(timer.current);};
 }, [entry, attempt]);
 useEffect(() => {void engine.current?.setVisitors(records);}, [records]);
 useEffect(() => {engine.current?.setPaused(paused);}, [paused]);

 async function toggleSound() {
  if (audio.current) {
   const old = audio.current;audio.current = null;setSound(false);await old.close().catch(() => {});return;
  }
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return notify('Sound is unavailable in this browser.');
  const ctx = new Audio();audio.current = ctx;
  try {
   await ctx.resume();
   if (audio.current === ctx) {setSound(true);chime('pet');}
  } catch {
   if (audio.current === ctx) audio.current = null;
   void ctx.close().catch(() => {});
  }
 }
 async function snapshot() {
  try {
   if (!engine.current) throw new Error();
   const url = URL.createObjectURL(await engine.current.picture());
   const link = document.createElement('a');link.href = url;link.download = 'drawlings-my-room.png';link.click();
   setTimeout(() => URL.revokeObjectURL(url), 1200);
   notify('Picture saved.');
  } catch {notify('The picture couldn’t be saved. Try again once the room opens.');}
 }
 function focusObject(object, tap) {
  if (!engine.current) return;
  setPaused(false);setHighlight({...object, flashId:++flashId.current});engine.current.focusObject(object, tap);
  announce(`Let’s explore the ${object.label.toLowerCase()}!`);chime('object');
 }
 function playAt(u, v) {
  if (!engine.current) return;
  setPaused(false);
  if (snack) {
   engine.current.feed(u, v);setSnack(false);announce('Snack time!');chime('object');return;
  }
  const friend = engine.current.pickVisitor(u, v);
  if (friend) {engine.current.pet(friend);return;}
  const object = hitObject(objects, u, v);
  if (object) {focusObject(object, [u,v]);return;}
  if (entry.createdAt) {
   engine.current.exploreAt(u, v);
   setHighlight({point:[u,v], flashId:++flashId.current});
   announce('Come explore this spot!');chime('object');
  }
 }
 function click(event) {
  const box = host.current.getBoundingClientRect();
  playAt((event.clientX - box.left) / box.width, (event.clientY - box.top) / box.height);
 }
 function keyboard(event) {
  if (event.key === 'Escape') {setSnack(false);return;}
  if ((event.key === 'Enter' || event.key === ' ') && event.target === host.current) {
   event.preventDefault();
   if (snack) playAt(.5, .77);
   else if (engine.current?.state.visitors.length) {setPaused(false);engine.current.pet(engine.current.state.visitors[0]);}
  }
 }
 return <>
  <section ref={stage} className="aquarium-stage room-stage" aria-label="Photo playground" style={{'--photo-ratio':entry.ratio}}>
   <div className="room-photo-frame">
    <img src={entry.image} alt="" className="room-stage-photo"/>
    <div ref={host} className={`room-canvas${snack ? ' room-aim' : ''}`} tabIndex={0} onClick={click} onKeyDown={keyboard}
     role="group" aria-label={snack ? 'Tap the room or press Enter to place a snack' : 'Tap your drawings to say hello'}/>
    {highlight?.point && <span key={highlight.flashId} aria-hidden="true" className="room-spot-ring"
     style={{left:`${highlight.point[0]*100}%`,top:`${highlight.point[1]*100}%`}}/>}
    {highlight?.image && <img key={highlight.flashId} src={highlight.outline} className="room-object-flash" alt="" style={{
     left:`${highlight.rect[0] * 100}%`, top:`${highlight.rect[1] * 100}%`, width:`${highlight.rect[2] * 100}%`, height:`${highlight.rect[3] * 100}%`,
    }}/>}
   </div>
   {refusal && <StageNotice {...refusal} onRetry={() => setAttempt(count => count + 1)}/>}
   {!ready && <div className="room-stage-status" role={failure ? 'alert' : 'status'}>{failure ? 'This room couldn’t open. Try a different photo.' : 'Opening the room…'}</div>}
   <p className={snack || status ? 'room-play-status' : 'sr-only'} role="status">{snack ? 'Tap a spot for the snack' : status}</p>
   <StageControls stage={stage} label="my room" paused={paused} onPause={() => setPaused(value => !value)}
    feed={{Icon:Cookie,label:snack ? 'Cancel snack' : 'Toss a snack',text:snack ? 'Cancel snack' : 'Toss a snack',disabled:!ready || !visitorCount,
     onClick:() => {setSnack(value => !value);host.current?.focus({preventScroll:true});}}}
    onCapture={snapshot} notify={notify} audio={{enabled:sound,onToggle:toggleSound,muteLabel:'Mute room sounds',playLabel:'Play room sounds'}}/>
  </section>
  {objects.length > 0 && <details className="room-objects">
   <summary><ImagePlus size={14}/>Room objects</summary>
   <div>{objects.map((object, index) => <button key={index} onClick={() => focusObject(object)}>{object.label}</button>)}</div>
  </details>}
 </>;
}
