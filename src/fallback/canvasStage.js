import {ALL_TYPES, seededRandom} from '../artCatalogue.js';
import {bindPatrolInput} from '../patrolInput.js';
import {pixelIndex} from '../room/geometry.js';
import {oval, paintBackdrop} from './backdrop.js';
import {createCanvasPatrol} from './patrol.js';
import {createSprite} from './sprite.js';
import './canvasStage.css';

const clamp = (x, low, high) => Math.max(low, Math.min(high, x));
const cycle = Math.PI * 2;
const flying = new Set(['butterfly','eagle','snowyowl','jellyfish','dolphin','tropical','puffer']);
const labels = {aquarium:'Aquarium', zoo:'Zoo', christmas:'Snowy village', room:'My Room'};
const sameArt = (a,b) => a.type===b.type && a.artwork===b.artwork &&
 a.modelVersion===b.modelVersion && a.palette===b.palette && (a.artwork||a.name===b.name);

export function createCanvasStage(host, options) {
 const {world, room, preview, habitatPortrait, onReady, onTap, onArrivalStarted, onError, onReaction, onVisitors} = options;
 const canvas=document.createElement('canvas'),paint=canvas.getContext('2d',{alpha:!!preview&&!habitatPortrait});
 if (!paint) throw new Error('Canvas 2D is unavailable.');
 canvas.dataset.renderer='canvas2d';
 canvas.setAttribute('aria-label',preview?'Animated drawing preview':labels[world]+' animated drawings');
 const backdrop=document.createElement('canvas'),background=backdrop.getContext('2d',{alpha:false});
 const random=seededRandom(618),motion=matchMedia('(prefers-reduced-motion: reduce)');
 const state={renderer:{domElement:canvas},visitors:[],patrol:null};
 const withScenery=!preview||habitatPortrait;
 const particles=withScenery&&!room&&world!=='zoo' ? Array.from({length:26},()=>({
  x:random(),y:random(),radius:1+random()*(world==='aquarium'?3:1.7),speed:.025+random()*.06,
 })) : [];
 // Sample likely walking surfaces once. The room photo and UI object masks are shared
 // with the 3D stage, while the visitors move in screen space.
 const floor=[];
 if(room) {
  for(let v=.56;v<=.93;v+=.032)for(let u=.09;u<=.91;u+=.036){
   const i=pixelIndex(room,u,v);
   if(room.normals[i*3+1]>.72&&room.depth[i]>=1.25)floor.push({x:u,y:v});
  }
 }

 let alive=true, nearby=true, ready=false, paused=false,suspended=false,dirty=true, frame=0,last=null,time=0;
 let width=0,height=0,arrived=null,food=null,attraction=null, revision=0;
 const pending=[];
 let baking=false;
 const input=room||preview?null:bindPatrolInput(canvas,()=>state.patrol);
 host.appendChild(canvas);

 function floorSpot(x,y) {
  let best={x:clamp(x,.09,.91),y:clamp(y,.63,.91)},gap=Infinity;
  for (const point of floor) {
   const next=(point.x-x)**2+(point.y-y)**2*1.5;
   if (next<gap) {gap=next;best=point;}
  }
  return best;
 }
 function visitor(f,i) {
  const air=flying.has(f.type),phase=i*2.39996;
  const spawn=room?floorSpot(.16+i%5*.16,.73+Math.sin(phase)*.095):
   {x:.12+i%5*.185,y:(world==='aquarium' ? .30:.61)+Math.sin(phase)*(world==='aquarium' ? .16:.09)-(air&&world!=='aquarium' ? .15:0)};
  return {f,air,phase,...spawn,home:spawn,direction:1,sprite:null,loading:false,happy:-10,born:-10,box:null};
 }

 function moving() {
  return nearby && !document.hidden && !suspended && !paused && (!motion.matches||!preview||state.patrol);
 }
 function request() {if(alive&&!frame)frame=requestAnimationFrame(animate);}
 function invalidate() {dirty=true;request();}
 function stopClock() {
  cancelAnimationFrame(frame);frame=0;last=null;
  if (dirty||moving()) request();
 }
 function animate(now) {
  frame=0;
  if (document.hidden||!nearby) {last=null;return;}
  if (moving()&&(last===null||now-last>=32)) {
   const dt=last===null?0:Math.min(.08,(now-last)/1000);
   last=now;time+=dt;
   for(const friend of state.visitors)updateFriend(friend,dt);
   if(food&&time>food.until)food=null;
   if(attraction&&time>attraction.until)attraction=null;
   state.patrol?.update(dt);
   dirty=true;
  }
  if(dirty)draw();
  if(moving())request();
 }

 function updateFriend(friend,dt) {
  if (preview) return;
  const {phase,home,air}=friend,slow=motion.matches&&!state.patrol ? .5:1;
  const t=time*slow;
  let x,y;
  if (food&&!state.patrol || attraction) {
   const aim=attraction??food;
   x=aim.x+Math.cos(phase)*.105;y=aim.y+Math.sin(phase)*.08;
  } else if(room) {
   x=home.x+Math.sin(t*.27+phase)*.15;y=home.y+Math.cos(t*.33+phase)*.059;
  } else {
   x=.5+Math.sin(t*(world==='aquarium' ? .17:.115)+phase)*(world==='aquarium' ? .48:.39);
   y=home.y+Math.cos(t*.51+phase)*(world==='aquarium' ? .085:.041);
  }
  const nextX=clamp(x,.055,.945),nextY=clamp(y,room ? .53:.15,.89);
  const dx=nextX-friend.x,dy=nextY-friend.y, pace=room ? .55:1;
  friend.x+=dx*Math.min(1,dt*pace);
  friend.y+=dy*Math.min(1,dt*pace);
  if(Math.abs(dx)>.013)friend.direction=(dx>0?1:-1)*(ALL_TYPES[friend.f.type].habitat==='zoo'?-1:1);
  if (room&&food&&!food.eaten&&Math.hypot(friend.x-food.x,friend.y-food.y+(air?-.07:0))<.09) {
   food.eaten=true;food.until=time+.35;
   friend.happy=time;onReaction?.('eat',friend.f.name);
  }
 }

 function resize() {
  const w=host.clientWidth,h=host.clientHeight;
  if(!w||!h)return;
  const ratio=Math.min(1,Math.sqrt(900000/(w*h)));
  const nextWidth=Math.round(w*ratio),nextHeight=Math.round(h*ratio);
  if(nextWidth===width&&nextHeight===height)return;
  width=canvas.width=nextWidth;height=canvas.height=nextHeight;
  if(withScenery){
   backdrop.width=width;backdrop.height=height;
   paintBackdrop(background,width,height,world,room);
  }
  invalidate();
 }
 const resizeObserver=new ResizeObserver(resize);
 resizeObserver.observe(host);
 const intersection=new IntersectionObserver(([entry])=>{
  nearby=entry.isIntersecting;
  if(nearby){dirty=true;stopClock();}
  else {cancelAnimationFrame(frame);frame=0;last=null;}
 });
 intersection.observe(host);
 const visibility=()=>{dirty=true;stopClock();};
 document.addEventListener('visibilitychange',visibility);
 motion.addEventListener('change',visibility);
 resize();

 function drawFriend(friend, index) {
  const {f,sprite,phase,air}=friend;
  if (!sprite) return;
  const t=motion.matches?0:time, happy=Math.max(0,1-(time-friend.happy)/1.1);
  const appearance=clamp((time-friend.born)/.55,.12,1);
  const habitat=ALL_TYPES[f.type].habitat||'aquarium';
  const water=habitat==='aquarium',ratio=sprite.width/sprite.height;
  const sway=Math.sin(t*(air?3.1:7)+phase), scale=preview?height*.61:
   Math.min(height,width*.65)*(room ? .16+friend.y*.086:world==='aquarium' ? .18+friend.y*.07: .23+friend.y*.077);
  const bodyWidth=Math.min(width*(preview ? .74:.24),scale*Math.min(1.28,ratio))*appearance;
  const bodyHeight=bodyWidth/ratio;
  const x=preview?width*.5:friend.x*width;
  const ground=(preview ? .74:friend.y)*height;
  const lift=(room&&air?height*.075:0)+Math.abs(sway)*(air?4:2)+happy*8;
  const y=ground-bodyHeight*.5-lift;
  if(withScenery&&world!=='aquarium')oval(paint,x,ground,bodyWidth*.38,Math.max(2,bodyWidth*.072),room?'#2b192547':'#24394434');
  paint.save();
  paint.translate(x,y);
  paint.rotate(sway*(water ? .048:.027));
  const direction=preview?1:friend.direction;
  const flutter=air ? .90+.10*Math.cos(t*4+phase):1;
  paint.scale(direction*flutter,1+sway*(air ? .022:.012));
  paint.globalAlpha=appearance;
  paint.drawImage(sprite,-bodyWidth/2,-bodyHeight/2,bodyWidth,bodyHeight);
  paint.restore();
  friend.box={x,y,w:bodyWidth,h:bodyHeight};
  if(happy>0) {
   for(let i=0;i<3;i++){
    const a=i*cycle/3+index;
    oval(paint,x+Math.cos(a)*(12+(1-happy)*25),y-bodyHeight*.44-(1-happy)*28+Math.sin(a)*7,2+happy,2+happy,'#ffe3aa');
   }
  }
 }

 function draw() {
  if(!width||!height)return;
  dirty=false;
  if(withScenery)paint.drawImage(backdrop,0,0);
  else paint.clearRect(0,0,width,height);
  if(particles.length) {
   const water=world==='aquarium',t=motion.matches?0:time;
   for(const p of particles) {
    const y=((p.y+(water?-1:1)*p.speed*t)%1+1)%1*height;
    const x=(p.x+Math.sin(t*.64+p.y*10)*.023)*width;
    if(water){
     paint.strokeStyle='#d0faf56f';paint.lineWidth=.7;paint.beginPath();paint.arc(x,y,p.radius,0,cycle);paint.stroke();
    } else oval(paint,x,y,p.radius,p.radius,'#f1f9fbbb');
   }
  }
  if(food&&!food.eaten){
   for(let i=0;i<7;i++){
    const a=i*cycle/7;
    oval(paint,food.x*width+Math.cos(a)*13,food.y*height+Math.sin(a)*7,3,2,'#ffc47a');
   }
  }
  state.visitors.slice().sort((a,b)=>a.y-b.y).forEach(drawFriend);
  state.patrol?.paint(paint,width,height);
  if(!ready&&!baking&&!pending.length){
   ready=true;onReady?.();
  }
 }

 async function bake() {
  if (baking) return;
  baking=true;
  try {
   // Decode one drawing at a time. Only the cropped sprite is retained.
   for (let job; alive&&(job=pending.shift());) {
    const {friend,version,limit}=job;
    if (version!==revision)continue;
    try {
     const sprite=await createSprite(friend.f,limit);
     if(alive&&state.visitors.includes(friend)){friend.sprite=sprite;invalidate();}
    } catch (error) {
     if(alive&&state.visitors.includes(friend))onError?.(error,friend.f);
    } finally {
     friend.loading=false;
    }
   }
  } finally {
   baking=false;invalidate();
  }
 }
 function updateList(list,{arrivalId}={}) {
  revision++;
  pending.length=0;
  const old=new Map(state.visitors.map(friend=>[friend.f.id,friend]));
  state.visitors=list.filter(f=>ALL_TYPES[f.type]).map((f,i)=>{
   const prior=old.get(f.id);
   const friend=prior&&sameArt(prior.f,f)?prior:visitor(f,i);
   friend.f=f;
   if(!friend.sprite&&!friend.loading)pending.push({friend,version:revision,limit:preview?400:list.length>24?128:240});
   if(f.id===arrivalId&&arrived!==arrivalId){friend.born=time;arrived=arrivalId;}
   return friend;
  });
  onVisitors?.(state.visitors.length);
  if(arrivalId&&arrived===arrivalId)queueMicrotask(()=>{if(alive)onArrivalStarted?.(arrivalId);});
  void bake();
  invalidate();
 }

 function pet(friend) {
  if(!friend)return;
  friend.happy=time;onReaction?.('pet',friend.f.name);invalidate();
 }
 function pickVisitor(u,v) {
  const x=u*width,y=v*height;
  return state.visitors.slice().sort((a,b)=>b.y-a.y).find(({box})=>box&&
   Math.abs(x-box.x)<box.w*.5+6&&Math.abs(y-box.y)<box.h*.5+6);
 }
 function feed(x=.5,y=world==='aquarium' ? .47:.73) {
  food={...(room?floorSpot(x,y):{x,y}),until:time+8,eaten:false};
  attraction=null;invalidate();
 }
 function tap(event) {
  if(event.defaultPrevented||state.patrol)return;
  const box=canvas.getBoundingClientRect();
  const friend=pickVisitor((event.clientX-box.left)/box.width,(event.clientY-box.top)/box.height);
  if(friend)pet(friend);
  onTap?.();
 }
 if (!room&&!preview)canvas.addEventListener('click',tap);
 function exploreAt(u,v) {attraction={...floorSpot(u,v),until:time+7};food=null;invalidate();}
 function endPatrol() {input?.deactivate();state.patrol=null;invalidate();}
 function present() {resize();if(dirty)draw();}
 return {
  state,pickVisitor,pet,exploreAt,feed,endPatrol,
  setFish:updateList,setVisitors:updateList,
  focusObject(object, point) {
   const [x,y,w,h]=object.rect;
   exploreAt(...(point??object.stops?.[0]??[x+w*.5,y+h]));
  },
  setPaused(value) {paused=!!value;stopClock();},
  setSuspended(value) {suspended=!!value;stopClock();},
  startPatrol(onView,track,cue,reward) {
   if(!input||!state.visitors.some(friend=>friend.sprite))return false;
   const friends=state.visitors.filter(friend=>friend.sprite);
   state.patrol=createCanvasPatrol(world,()=>friends,onView,track,cue,reward,pet);
   input.activate();invalidate();return true;
  },
  capture() {present();return canvas.toDataURL('image/png');},
  picture() {
   present();
   return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('Could not save the room.')),'image/png'));
  },
  dispose() {
   alive=false;cancelAnimationFrame(frame);input?.dispose();
   resizeObserver.disconnect();intersection.disconnect();
   document.removeEventListener('visibilitychange',visibility);
   motion.removeEventListener('change',visibility);
   canvas.removeEventListener('click',tap);
   pending.length=0;state.visitors.length=0;state.patrol=null;
   canvas.remove();canvas.width=canvas.height=backdrop.width=backdrop.height=1;
  },
 };
}
