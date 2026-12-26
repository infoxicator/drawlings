import {EQUIPMENT, SAFARI_EQUIPMENT, SAFARI_LOG, SLEIGH_EQUIPMENT, SLEIGH_LOG, loadLog, saveLog} from '../diveProgress.js';
import {PATROL_FEEL} from '../patrolTuning.js';
import {createActionBuffer, createAxisTracker, shouldEmitRefusal} from '../patrolFeel.js';
import {oval} from './backdrop.js';

const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const routes = {
 aquarium:{equipment:EQUIPMENT, dock:'Supply buoy', colour:'#61cbd5'},
 zoo:{equipment:SAFARI_EQUIPMENT, key:SAFARI_LOG, dock:'Ranger station', colour:'#ebac55'},
 christmas:{equipment:SLEIGH_EQUIPMENT, key:SLEIGH_LOG, dock:'Toy Workshop', colour:'#e77b87'},
};

export function createCanvasPatrol(world, getFriends, onView, track, cue, reward, pet) {
 const route = routes[world], log = loadLog(route.key);
 const player = {x:.5,y:.71}, home = {...player};
 const xAxis = createAxisTracker(['a','ArrowLeft'], ['d','ArrowRight']);
 const yAxis = createAxisTracker(['w','ArrowUp','e'], ['s','ArrowDown','q']);
 const boostBuffer = createActionBuffer();
 const fed = new Set();
 let phase, pilot, earned, quota, boost, cooldown, message, turn = 0, forward = 0, depth = 0, held = false, clock = 0, refuseBoost = 0, lastRefusalAt = -Infinity;
 let lastView, tokens;
 const target = () => phase === 'feed' ? getFriends().find(friend => !fed.has(friend.f.id)) : home;
 const inRange = point => point && distance(player,point) < (phase==='feed'&&log.feeder  ? .19 : .115);
 function sync() {
  const next = target(), name = phase === 'feed' ? next?.f.name : route.dock;
  const view = {...log, phase, pilot, earned, quota, fed:fed.size, name, message, boost:Math.ceil(cooldown),
   refuseBoost, range:!!inRange(next), rings:0};
  if (!lastView || Object.keys(view).some(key => view[key] !== lastView[key])) {
   lastView = view;onView(view);
  }
  if (phase !== 'dock' && next) track(next.x*2-1,1-next.y*2,Math.round(distance(player,next)*100),false);
 }
 function again() {
  Object.assign(player,home);fed.clear();xAxis.clear();yAxis.clear();boostBuffer.clear();
  phase='feed';earned=0;pilot=false;boost=0;cooldown=0;held=false;
  quota=Math.min(3,getFriends().length);message='Follow the beacon to find your first friend.';
  tokens=Array.from({length:6},(_,i)=>({x:.15+i*.14,y:.45+Math.sin(i*1.75)*.15}));
  sync();
 }
 function collect(points, point) {
  earned+=points;log.shells+=points;saveLog(log,route.key);
  reward?.(points,point.x*2-1,1-point.y*2,false);
 }
 function snack() {
  const friend=target();
  if (phase!=='feed' || !friend) return;
  if (!inRange(friend)) {message='Move closer to feed '+friend.f.name+'.';cue?.('snack',-1);sync();return;}
  fed.add(friend.f.id);pet(friend);collect(1,friend);
  cue?.('feed',fed.size);message=friend.f.name+' found a snack!';
  if (fed.size>=quota) {phase='return';pilot=false;message='Follow the beacon back to '+route.dock+'.';}
  sync();
 }
 const patrol = {
  again,
  guide() {pilot=!pilot;xAxis.clear();yAxis.clear();cue?.('beacon');sync();},
  steer(x,y) {turn=x;forward=y;if(x||y)pilot=false;},
  release() {turn=0;forward=0;},
  setDepth(value) {depth=value;if(value)pilot=false;},
  setSnackHeld(value) {held=value;if(value)snack();},
  key(name,down) {
   if (!down) {xAxis.release(name);yAxis.release(name);return;}
   xAxis.press(name);yAxis.press(name);
   if (name===' ') snack();
   if (name==='Shift') patrol.boost();
  },
  boost(fromBuffer=false) {
   if(phase==='dock')return;
   if(cooldown>0){
    if(!fromBuffer){
     boostBuffer.queue(clock,PATROL_FEEL.boostBufferMs);
     if(cooldown>PATROL_FEEL.boostBufferMs/1000&&shouldEmitRefusal(clock,lastRefusalAt)){
      lastRefusalAt=clock;refuseBoost++;cue?.('refuse');sync();
     }
    }
    return;
   }
   boostBuffer.clear();
   boost=log.motor?2.2:1.45;cooldown=log.turbo?4:6;cue?.('boost');sync();
  },
  buy(id) {
   const item=route.equipment.find(entry=>entry.id===id);
   if (!item||phase!=='dock'||log[id]||log.shells<item.cost)return;
   log.shells-=item.cost;log[id]=true;saveLog(log,route.key);cue?.('buy');sync();
  },
  update(dt) {
   if(phase==='dock')return;
   clock+=dt;
   boost=Math.max(0,boost-dt);cooldown=Math.max(0,cooldown-dt);
   if(cooldown===0&&boostBuffer.consume(clock))patrol.boost(true);
   const next=target(), speed=(log.motor ? .25:.20)*(boost?1.8:1);
   let dx=turn+xAxis.value();
   let dy=-forward-depth+yAxis.value();
   if(dx||dy)pilot=false;
   if(pilot&&next&&!inRange(next)){
    const gap=distance(player,next);
    dx=(next.x-player.x)/gap;dy=(next.y-player.y)/gap;
   }
   player.x=clamp(player.x+dx*dt*speed,.06,.94);
   player.y=clamp(player.y+dy*dt*speed,.17,.84);
   for (let i=tokens.length-1;i>=0;i--) {
    const token=tokens[i];
    if(distance(player,token)>(log.magnet ? .105:log.buddy ? .075:.044))continue;
    tokens.splice(i,1);collect(1,token);cue?.('shell');
   }
   if(phase==='return'&&distance(player,home)<.12){
    phase='dock';boostBuffer.clear();xAxis.clear();yAxis.clear();log.trips++;collect(2,home);cue?.('dock');message='';
   }else if (held&&phase==='feed'&&inRange(next)) snack();
   sync();
  },
  paint(ctx,width,height) {
   if(phase==='dock')return;
   for (const token of tokens) {
    oval(ctx,token.x*width,token.y*height,6,6,'#ffd989');
    oval(ctx,token.x*width-1,token.y*height-2,2,2,'#fff1c4');
   }
   const x=player.x*width,y=player.y*height;
   oval(ctx,home.x*width,home.y*height,18,9,'#f5f1da80');
   oval(ctx,x,y+7,21,7,'#151c3660');
   oval(ctx,x,y,22,12,route.colour);oval(ctx,x+1,y-4,10,8,'#e0f7fa');oval(ctx,x+4,y-4,5,5,'#477a92');
  },
 };
 again();
 return patrol;
}
