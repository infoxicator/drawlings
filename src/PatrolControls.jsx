import React,{useCallback,useEffect,useLayoutEffect,useRef,useState} from 'react';
import {ArrowDown,ArrowUp,ChevronLeft,ChevronsUp,Compass,Crosshair,Flag,Fish,Radio,Volume2,VolumeX,Shell,Ship,Utensils,Check,Navigation,Maximize,Minimize,CarFront,Leaf,CandyCane,Star,Snowflake,Magnet,Zap} from 'lucide-react';
import {stageIsFullscreen,toggleStageFullscreen} from './stageFullscreen.js';
import {bindPatrolTouch,patrolStick} from './patrolInput.js';
import {playPatrolCue} from './diveScenery.js';
import {EQUIPMENT,SAFARI_EQUIPMENT,SLEIGH_EQUIPMENT} from './diveProgress.js';

export default function PatrolControls({controlRef,stageRef,unpause,blocked,audio,sound,toggleSound,RewardsLayer,preparing=false,safari=false,christmas=false}){
  const Currency=christmas?Star:safari?Leaf:Shell,Vehicle=christmas?Snowflake:safari?CarFront:Ship;
  const mode=christmas?'sleigh':safari?'safari':'dive',currency=christmas?'stars':safari?'tokens':'shells',guest=christmas?'friends':safari?'animals':'fish';
  const touchHelm=window.matchMedia('(pointer:coarse)').matches||
    (navigator.maxTouchPoints>0&&window.matchMedia('(max-width:760px)').matches);
  const overland=safari||christmas;
  const controlHint=!touchHelm
    ?(christmas?'WASD or arrows to fly · Shift to boost · Space to feed':safari?'WASD or arrows to drive · Shift to boost · Space to snack':'WASD or arrows to swim · Q/E depth · Shift boost · Space snack')
    :overland?'Push the stick to move · Let go to stop':'Stick to swim · Rise and Dive change depth';
  const equipment=christmas?SLEIGH_EQUIPMENT:safari?SAFARI_EQUIPMENT:EQUIPMENT;
  const [view,setView]=useState(null),[loading,setLoading]=useState(false),[error,setError]=useState('');
  const [fullscreen,setFullscreen]=useState(false),[fullscreenError,setFullscreenError]=useState('');
  const hud=useRef(null),touchInput=useRef(null),heldControls=useRef({snack:new Set(),rise:new Set(),dive:new Set()}),wasFullscreen=useRef(false);
  const beacon=useRef(null),marker=useRef(null),distance=useRef(null),thumb=useRef(null),launch=useRef(null),stickPointer=useRef(null),attempt=useRef(0);
  const [rewards,setRewards]=useState([]),rewardId=useRef(0),wallet=useRef(null),overlay=useRef(null);
  const flightScores=useRef(null),coinScore=useRef(null),gateScore=useRef(null),scoreEffects=useRef(new Map());
  const compact=christmas&&controlRef.current?.state.renderer.domElement.parentElement?.dataset.winterQuality==='2';
  const compactScores=compact&&view!==null;
  useLayoutEffect(()=>{
    if(!compactScores)return;
    const effects=scoreEffects.current;
    for(const chip of [coinScore.current,gateScore.current]){
      const effect=chip.animate([{opacity:1},{opacity:1,offset:.9},{opacity:0}],{duration:1200});
      effect.cancel();effects.set(chip,effect);
    }
    return ()=>{for(const effect of effects.values())effect.cancel();effects.clear();};
  },[compactScores]);
  const showReward=useCallback((points,x,y,gate)=>{
    const score=(gate?gateScore:coinScore).current;
    if(score){
      const kind=gate?'gate-points':'coin-points';
      score.textContent='+'+points;score.classList.add(kind);
      const effect=scoreEffects.current.get(score);
      if(effect){effect.currentTime=0;effect.play();}
      return;
    }
    if(flightScores.current){flightScores.current(points,x,y,gate);return;}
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
  const setControlHeld=useCallback((control,source,held)=>{
    const presses=heldControls.current[control],wasHeld=presses.size>0;
    if(held)presses.add(source);
    else presses.delete(source);
    const isHeld=presses.size>0;
    if(isHeld===wasHeld)return;
    const patrol=controlRef.current?.state.patrol;
    if(control==='snack')patrol?.setSnackHeld(isHeld);
    else patrol?.key(control,isHeld);
  },[controlRef]);
  const resetPointerControls=useCallback(()=>{
    const patrol=controlRef.current?.state.patrol;
    if(stickPointer.current!==null)patrol?.release();
    stickPointer.current=null;
    touchInput.current?.reset();
    for(const [control,presses] of Object.entries(heldControls.current)){
      for(const source of presses)setControlHeld(control,source,false);
    }
    if(thumb.current)thumb.current.style.transform='';
  },[controlRef,setControlHeld]);
  const track=useCallback((x,y,meters,edge)=>{
    if(!beacon.current)return;
    const compact=beacon.current.closest('.compact-patrol');
    const unit=compact?'cqw':'%',left=50+x*50+unit;
    beacon.current.style.transform=`translate(${(safari||christmas)?`clamp(92px, ${left}, calc(100${unit} - 92px))`:left},${50-y*50}${compact?'cqh':'%'})`;
    const edgeValue=String(edge),label=meters+' m';
    if(marker.current.dataset.edge!==edgeValue)marker.current.dataset.edge=edgeValue;
    if(distance.current.textContent!==label)distance.current.textContent=label;
  },[safari,christmas]);
  const leave=useCallback((restoreFocus=true)=>{
    resetPointerControls();
    attempt.current++;setRewards([]);controlRef.current?.endPatrol();setView(null);setLoading(false);
    if(!wasFullscreen.current&&stageIsFullscreen(stageRef.current)){
      void toggleStageFullscreen(stageRef.current).catch(()=>{});
    }
    if(restoreFocus)requestAnimationFrame(()=>launch.current?.focus());
  },[controlRef,stageRef,resetPointerControls]);
  async function start(){
    const token=++attempt.current;setLoading(true);setError('');setFullscreenError('');
    wasFullscreen.current=stageIsFullscreen(stageRef.current);
    try{
      unpause();
      const started=await controlRef.current?.startPatrol(setView,track,(kind,streak)=>playPatrolCue(audio.current,kind,streak),showReward);
      if(started===false&&attempt.current===token)throw new Error('Patrol unavailable');
    }
    catch{if(attempt.current===token){setView(null);setError(christmas?'Couldn’t load the sleigh. Try again.':safari?'Couldn’t start the safari. Try again.':'Couldn’t load the submarine. Try again.');}}
    finally{if(attempt.current===token)setLoading(false);}
  }
  const leaveLabel=christmas?'Leave sleigh':safari?'Leave safari':'Surface';
  const dockLabel=christmas?'Toy Workshop':safari?'Ranger station':'Supply dock';
  const helmLabel=christmas?'Steer sleigh. Push up to fly, down to reverse, or sideways to turn':
    safari?'Steering. Push up to drive, down to reverse, or sideways to turn':
      'Helm. Push up to swim forward, down to reverse, or sideways to turn';
  const active=loading||view!==null;
  useEffect(()=>{if(blocked&&active)leave(false);},[blocked,active,leave]);
  const docked=view?.phase==='dock',home=view?.phase==='return';
  useEffect(()=>{if(docked)resetPointerControls();},[docked,resetPointerControls]);
  useEffect(()=>()=>{
    attempt.current++;
  },[]);
  useEffect(()=>{
    if(!view)return;
    const touch=bindPatrolTouch(hud.current,(control,source,held)=>{
      setControlHeld(control,source,held);
      if(held&&christmas)controlRef.current?.state.renderer.domElement.focus({preventScroll:true});
    });
    touchInput.current=touch;
    function escape(e){
      if(e.key!=='Escape')return;
      if(stageIsFullscreen(stageRef.current))void toggleStageFullscreen(stageRef.current).catch(()=>{});
      else leave();
    }
    function syncFullscreen(){
      resetPointerControls();
      setFullscreen(stageIsFullscreen(stageRef.current));
    }
    function releaseHiddenControls(){if(document.hidden)resetPointerControls();}
    syncFullscreen();
    document.addEventListener('visibilitychange',releaseHiddenControls);
    window.addEventListener('blur',resetPointerControls);
    window.addEventListener('keydown',escape);
    document.addEventListener('fullscreenchange',syncFullscreen);
    return()=>{
      touch.dispose();touchInput.current=null;
      document.removeEventListener('visibilitychange',releaseHiddenControls);
      window.removeEventListener('blur',resetPointerControls);
      window.removeEventListener('keydown',escape);
      document.removeEventListener('fullscreenchange',syncFullscreen);
    };
  },[!!view,leave,stageRef,resetPointerControls,setControlHeld,christmas,controlRef]);
  async function toggleFullscreen(){
    const stage=stageRef.current,token=attempt.current;
    setFullscreenError('');
    try{
      await toggleStageFullscreen(stage);
      if(attempt.current===token)controlRef.current?.state.renderer.domElement.focus({preventScroll:true});
    }catch{
      if(attempt.current===token)setFullscreenError('Fullscreen is unavailable.');
    }
  }
  function pressControl(e){
    if(e.button!==0)return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setControlHeld(e.currentTarget.dataset.hold,e.pointerId,true);
  }
  function releaseControl(e){
    setControlHeld(e.currentTarget.dataset.hold,e.pointerId,false);
  }
  function controlKey(e){
    if(e.key!==' '&&e.key!=='Enter')return;
    e.preventDefault();
    if(!e.repeat)setControlHeld(e.currentTarget.dataset.hold,'keyboard',e.type==='keydown');
  }
  function releaseControlKey(e){
    setControlHeld(e.currentTarget.dataset.hold,'keyboard',false);
  }
  function clickControl(e){
    if(e.detail!==0)return;
    const control=e.currentTarget.dataset.hold;
    setControlHeld(control,'click',true);
    setControlHeld(control,'click',false);
  }
  const holdEvents={onPointerDown:pressControl,onPointerUp:releaseControl,onPointerCancel:releaseControl,
    onLostPointerCapture:releaseControl,onKeyDown:controlKey,onKeyUp:controlKey,onBlur:releaseControlKey,onClick:clickControl};
  function drive(e){
    if(stickPointer.current!==e.pointerId)return;
    e.preventDefault();
    const rect=e.currentTarget.getBoundingClientRect(),x=(e.clientX-rect.left)/rect.width*2-1,y=1-(e.clientY-rect.top)/rect.height*2;
    const [turn,forward]=patrolStick(x,y),travel=Math.min(rect.width,rect.height)*.25;
    thumb.current.style.transform=`translate(${turn*travel}px,${-forward*travel}px)`;
    engine()?.steer(turn,forward);
  }
  function pressHelm(e){
    if(e.button!==0||stickPointer.current!==null)return;
    stickPointer.current=e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    controlRef.current?.state.renderer.domElement.focus({preventScroll:true});
    drive(e);
  }
  function release(e){
    if(e.pointerId!==stickPointer.current)return;
    stickPointer.current=null;
    engine()?.release();
    if(thumb.current)thumb.current.style.transform='';
  }
  if(!view)return <><button ref={launch} className={'dive-launch'+(overland?' safari-launch':'')} disabled={loading||preparing} aria-busy={loading||preparing||undefined} aria-label={preparing?'Sleigh patrol':undefined} onClick={start}><Vehicle size={19}/>{preparing?'Preparing sleigh…':loading?'Boarding…':christmas?'Sleigh patrol':safari?'Safari drive':'Submarine dive'}</button>{error&&<span className={'dive-error'+(overland?' safari-error':'')} role="alert">{error}</span>}</>;
  function resumeKeyboardSteering(event){
    if(christmas&&event.detail>0&&event.target.closest('.helm,.boost,.snack,.mission-guide,.fish-contact')){
      controlRef.current?.state.renderer.domElement.focus({preventScroll:true});
    }
  }
  return <div ref={hud} className={'dive-hud patrol'+(overland?' safari-hud':'')+(compact?' compact-patrol':'')} onClick={resumeKeyboardSteering} onContextMenu={e=>e.preventDefault()} inert={loading||undefined} aria-busy={loading||undefined}>
    <header className="patrol-top">
      <button className="surface" aria-label={loading?'Boarding…':leaveLabel} onClick={()=>leave()}>
        <ChevronLeft size={19}/><span>{leaveLabel}</span>
      </button>
      <div className="mission">
        <div className="mission-type">{christmas?'Sleigh patrol':safari?'Safari patrol':'Reef patrol'} {String(view.trips+(docked?0:1)).padStart(2,'0')}{!docked&&view.streak>=2&&<span className="streak-pill"> · {view.streak}x streak</span>}</div>
        <strong>{docked?'Patrol complete':home?(christmas?'Return to the workshop':safari?'Return to the ranger station':'Return to the supply buoy'):'Feed '+view.name}</strong>
        {view.stop&&<small className="safari-stop">{view.stop}{christmas&&' · Round '+view.round+'/'+view.rounds}</small>}
        {christmas?<div className="cane-progress"><progress value={view.fed} max={view.quota} aria-label="Candy canes given"/><span>{view.fed}/{view.quota}</span></div>:
          <div className="meal-meter" aria-label={view.fed+' of '+view.quota+' '+guest+' fed'}>{Array.from({length:view.quota},(_,i)=><i key={i} className={i<view.fed?'filled':''}/>)}</div>}
        {overland&&!docked&&<button className="mission-guide" aria-pressed={view.pilot}
          aria-label={'Follow '+view.name} onClick={()=>engine()?.guide()}><Navigation size={14}/></button>}
      </div>
      <div className="patrol-tools">
        <button className="patrol-fullscreen" onClick={toggleFullscreen}
          aria-label={(fullscreen?'Exit fullscreen ':'Enter fullscreen ')+mode} title={fullscreen?'Exit fullscreen':'Fullscreen'}>
          {fullscreen?<Minimize size={22}/>:<Maximize size={22}/>}
        </button>
        <button className="patrol-audio" aria-label={(sound?'Mute ':'Enable ')+mode+' sound'} title={sound?'Mute sound':'Enable sound'} aria-pressed={sound} onClick={toggleSound}>
          {sound?<Volume2 size={20}/>:<VolumeX size={20}/>}
        </button>
        <div ref={wallet} className="wallet" role="img" aria-label={view.shells+' '+currency}><Currency size={20}/><b>{view.shells}</b></div>
      </div>
    </header>
    {compact&&<div className="compact-scores" aria-hidden="true"><span ref={coinScore}>+1</span><span ref={gateScore}>+4</span></div>}
    {RewardsLayer&&!compact?<RewardsLayer controller={flightScores} wallet={wallet}/>:<div ref={overlay} className="pickup-layer" aria-hidden="true">{rewards.map(r=><div key={r.id}
      className={'pickup-origin '+(r.gate?'gate-points':'coin-points')} style={{left:(50+r.x*50)+'%',top:(50-r.y*50)+'%','--bank-x':r.dx+'px','--bank-y':r.dy+'px'}}
      onAnimationEnd={e=>{if(e.animationName==='pickup-rise'||e.animationName==='pickup-fade')setRewards(old=>old.filter(item=>item.id!==r.id));}}>
      <span className="pickup-token"/><span className="pickup-points"><strong>+{r.points}</strong><Currency size={18}/>{Array.from({length:8},(_,i)=><i key={i} style={{'--dx':Math.cos(i*Math.PI/4)*53+'px','--dy':Math.sin(i*Math.PI/4)*40+'px'}}/>)}</span>
    </div>)}</div>}
    {fullscreenError&&<div className="patrol-fullscreen-error" role="status">{fullscreenError}</div>}
    {!docked&&<>
      <div ref={beacon} className="beacon-position"><button ref={marker} className="fish-contact" onClick={()=>engine()?.guide()} aria-label={view.pilot?'Stop tracking':'Track '+view.name}>
        <span className="target-symbol">{home?<Flag size={17}/>:<Crosshair size={19}/>}</span><span>{view.name} <small ref={distance}/></span>
      </button></div>
      <div className="patrol-feedback" role="status">{view.message}</div>
      <div className="pilot-panel"><div className="helm-group">
        <button className="helm" aria-label={helmLabel} data-hold=""
          aria-description={christmas?'Press Enter to steer with arrow keys or WASD. Shift boosts and Space tosses a candy cane.':undefined}
          onClick={e=>{if(christmas&&e.detail===0)controlRef.current?.state.renderer.domElement.focus({preventScroll:true});}}
          onPointerDown={pressHelm} onPointerMove={drive} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}
          onKeyDown={e=>{if(e.key==='Enter')engine()?.guide();}}>
          <span className="helm-tick north"/><span className="helm-tick east"/><span className="helm-tick south"/><span className="helm-tick west"/><span className="helm-thumb" ref={thumb}><ArrowUp size={28}/></span>
        </button></div>
        {!overland&&<div className="depth-controls" role="group" aria-label="Submarine depth">
          <button aria-label="Rise" data-hold="rise" {...holdEvents}><ArrowUp size={16}/> Rise</button>
          <button aria-label="Dive deeper" data-hold="dive" {...holdEvents}><ArrowDown size={16}/> Dive</button>
        </div>}
        <div className="action-group">
          <button className={'boost '+(view.boost?'cooling':'')} disabled={!!view.boost} onClick={()=>engine()?.boost()}>
            <ChevronsUp size={26}/>{view.boost?view.boost+'s':'Boost'}
          </button>
          {home?<button key="dock" className="snack" onClick={()=>engine()?.guide()}><Compass size={29}/><span>{safari?'Park':'Dock'}</span></button>:
            <button key="snack" className={'snack '+(view.range?'in-range':'')} data-hold="snack" {...holdEvents}>
              {christmas?<CandyCane size={29}/>:<Utensils size={29}/>}<span>{christmas?'Feed':'Snack'}</span>
            </button>}
        </div>
      </div>
      <div className="pilot-tip">{view.pilot?'Following beacon':home?(safari?'Park for a bonus':'Dock for a bonus'):view.range?(christmas?'Tap Feed to toss a candy cane':'Tap or hold Snack to feed'):safari&&view.offTrail?'Use the dirt road for a speed boost':controlHint}</div>
    </>}
    {docked&&<section className="patrol-dock" aria-label={dockLabel}><p>{dockLabel}</p><h2>{christmas?'Feeding route complete!':'Lunch delivered!'}</h2><div className="payout"><Currency size={17}/> {view.earned} {currency} earned</div>
      {christmas&&<div className="sleigh-tally">{view.fed} candy canes given · {view.rings} {view.rings===1?'ring':'rings'} flown</div>}
      <div className="equipment">{equipment.map(item=><button key={item.id} disabled={view[item.id]||view.shells<item.cost} onClick={()=>engine()?.buy(item.id)}>
        {item.id==='motor'?<ChevronsUp/>:item.id==='buddy'?(christmas?<Star/>:<Fish/>):item.id==='magnet'?<Magnet/>:item.id==='turbo'?<Zap/>:christmas?<CandyCane/>:<Radio/>}<span><b>{item.name}</b><small>{item.benefit}</small></span><em>{view[item.id]?<Check aria-label="Installed"/>:<><Currency size={14}/>{item.cost}</>}</em>
      </button>)}</div><button className="next-patrol" onClick={()=>engine()?.again()}>Next patrol <ArrowUp size={17}/></button></section>}
  </div>;
}
