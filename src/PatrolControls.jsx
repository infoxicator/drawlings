import React,{useCallback,useEffect,useLayoutEffect,useRef,useState,useSyncExternalStore} from 'react';
import {ArrowUp,ArrowUpDown,ChevronLeft,ChevronsUp,Compass,Crosshair,Flag,Fish,Radio,Volume2,VolumeX,Shell,Ship,Utensils,Check,Navigation,Maximize,Minimize,CarFront,Leaf,CandyCane,Star,Snowflake,Magnet,Zap} from 'lucide-react';
import {stageIsFullscreen,toggleStageFullscreen} from './stageFullscreen.js';
import {bindPatrolTouch,patrolStick} from './patrolInput.js';
import {onConsole} from './device.js';
import {PAD,flyWithPad,padActive,padSteering,watchPad} from './gamepad.js';
import {playPatrolCue} from './diveScenery.js';
import {EQUIPMENT,SAFARI_EQUIPMENT,SLEIGH_EQUIPMENT} from './diveProgress.js';

const LEAVE_HOLD=800;

export default function PatrolControls({controlRef,stageRef,unpause,blocked,audio,sound,toggleSound,RewardsLayer,preparing=false,safari=false,christmas=false}){
  const Currency=christmas?Star:safari?Leaf:Shell,Vehicle=christmas?Snowflake:safari?CarFront:Ship;
  const mode=christmas?'sleigh':safari?'safari':'dive',currency=christmas?'stars':safari?'tokens':'shells',guest=christmas?'friends':safari?'animals':'fish';
  const touchHelm=window.matchMedia('(pointer:coarse)').matches||
    (navigator.maxTouchPoints>0&&window.matchMedia('(max-width:760px)').matches);
  const overland=safari||christmas;
  const gamepad=useSyncExternalStore(watchPad,padActive);
  const controlHint=gamepad
    ?(christmas?'Left stick to fly · A feed · X boost · Hold B to leave':safari?'Left stick to drive · A snack · X boost · Hold B to leave':'Left stick to swim · Right stick for depth · A snack · X boost · Hold B to leave')
    :!touchHelm
    ?(christmas?'WASD or arrows to fly · Shift to boost · Space to feed':safari?'WASD or arrows to drive · Shift to boost · Space to snack':'WASD or arrows to swim · Q/E depth · Shift boost · Space snack')
    :overland?'Push the stick to move · Let go to stop':'Left stick to steer · Right stick for depth';
  const equipment=christmas?SLEIGH_EQUIPMENT:safari?SAFARI_EQUIPMENT:EQUIPMENT;
  const [view,setView]=useState(null),[loading,setLoading]=useState(false),[error,setError]=useState('');
  const [fullscreen,setFullscreen]=useState(false),[fullscreenError,setFullscreenError]=useState('');
  const hud=useRef(null),touchInput=useRef(null),snackPresses=useRef(new Set()),wasFullscreen=useRef(false);
  const depthPad=useRef(null),depthSource=useRef(null);
  const padSteers=useRef(false),latestView=useRef(null);
  const beacon=useRef(null),marker=useRef(null),distance=useRef(null),thumb=useRef(null),launch=useRef(null),stickPointer=useRef(null),attempt=useRef(0);
  const boostBtn=useRef(null),snackBtn=useRef(null);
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
  const setSnackHeld=useCallback((source,held)=>{
    const presses=snackPresses.current,wasHeld=presses.size>0;
    if(held)presses.add(source);
    else presses.delete(source);
    const isHeld=presses.size>0;
    if(isHeld===wasHeld)return;
    controlRef.current?.state.patrol?.setSnackHeld(isHeld);
  },[controlRef]);
  const updateDepth=useCallback((source,value)=>{
    const active=depthSource.current;
    if(value===null?active!==source:active!==null&&active!==source)return;
    depthSource.current=value===null?null:source;
    const depth=value??0,pad=depthPad.current;
    if(pad){
      pad.style.setProperty('--depth-position',String(-depth));
      pad.setAttribute('aria-valuenow',String(Math.round(depth*100)));
    }
    controlRef.current?.state.patrol?.setDepth(depth);
  },[controlRef]);
  const dragDepth=useCallback((source,clientY)=>{
    if(clientY===null){updateDepth(source,null);return;}
    const rect=depthPad.current?.getBoundingClientRect();
    if(rect?.height)updateDepth(source,patrolStick(0,1-(clientY-rect.top)/rect.height*2)[1]);
  },[updateDepth]);
  const resetPointerControls=useCallback(()=>{
    const patrol=controlRef.current?.state.patrol;
    if(stickPointer.current!==null||padSteers.current)patrol?.release();
    stickPointer.current=null;padSteers.current=false;
    touchInput.current?.reset();
    for(const source of snackPresses.current)setSnackHeld(source,false);
    if(depthSource.current!==null)updateDepth(depthSource.current,null);
    if(thumb.current)thumb.current.style.transform='';
  },[controlRef,setSnackHeld,updateDepth]);
  const track=useCallback((x,y,meters,edge)=>{
    if(!beacon.current)return;
    const compact=beacon.current.closest('.compact-patrol');
    const unit=compact?'cqw':'%',left=50+x*50+unit;
    // Lift the beacon over the lower corner controls so it stays tappable,
    // rising gradually so it never jumps as the target drifts sideways.
    const corner=Math.min(1,Math.max(0,(Math.abs(x)-.22)/.28)),clampedY=Math.max(y,-1+.78*corner);
    beacon.current.style.transform=`translate(${(safari||christmas)?`clamp(92px, ${left}, calc(100${unit} - 92px))`:left},${50-clampedY*50}${compact?'cqh':'%'})`;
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
  useEffect(()=>{
    if(!active)return;
    const reset=()=>leave(false);
    document.addEventListener('drawlings-stage-reset',reset);
    return ()=>document.removeEventListener('drawlings-stage-reset',reset);
  },[active,leave]);
  const docked=view?.phase==='dock',home=view?.phase==='return';
  useEffect(()=>{if(docked)resetPointerControls();},[docked,resetPointerControls]);
  const nudgeControl=useCallback(element=>{
    if(!element||compact||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    element.animate?.([
      {transform:'translateX(0)'},{transform:'translateX(-4px)',offset:.25},
      {transform:'translateX(4px)',offset:.55},{transform:'translateX(-2px)',offset:.8},{transform:'translateX(0)'}
    ],{duration:170,easing:'ease-out'});
  },[compact]);
  useEffect(()=>{if(view?.refuseBoost)nudgeControl(boostBtn.current);},[view?.refuseBoost,nudgeControl]);
  useEffect(()=>{if(view?.refuseSnack)nudgeControl(snackBtn.current);},[view?.refuseSnack,nudgeControl]);
  function pressActionGroup(e){
    if(e.button!==0||!boostBtn.current?.disabled)return;
    const rect=boostBtn.current.getBoundingClientRect();
    if(e.clientX>=rect.left&&e.clientX<=rect.right&&e.clientY>=rect.top&&e.clientY<=rect.bottom){
      engine()?.boost();
    }
  }
  useEffect(()=>()=>{
    attempt.current++;
  },[]);
  useEffect(()=>{
    if(!view)return;
    const touch=bindPatrolTouch(hud.current,(source,held)=>{
      setSnackHeld(source,held);
      if(held&&christmas)controlRef.current?.state.renderer.domElement.focus({preventScroll:true});
    },dragDepth);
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
  },[!!view,leave,stageRef,resetPointerControls,setSnackHeld,dragDepth,christmas,controlRef]);
  useLayoutEffect(()=>{latestView.current=loading?null:view;},[view,loading]);
  useEffect(()=>{
    if(!view)return;
    let leaveAt=0;
    function releasePad(){
      if(padSteers.current){
        padSteers.current=false;
        controlRef.current?.state.patrol?.release();
        if(thumb.current)thumb.current.style.transform='';
      }
      setSnackHeld('gamepad',false);
      updateDepth('gamepad',null);
      leaveAt=0;
    }
    return flyWithPad({release:releasePad,frame({pad,pressed,held,now}){
      const patrol=controlRef.current?.state.patrol,view=latestView.current;
      if(!patrol||!view)return true;
      // Hold B, so a stray press doesn't end the ride.
      if(pressed(PAD.B))leaveAt=now+LEAVE_HOLD;
      if(!held(PAD.B))leaveAt=0;
      if(leaveAt&&now>=leaveAt){leave();return true;}
      if(view.phase==='dock')return false;

      const steering=padSteering(pad),[turn,forward]=patrolStick(steering.turn,steering.forward);
      // Let go once, then leave the helm to touch, keyboard and the beacon.
      if(stickPointer.current===null&&(turn||forward)){
        padSteers.current=true;
        patrol.steer(turn,forward);
        if(thumb.current)thumb.current.style.transform=`translate(calc(var(--helm-size)*${(turn*.25).toFixed(3)}),calc(var(--helm-size)*${(-forward*.25).toFixed(3)}))`;
      }else if(padSteers.current){
        padSteers.current=false;
        if(stickPointer.current===null){
          patrol.release();
          if(thumb.current)thumb.current.style.transform='';
        }
      }
      if(!overland){
        const depth=patrolStick(0,steering.depth)[1];
        updateDepth('gamepad',depth||null);
      }
      if(pressed(PAD.A)){
        if(view.phase!=='return')setSnackHeld('gamepad',true);
        else if(!view.pilot)patrol.guide();
      }
      if(!held(PAD.A)||view.phase==='return')setSnackHeld('gamepad',false);
      if(pressed(PAD.X))patrol.boost();
      if(pressed(PAD.Y))patrol.guide();
      return true;
    }});
  },[!!view,controlRef,leave,overland,setSnackHeld,updateDepth]);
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
  function pressSnack(e){
    if(e.button!==0)return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setSnackHeld(e.pointerId,true);
  }
  function releaseSnack(e){
    setSnackHeld(e.pointerId,false);
  }
  function snackKey(e){
    if(e.key!==' '&&e.key!=='Enter')return;
    e.preventDefault();
    if(!e.repeat)setSnackHeld('keyboard',e.type==='keydown');
  }
  function clickSnack(e){
    if(e.detail!==0)return;
    setSnackHeld('click',true);
    setSnackHeld('click',false);
  }
  function pressDepth(e){
    // The native touch listener owns touch input on browsers that supply it.
    if(e.button!==0||depthSource.current!==null||(e.pointerType==='touch'&&'ontouchstart' in window))return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragDepth(e.pointerId,e.clientY);
  }
  function moveDepthPointer(e){
    if(depthSource.current===e.pointerId)dragDepth(e.pointerId,e.clientY);
  }
  function releaseDepthPointer(e){updateDepth(e.pointerId,null);}
  function depthKey(e){
    const direction=e.key==='ArrowUp'?1:e.key==='ArrowDown'?-1:0;
    if(!direction)return;
    e.preventDefault();
    updateDepth(e.key,e.type==='keydown'?direction:null);
  }
  function releaseDepthKeys(){updateDepth('ArrowUp',null);updateDepth('ArrowDown',null);}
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
    {!gamepad&&!loading&&onConsole()&&<div className="controller-notice" role="status">To use both joysticks, hold <b>☰ Menu</b> and choose <b>Use game controls</b></div>}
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
        <div className="pilot-actions">
          <div className="action-group" onPointerDown={pressActionGroup}>
            <button ref={boostBtn} className={'boost '+(view.boost?'cooling':'')} disabled={!!view.boost} onClick={()=>engine()?.boost()}>
              <ChevronsUp size={26}/>{view.boost?view.boost+'s':'Boost'}
            </button>
            {home?<button key="dock" className="snack" onClick={()=>engine()?.guide()}><Compass size={29}/><span>{safari?'Park':'Dock'}</span></button>:
              <button ref={snackBtn} key="snack" className={'snack '+(view.range?'in-range':'')} data-hold="snack"
                onPointerDown={pressSnack} onPointerUp={releaseSnack} onPointerCancel={releaseSnack} onLostPointerCapture={releaseSnack}
                onKeyDown={snackKey} onKeyUp={snackKey} onBlur={()=>setSnackHeld('keyboard',false)} onClick={clickSnack}>
                {christmas?<CandyCane size={29}/>:<Utensils size={29}/>}<span>{christmas?'Feed':'Snack'}</span>
              </button>}
          </div>
          {!overland&&<div ref={depthPad} className="depth-stick" data-depth-stick="" role="slider" tabIndex={0}
            aria-label="Depth joystick" aria-orientation="vertical" aria-valuemin={-100} aria-valuemax={100} aria-valuenow={0}
            aria-description="Push up to rise or down to dive. Hold an arrow key to change depth."
            onPointerDown={pressDepth} onPointerMove={moveDepthPointer} onPointerUp={releaseDepthPointer}
            onPointerCancel={releaseDepthPointer} onLostPointerCapture={releaseDepthPointer}
            onKeyDown={depthKey} onKeyUp={depthKey} onBlur={releaseDepthKeys}>
            <span className="helm-tick north"/><span className="helm-tick south"/><span className="helm-thumb"><ArrowUpDown size={28}/></span>
          </div>}
        </div>
      </div>
      <div className="pilot-tip">{view.pilot?'Following beacon':home?(gamepad?(safari?'Press A to park':'Press A to dock'):safari?'Park for a bonus':'Dock for a bonus'):view.range?gamepad?'Press or hold A to feed':(christmas?'Tap Feed to toss a candy cane':'Tap or hold Snack to feed'):safari&&view.offTrail?'Use the dirt road for a speed boost':controlHint}</div>
    </>}
    {docked&&<section className="patrol-dock" aria-label={dockLabel}><p>{dockLabel}</p><h2>{christmas?'Feeding route complete!':'Lunch delivered!'}</h2><div className="payout"><Currency size={17}/> {view.earned} {currency} earned</div>
      {christmas&&<div className="sleigh-tally">{view.fed} candy canes given · {view.rings} {view.rings===1?'ring':'rings'} flown</div>}
      <div className="equipment">{equipment.map(item=><button key={item.id} disabled={view[item.id]||view.shells<item.cost} onClick={()=>engine()?.buy(item.id)}>
        {item.id==='motor'?<ChevronsUp/>:item.id==='buddy'?(christmas?<Star/>:<Fish/>):item.id==='magnet'?<Magnet/>:item.id==='turbo'?<Zap/>:christmas?<CandyCane/>:<Radio/>}<span><b>{item.name}</b><small>{item.benefit}</small></span><em>{view[item.id]?<Check aria-label="Installed"/>:<><Currency size={14}/>{item.cost}</>}</em>
      </button>)}</div><button className="next-patrol" onClick={()=>engine()?.again()}>Next patrol <ArrowUp size={17}/></button></section>}
  </div>;
}
