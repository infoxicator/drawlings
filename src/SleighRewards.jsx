import React,{useLayoutEffect,useRef} from 'react';
import {Star} from 'lucide-react';

// The first pickup is next to the launch ring. Build and lay out the score
// graphics while boarding, then replay their compositor animations in flight.
const slots=Array.from({length:4},(_,i)=>i);
const sparks=Array.from({length:8},(_,i)=>({
 '--dx':Math.cos(i*Math.PI/4)*53+'px','--dy':Math.sin(i*Math.PI/4)*40+'px'
}));

export default function SleighRewards({controller,wallet}){
 const layer=useRef(null);
 useLayoutEffect(()=>{
  const panel=layer.current,bank=wallet.current;
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  const pool=Array.from(panel.children,node=>({node,label:node.querySelector('strong'),token:node.firstElementChild,effects:[]}));
  const pulse=bank.animate([{transform:'scale(1)'},{transform:'scale(1.14)',offset:.32},{transform:'scale(1)'}],{duration:380});
  pulse.pause();
  function prepare(){
   for(const slot of pool){
    slot.node.classList.remove('coin-points','gate-points');slot.node.style.opacity='0';
    slot.effects=slot.node.getAnimations({subtree:true});
    for(const effect of slot.effects){effect.pause();effect.currentTime=0;}
   }
  }
  let panelBox,bankX,bankY,next=0;
  function measure(){
   panelBox=panel.getBoundingClientRect();const box=bank.getBoundingClientRect();
   bankX=box.left+box.width/2-panelBox.left;bankY=box.top+box.height/2-panelBox.top;
  }
  prepare();measure();
  const observer=new ResizeObserver(measure);observer.observe(panel);observer.observe(bank);
  motion.addEventListener('change',prepare);
  controller.current=(points,x,y,gate)=>{
   const slot=pool[next];next=(next+1)%pool.length;
   const originX=(.5+x*.5)*panelBox.width,originY=(.5-y*.5)*panelBox.height;
   slot.node.style.transform='translate3d('+originX+'px,'+originY+'px,0)';
   slot.token.style.setProperty('--bank-x',(bankX-originX)+'px');slot.token.style.setProperty('--bank-y',(bankY-originY)+'px');
   slot.label.textContent='+'+points;slot.node.classList.remove('coin-points','gate-points');
   slot.node.classList.add(gate?'gate-points':'coin-points');slot.node.style.opacity='1';
   for(const effect of slot.effects){effect.currentTime=0;effect.play();}
   if(!motion.matches){pulse.currentTime=0;pulse.play();}
  };
  return ()=>{
   observer.disconnect();motion.removeEventListener('change',prepare);controller.current=null;pulse.cancel();
   for(const slot of pool)for(const effect of slot.effects)effect.cancel();
  };
 },[controller,wallet]);
 return <div ref={layer} className="pickup-layer sleigh-scores" aria-hidden="true">{slots.map(i=>
  <div key={i} className="sleigh-score" onAnimationEnd={event=>{
   if(event.animationName==='pickup-rise'||event.animationName==='pickup-fade'){
    event.currentTarget.style.opacity='0';event.currentTarget.classList.remove('coin-points','gate-points');
   }
  }}>
   <span className="pickup-token"/><span className="pickup-points"><strong>+1</strong><Star size={18}/>{sparks.map((style,j)=><i key={j} style={style}/>)}</span>
  </div>)}</div>;
}
