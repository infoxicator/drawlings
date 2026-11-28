import React,{useCallback,useEffect,useRef,useState} from 'react';
import {ArrowUp,ChevronLeft,ChevronsUp,Compass,Crosshair,Flag,Fish,Radio,Volume2,VolumeX,Shell,Ship,Utensils,Check,Navigation,Maximize,Minimize,CarFront,Leaf} from 'lucide-react';
import {playPatrolCue} from './diveScenery.js';
import {EQUIPMENT,SAFARI_EQUIPMENT} from './diveProgress.js';

export default function PatrolControls({controlRef,stageRef,unpause,blocked,audio,sound,toggleSound,safari=false}){
  const Currency=safari?Leaf:Shell,Vehicle=safari?CarFront:Ship;
  const mode=safari?'safari':'dive',currency=safari?'tokens':'shells',guest=safari?'animals':'fish';
  const equipment=safari?SAFARI_EQUIPMENT:EQUIPMENT;
  const [view,setView]=useState(null),[loading,setLoading]=useState(false),[error,setError]=useState('');
  const [fullscreen,setFullscreen]=useState(false),[fullscreenError,setFullscreenError]=useState('');
  const snackPointer=useRef(null),wasFullscreen=useRef(false);
  const beacon=useRef(null),marker=useRef(null),distance=useRef(null),thumb=useRef(null),launch=useRef(null),stickPointer=useRef(null),attempt=useRef(0);
  const [rewards,setRewards]=useState([]),rewardId=useRef(0),wallet=useRef(null),overlay=useRef(null);
  const showReward=useCallback((points,x,y,gate)=>{
    const id=++rewardId.current;
    const panel=overlay.current?.getBoundingClientRect(),bank=wallet.current?.getBoundingClientRect();
    const dx=panel&&bank?bank.left+bank.width/2-(panel.left+panel.width*(.5+x*.5)):0;
    const dy=panel&&bank?bank.top+bank.height/2-(panel.top+panel.height*(.5-y*.5)):0;
    setRewards(old=>[...old.slice(-7),{id,points,x,y,gate,dx,dy}]);
    if(!window.matchMedia('(prefers-reduced-motion: reduce)').matches){
      wallet.current?.animate([{transform:'scale(1)'},{transform:'scale(1.14)',offset:.32},{transform:'scale(1)'}],{duration:380});
    }
  },[]);
  const engine=()=>controlRef.current?.state.patrol;
  const track=useCallback((x,y,meters,edge)=>{
    if(!beacon.current)return;
    const left=50+x*50+'%';
    beacon.current.style.transform=`translate(${safari?`clamp(92px, ${left}, calc(100% - 92px))`:left},${50-y*50}%)`;
    const edgeValue=String(edge),label=meters+' m';
    if(marker.current.dataset.edge!==edgeValue)marker.current.dataset.edge=edgeValue;
    if(distance.current.textContent!==label)distance.current.textContent=label;
  },[safari]);
  const leave=useCallback((restoreFocus=true)=>{
    attempt.current++;setRewards([]);controlRef.current?.endPatrol();setView(null);setLoading(false);
    snackPointer.current=null;stickPointer.current=null;
    if(!wasFullscreen.current&&document.fullscreenElement&&document.fullscreenElement===stageRef.current){
      void document.exitFullscreen().catch(()=>{});
    }
    if(restoreFocus)requestAnimationFrame(()=>launch.current?.focus());
  },[controlRef,stageRef]);
  async function start(){
    const token=++attempt.current;setLoading(true);setError('');setFullscreenError('');
    wasFullscreen.current=document.fullscreenElement===stageRef.current;
    try{
      unpause();
      const started=await controlRef.current?.startPatrol(setView,track,kind=>playPatrolCue(audio.current,kind),showReward);
      if(started===false&&attempt.current===token)throw new Error('Patrol unavailable');
    }
    catch{if(attempt.current===token){setView(null);setError(safari?'Couldn’t start the safari. Try again.':'Couldn’t load the submarine. Try again.');}}
    finally{if(attempt.current===token)setLoading(false);}
  }
  const active=loading||view!==null;
  useEffect(()=>{if(blocked&&active)leave(false);},[blocked,active,leave]);
  useEffect(()=>()=>{attempt.current++;},[]);
  useEffect(()=>{
    if(!view)return;
    function escape(e){
      if(e.key!=='Escape')return;
      if(!document.fullscreenElement){leave();return;}
      if(document.fullscreenElement===stageRef.current)void document.exitFullscreen().catch(()=>{});
    }
    function syncFullscreen(){setFullscreen(document.fullscreenElement===stageRef.current);}
    syncFullscreen();
    window.addEventListener('keydown',escape);
    document.addEventListener('fullscreenchange',syncFullscreen);
    return()=>{
      window.removeEventListener('keydown',escape);
      document.removeEventListener('fullscreenchange',syncFullscreen);
    };
  },[!!view,leave,stageRef]);
  async function toggleFullscreen(){
    const stage=stageRef.current,token=attempt.current;
    setFullscreenError('');
    try{
      if(document.fullscreenElement===stage)await document.exitFullscreen();
      else await stage.requestFullscreen();
      if(attempt.current===token)controlRef.current?.state.renderer.domElement.focus({preventScroll:true});
    }catch{
      if(attempt.current===token)setFullscreenError('Fullscreen is unavailable.');
    }
  }
  function pressSnack(e){
    if(e.button!==0||snackPointer.current!==null)return;
    e.preventDefault();
    snackPointer.current=e.pointerId;e.currentTarget.setPointerCapture(e.pointerId);
    engine()?.setSnackHeld(true);
  }
  function releaseSnack(e){
    if(e.pointerId!==snackPointer.current)return;
    snackPointer.current=null;engine()?.setSnackHeld(false);
  }
  function snackKey(e){
    if(e.key!==' ')return;
    e.preventDefault();
    if(!e.repeat)engine()?.setSnackHeld(e.type==='keydown');
  }
  function drive(e){
    if(stickPointer.current!==e.pointerId)return;
    const rect=e.currentTarget.getBoundingClientRect(),x=(e.clientX-rect.left)/rect.width*2-1,y=1-(e.clientY-rect.top)/rect.height*2;
    const len=Math.max(1,Math.hypot(x,y)),travel=Math.min(rect.width,rect.height)*.25;
    thumb.current.style.transform=`translate(${x/len*travel}px,${-y/len*travel}px)`;
    engine()?.steer(x/len,y/len);
  }
  function release(e){if(e.pointerId!==stickPointer.current)return;stickPointer.current=null;engine()?.release();if(thumb.current)thumb.current.style.transform='';}
  if(!view)return <><button ref={launch} className={'dive-launch'+(safari?' safari-launch':'')} disabled={loading} onClick={start}><Vehicle size={19}/>{loading?'Boarding…':safari?'Safari drive':'Submarine dive'}</button>{error&&<span className={'dive-error'+(safari?' safari-error':'')} role="alert">{error}</span>}</>;
  const docked=view.phase==='dock',home=view.phase==='return';
  return <div className={'dive-hud patrol'+(safari?' safari-hud':'')}>
    <header className="patrol-top">
      <button className="surface" aria-label={safari?'Leave safari':'Surface'} onClick={()=>leave()}>
        <ChevronLeft size={19}/><span>{safari?'Leave safari':'Surface'}</span>
      </button>
      <div className="mission">
        <div className="mission-type"><span className="signal"/> {safari?'Safari patrol':'Reef patrol'} <span> / {String(view.trips+(docked?0:1)).padStart(2,'0')}</span></div>
        <strong>{docked?'Patrol complete':home?(safari?'Return to the ranger station':'Return to the supply buoy'):'Feed '+view.name}</strong>
        {view.stop&&<small className="safari-stop">{view.stop}</small>}
        <div className="meal-meter" aria-label={view.fed+' of '+view.quota+' '+guest+' fed'}>{Array.from({length:view.quota},(_,i)=><i key={i} className={i<view.fed?'filled':''}/>)}</div>
        {safari&&!docked&&<button className="mission-guide" aria-pressed={view.pilot}
          aria-label={'Follow '+view.name} onClick={()=>engine()?.guide()}><Navigation size={14}/></button>}
      </div>
      <div className="patrol-tools">
        {document.fullscreenEnabled&&<button className="patrol-fullscreen" onClick={toggleFullscreen}
          aria-label={(fullscreen?'Exit fullscreen ':'Enter fullscreen ')+mode} title={fullscreen?'Exit fullscreen':'Fullscreen'}>
          {fullscreen?<Minimize size={22}/>:<Maximize size={22}/>}
        </button>}
        <button className="patrol-audio" aria-label={(sound?'Mute ':'Enable ')+mode+' sound'} aria-pressed={sound} onClick={toggleSound}>
          {sound?<Volume2 size={20}/>:<VolumeX size={20}/>}
        </button>
        <div ref={wallet} className="wallet"><Currency size={20}/><b>{view.shells}</b></div>
      </div>
    </header>
    <div ref={overlay} className="pickup-layer" aria-hidden="true">{rewards.map(r=><div key={r.id}
      className={'pickup-origin '+(r.gate?'gate-points':'coin-points')} style={{left:(50+r.x*50)+'%',top:(50-r.y*50)+'%','--bank-x':r.dx+'px','--bank-y':r.dy+'px'}}
      onAnimationEnd={e=>{if(e.animationName==='pickup-rise'||e.animationName==='pickup-fade')setRewards(old=>old.filter(item=>item.id!==r.id));}}>
      <span className="pickup-token"/><span className="pickup-points"><strong>+{r.points}</strong><Currency size={18}/>{Array.from({length:8},(_,i)=><i key={i} style={{'--dx':Math.cos(i*Math.PI/4)*53+'px','--dy':Math.sin(i*Math.PI/4)*40+'px'}}/>)}</span>
    </div>)}</div>
    {fullscreenError&&<div className="patrol-fullscreen-error" role="status">{fullscreenError}</div>}
    {!docked&&<>
      <div ref={beacon} className="beacon-position"><button ref={marker} className="fish-contact" onClick={()=>engine()?.guide()} aria-label={view.pilot?'Stop tracking':'Track '+view.name}>
        <span className="target-symbol">{home?<Flag size={17}/>:<Crosshair size={19}/>}</span><span>{view.name} <small ref={distance}/></span>
      </button></div>
      <div className="patrol-feedback" role="status">{view.message}</div>
      <div className="pilot-panel"><div className="helm-group">
        <button className="helm" aria-label={safari?'Steering. Hold to drive, slide to turn or reverse':'Helm. Hold to cruise, slide to turn or dive'} onPointerDown={e=>{e.preventDefault();stickPointer.current=e.pointerId;e.currentTarget.setPointerCapture(e.pointerId);drive(e);}} onPointerMove={drive} onLostPointerCapture={release} onKeyDown={e=>{if(e.key==='Enter'){engine()?.guide();}}}>
          <span className="helm-tick north"/><span className="helm-tick east"/><span className="helm-tick south"/><span className="helm-tick west"/><span className="helm-thumb" ref={thumb}><Navigation size={28}/></span>
        </button><small>{safari?'Hold to drive':'Hold to pilot'}</small></div>
        <div className="action-group">
          <button className={'boost '+(view.boost?'cooling':'')} disabled={!!view.boost} onClick={()=>engine()?.boost()}>
            <ChevronsUp size={26}/>{view.boost?view.boost+'s':'Boost'}
          </button>
          {home?<button key="dock" className="snack" onClick={()=>engine()?.guide()}><Compass size={29}/><span>{safari?'Park':'Dock'}</span></button>:
            <button key="snack" className={'snack '+(view.range?'in-range':'')} onPointerDown={pressSnack}
              onPointerUp={releaseSnack} onPointerCancel={releaseSnack} onLostPointerCapture={releaseSnack}
              onKeyDown={snackKey} onKeyUp={snackKey} onBlur={()=>engine()?.setSnackHeld(false)}
              onClick={e=>{if(e.detail===0)engine()?.shoot();}}>
              <Utensils size={29}/><span>Snack</span>
            </button>}
        </div>
      </div>
      <div className="pilot-tip">{view.pilot?'Following beacon':home?(safari?'Park to collect your bonus':'Dock to collect your bonus'):view.range?'Tap or hold Snack to feed':safari?(view.offTrail?'Follow the dirt road for more speed':'Drive closer or tap the mission to follow'):'Pilot closer or tap the fish beacon'}</div>
    </>}
    {docked&&<section className="patrol-dock" aria-label={safari?'Ranger station':'Supply dock'}><div className="dock-stamp"><Flag/></div><p>{safari?'Ranger station':'Supply dock'}</p><h2>Lunch delivered!</h2><div className="payout"><Currency size={17}/> {view.earned} {currency} earned</div>
      <div className="equipment">{equipment.map(item=><button key={item.id} disabled={view[item.id]||view.shells<item.cost} onClick={()=>engine()?.buy(item.id)}>
        {item.id==='motor'?<ChevronsUp/>:item.id==='buddy'?<Fish/>:<Radio/>}<span><b>{item.name}</b><small>{item.benefit}</small></span><em>{view[item.id]?<Check aria-label="Installed"/>:<><Currency size={14}/>{item.cost}</>}</em>
      </button>)}</div><button className="next-patrol" onClick={()=>engine()?.again()}>Next patrol <ArrowUp size={17}/></button></section>}
  </div>;
}
