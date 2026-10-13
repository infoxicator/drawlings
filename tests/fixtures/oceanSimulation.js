import {createOcean} from '../../src/Aquarium.jsx';
import {createSamples,demoCanvas} from '../../src/fish.js';
import {collisionBody,boxContact} from '../../src/collisions.js';
import {Vector3} from 'three';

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
 const render=engine.state.renderer.render.bind(engine.state.renderer);
 engine.state.renderer.render=()=>{};
 const report={frames:0,overlap:0,invalid:0,maxCorrection:0};
 function step(dt=1/60){
  window.requestAnimationFrame=fn=>{callback=fn;return -1;};
  try{callback(now+=dt*1000);}finally{window.requestAnimationFrame=raf;}
  const bodies=engine.state.fishObjects.filter(f=>f.group.visible).map(collisionBody);
  for(let i=0;i<bodies.length;i++){
   if(!bodies[i].position.toArray().every(Number.isFinite))report.invalid++;
   for(let j=i+1;j<bodies.length;j++)report.overlap=Math.max(report.overlap,boxContact(bodies[i],bodies[j])?.depth||0);
  }
  report.frames++;report.maxCorrection=Math.max(report.maxCorrection,engine.state.contactCorrection||0);
 }
 return {engine,report,step,
  capture(){render(engine.state.scene,engine.state.camera);return engine.state.renderer.domElement.toDataURL('image/png');},
  run(seconds,dt=1/60){for(let i=0;i<Math.ceil(seconds/dt);i++)step(dt);return {...report};},
  tap(x=.5,y=.5){const rect=host.getBoundingClientRect();engine.state.renderer.domElement.dispatchEvent(new MouseEvent('click',{clientX:rect.x+x*rect.width,clientY:rect.y+y*rect.height}));},
  dispose(){engine.dispose();host.remove();}
 };
}

export async function runCollisionScenario(width){
 const simulation=await oceanSimulation(width,width===390?520:850);
 try{
  simulation.run(12);
  simulation.engine.feed();simulation.run(12);
  simulation.tap(.95,.12);simulation.run(12);
  simulation.tap(.05,.95);simulation.run(12,.2);
  simulation.engine.setPaused(true);
  const before=JSON.stringify(simulation.engine.state.fishObjects.map(f=>f.group.position.toArray()));
  simulation.run(1);
  const paused=before===JSON.stringify(simulation.engine.state.fishObjects.map(f=>f.group.position.toArray()));
  simulation.engine.setPaused(false);
  await simulation.engine.setFish([...simulation.engine.state.fishObjects.map(f=>f.fish),{
   id:'collision-upload-check',type:'dolphin',name:'Collision check',artwork:demoCanvas('dolphin',0,'HELLO').toDataURL()
  }]);
  simulation.run(8);simulation.engine.feed();simulation.run(12);
  return {...simulation.report,paused,count:simulation.engine.state.fishObjects.length};
 }finally{simulation.dispose();}
}

export async function runSmoothCollisionScenario(width){
 const simulation=await oceanSimulation(width,width===390?520:850);
 try{
  simulation.run(3);simulation.engine.feed();
  const previous=simulation.engine.state.fishObjects.map(f=>({position:f.model.getWorldPosition(new Vector3()),velocity:null,tilt:f.group.rotation.z}));
  let squaredAcceleration=0,samples=0,contactFrames=0,maxTiltStep=0;
  for(let frame=0;frame<720;frame++){
   simulation.step();
   if(simulation.engine.state.contactCorrection>.001)contactFrames++;
   simulation.engine.state.fishObjects.forEach((f,i)=>{
    const position=f.model.getWorldPosition(new Vector3()),last=previous[i],velocity=position.clone().sub(last.position).multiplyScalar(60);
    if(last.velocity){squaredAcceleration+=velocity.clone().sub(last.velocity).lengthSq()*3600;samples++;}
    maxTiltStep=Math.max(maxTiltStep,Math.abs(f.group.rotation.z-last.tilt));
    last.position.copy(position);last.velocity=velocity;last.tilt=f.group.rotation.z;
   });
  }
  return {...simulation.report,contactFrames,maxTiltStep,rmsAcceleration:Math.sqrt(squaredAcceleration/samples)};
 }finally{simulation.dispose();}
}
