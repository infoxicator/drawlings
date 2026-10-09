import {createOcean} from '../../src/Aquarium.jsx';
import {createSamples} from '../../src/fish.js';
import {collisionBody,boxContact} from '../../src/collisions.js';

// Runs the real loaded models and animation callback with a controlled clock.
// Keep rendering separate so GPU throttling cannot skip a collision assertion.
export async function oceanSimulation(width=390,height=520){
 const host=document.createElement('div');
 host.style.cssText=`position:fixed;left:-10000px;width:${width}px;height:${height}px`;
 document.body.append(host);
 const previousState=window.__littleOcean,raf=window.requestAnimationFrame;
 let callback,now=performance.now(),engine;
 window.requestAnimationFrame=fn=>{callback=fn;return -1;};
 try{engine=createOcean(host);}finally{window.requestAnimationFrame=raf;window.__littleOcean=previousState;}
 await engine.setFish(createSamples());
 engine.state.renderer.render=()=>{};
 const report={frames:0,overlap:0,invalid:0,maxCorrection:0};
 function step(dt=1/60){
  window.requestAnimationFrame=fn=>{callback=fn;return -1;};
  try{callback(now+=dt*1000);}finally{window.requestAnimationFrame=raf;}
  const bodies=engine.state.fishObjects.map(collisionBody);
  for(let i=0;i<bodies.length;i++){
   if(!bodies[i].position.toArray().every(Number.isFinite))report.invalid++;
   for(let j=i+1;j<bodies.length;j++)report.overlap=Math.max(report.overlap,boxContact(bodies[i],bodies[j])?.depth||0);
  }
  report.frames++;report.maxCorrection=Math.max(report.maxCorrection,engine.state.contactCorrection||0);
 }
 return {engine,report,step,
  run(seconds,dt=1/60){for(let i=0;i<Math.ceil(seconds/dt);i++)step(dt);return {...report};},
  tap(x=.5,y=.5){const rect=host.getBoundingClientRect();engine.state.renderer.domElement.dispatchEvent(new MouseEvent('click',{clientX:rect.x+x*rect.width,clientY:rect.y+y*rect.height}));},
  dispose(){engine.dispose();host.remove();}
 };
}
