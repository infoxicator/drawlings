import React,{useCallback,useEffect,useRef,useState} from 'react';
import {ArrowUp,ChevronLeft,ChevronsUp,Compass,Crosshair,Flag,Fish,Radio,Volume2,VolumeX,Shell,Ship,Utensils,Check,Navigation} from 'lucide-react';
import {playPatrolCue} from './diveScenery.js';
import {EQUIPMENT} from './diveProgress.js';

export default function DiveControls({ocean,unpause,blocked,audio,sound,toggleSound}){
  const [view,setView]=useState(null),[loading,setLoading]=useState(false),[error,setError]=useState('');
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
  const engine=()=>ocean.current?.state.dive;
  const track=useCallback((x,y,meters,edge)=>{
    if(!beacon.current)return;
    beacon.current.style.transform=`translate(${50+x*50}%,${50-y*50}%)`;
    const edgeValue=String(edge),label=meters+' m';
    if(marker.current.dataset.edge!==edgeValue)marker.current.dataset.edge=edgeValue;
    if(distance.current.textContent!==label)distance.current.textContent=label;
  },[]);
  const leave=useCallback((restoreFocus=true)=>{
    attempt.current++;setRewards([]);ocean.current?.endDive();setView(null);setLoading(false);
    if(restoreFocus)requestAnimationFrame(()=>launch.current?.focus());
  },[ocean]);
  async function start(){
    const token=++attempt.current;setLoading(true);setError('');
    try{unpause();await ocean.current?.startDive(setView,track,kind=>playPatrolCue(audio.current,kind),showReward);}
    catch{if(attempt.current===token){setView(null);setError('Couldn’t load the submarine. Try again.');}}
    finally{if(attempt.current===token)setLoading(false);}
  }
  const active=loading||view!==null;
  useEffect(()=>{if(blocked&&active)leave(false);},[blocked,active,leave]);
  useEffect(()=>()=>{attempt.current++;},[]);
  useEffect(()=>{
    if(!view)return;
    function escape(e){if(e.key==='Escape')leave();}
    window.addEventListener('keydown',escape);return()=>window.removeEventListener('keydown',escape);
  },[!!view,leave]);
  function drive(e){
    if(stickPointer.current!==e.pointerId)return;
    const rect=e.currentTarget.getBoundingClientRect(),x=(e.clientX-rect.left)/rect.width*2-1,y=1-(e.clientY-rect.top)/rect.height*2;
    const len=Math.max(1,Math.hypot(x,y));thumb.current.style.transform='translate('+x/len*24+'px,'+(-y/len)*24+'px)';
    engine()?.steer(x/len,y/len);
  }
  function release(e){if(e.pointerId!==stickPointer.current)return;stickPointer.current=null;engine()?.release();thumb.current.style.transform='';}
  if(!view)return <><button ref={launch} className="dive-launch" disabled={loading} onClick={start}><Ship size={19}/>{loading?'Boarding…':'Submarine dive'}</button>{error&&<span className="dive-error" role="alert">{error}</span>}</>;
  const docked=view.phase==='dock',home=view.phase==='return';
  return <div className="dive-hud patrol">
    <header className="patrol-top">
      <button className="surface" onClick={leave}><ChevronLeft size={19}/> Surface</button>
      <div className="mission"><div className="mission-type"><span className="signal"/> Reef patrol <span> / {String(view.trips+(docked?0:1)).padStart(2,'0')}</span></div><strong>{docked?'Patrol complete':home?'Return to the supply buoy':'Feed '+view.name}</strong>
      <div className="meal-meter" aria-label={view.fed+' of '+view.quota+' fish fed'}>{Array.from({length:view.quota},(_,i)=><i key={i} className={i<view.fed?'filled':''}/>)}</div></div>
      <div className="patrol-tools"><button className="patrol-audio" aria-label={sound?'Mute dive sound':'Enable dive sound'} aria-pressed={sound} onClick={toggleSound}>{sound?<Volume2 size={18}/>:<VolumeX size={18}/>}</button><div ref={wallet} className="wallet"><Shell size={20}/><b>{view.shells}</b></div></div>
    </header>
    <div ref={overlay} className="pickup-layer" aria-hidden="true">{rewards.map(r=><div key={r.id}
      className={'pickup-origin '+(r.gate?'gate-points':'coin-points')} style={{left:(50+r.x*50)+'%',top:(50-r.y*50)+'%','--bank-x':r.dx+'px','--bank-y':r.dy+'px'}}
      onAnimationEnd={e=>{if(e.animationName==='pickup-rise'||e.animationName==='pickup-fade')setRewards(old=>old.filter(item=>item.id!==r.id));}}>
      <span className="pickup-token"/><span className="pickup-points"><strong>+{r.points}</strong><Shell size={18}/>{Array.from({length:8},(_,i)=><i key={i} style={{'--dx':Math.cos(i*Math.PI/4)*53+'px','--dy':Math.sin(i*Math.PI/4)*40+'px'}}/>)}</span>
    </div>)}</div>
    {!docked&&<>
      <div ref={beacon} className="beacon-position"><button ref={marker} className="fish-contact" onClick={()=>engine()?.guide()} aria-label={view.pilot?'Stop tracking':'Track '+view.name}>
        <span className="target-symbol">{home?<Flag size={17}/>:<Crosshair size={19}/>}</span><span>{view.name} <small ref={distance}/></span>
      </button></div>
      <div className="patrol-feedback" role="status">{view.message}</div>
      <div className="pilot-panel"><div className="helm-group">
        <button className="helm" aria-label="Helm. Hold to cruise, slide to turn or dive" onPointerDown={e=>{e.preventDefault();stickPointer.current=e.pointerId;e.currentTarget.setPointerCapture(e.pointerId);drive(e);}} onPointerMove={drive} onLostPointerCapture={release} onKeyDown={e=>{if(e.key==='Enter'){engine()?.guide();}}}>
          <span className="helm-tick north"/><span className="helm-tick east"/><span className="helm-tick south"/><span className="helm-tick west"/><span className="helm-thumb" ref={thumb}><Navigation size={24}/></span>
        </button><small>Hold to pilot</small></div>
        <div className="action-group"><button className={'boost '+(view.boost?'cooling':'')} disabled={!!view.boost} onClick={()=>engine()?.boost()}><ChevronsUp size={21}/>{view.boost?view.boost+'s':'Boost'}</button>
        <button className={'snack '+(view.range?'in-range':'')} onClick={()=>home?engine()?.guide():engine()?.shoot()} disabled={!home&&!view.loaded}>{home?<Compass size={24}/>:<Utensils size={21}/>}<span>{home?'Dock':view.loaded?'Snack':'Sending'}</span></button></div>
      </div>
      <div className="pilot-tip">{view.pilot?'Following beacon':home?'Dock to collect your bonus':view.range?'In range · send a snack':'Pilot closer or tap the fish beacon'}</div>
    </>}
    {docked&&<section className="patrol-dock" aria-label="Supply dock"><div className="dock-stamp"><Flag/></div><p>Supply dock</p><h2>Lunch delivered!</h2><div className="payout"><Shell size={17}/> {view.earned} shells earned</div>
      <div className="equipment">{EQUIPMENT.map(item=><button key={item.id} disabled={view[item.id]||view.shells<item.cost} onClick={()=>engine()?.buy(item.id)}>
        {item.id==='motor'?<ChevronsUp/>:item.id==='buddy'?<Fish/>:<Radio/>}<span><b>{item.name}</b><small>{item.benefit}</small></span><em>{view[item.id]?<Check aria-label="Installed"/>:<><Shell size={14}/>{item.cost}</>}</em>
      </button>)}</div><button className="next-patrol" onClick={()=>engine()?.again()}>Next patrol <ArrowUp size={17}/></button></section>}
  </div>;
}
