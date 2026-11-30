// Run npm run test:sleigh-perf for fresh, isolated production Chrome measurements.
import {readFile,writeFile,mkdir,mkdtemp} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {spawn} from 'node:child_process';
import {availableParallelism,loadavg} from 'node:os';

function frameWindow(frames,start,duration){
 const intervals=frames.filter(f=>f.start<start+duration&&f.start+f.ms>start).map(f=>f.ms).sort((a,b)=>a-b);
 if(!intervals.length)throw Error('Missing frame window');
 return {frames:intervals.length,maxMs:intervals.at(-1),p99Ms:intervals[Math.ceil(.99*intervals.length)-1]};
}

export function departureMetrics(capture){
 const {marks,frames,boarded,keydown}=capture,clicked=marks['board-click'];
 if(!(clicked>=marks['village-ready']&&boarded>clicked&&keydown>=boarded))throw Error('Missing ordered launch and keyboard events');
 if(frames.at(-1).start<keydown+9900)throw Error('Incomplete flight capture');
 const firstPaint=capture.paints?.find(f=>f.start+f.ms>=keydown);
 const firstReward=capture.rewards?.find(reward=>reward.t>=boarded);
 const paintTime=firstPaint&&firstPaint.start+firstPaint.ms;
 return {adapter:capture.adapter,stars:capture.stars,firstSteeringPaintMs:firstPaint?paintTime-keydown:null,
  movingScene:firstPaint?frameWindow(capture.paints,paintTime+.01,9900):null,villageMs:marks['village-ready']-marks['enter-village'],
  preparationAfterVillageMs:marks['sleigh-prepared']-marks['village-ready']||null,
  clickToControlsMs:boarded-clicked,entryToControlsMs:boarded-marks['enter-village'],
  firstControls:frameWindow(frames,boarded,500),firstPickup:firstReward?frameWindow(frames,firstReward.t-20,100):null,
  flight:frameWindow(frames,keydown,10000)};
}

export function performanceFailures(metrics){
 const failures=[];
 // At 60 Hz a missed refresh exceeds 25 ms. Check both GPU paths at handoff and in motion.
 if(metrics.clickToControlsMs>450)failures.push('boarding exceeded 450 ms');
 if(metrics.firstControls.maxMs>25)failures.push('first half-second exceeded 25 ms');
 if(metrics.firstPickup?.maxMs>25)failures.push('first pickup exceeded 25 ms');
 if(metrics.flight.maxMs>25)failures.push('flight exceeded 25 ms');
 if(metrics.flight.p99Ms>20)failures.push('flight p99 exceeded 20 ms');
 if(metrics.firstSteeringPaintMs>42)failures.push('first steering paint exceeded 42 ms');
 if(metrics.movingScene?.maxMs>25||metrics.movingScene?.p99Ms>20)failures.push('scene submission lost its frame budget');
 return failures;
}

async function main(){
 const {preview}=await import('vite');
 const server=await preview({preview:{host:'127.0.0.1',port:0,open:false}});
 try{
  await mkdir('tmp',{recursive:true});
  const output=process.argv[2]||await mkdtemp('tmp/sleigh-perf-');await mkdir(output,{recursive:true});
  const port=server.httpServer.address().port;
  const report={},problems=[];
  for(const [name,flags] of [['software',{}],['direct-key',{TRACE_RUSH:'1',TRACE_IMMEDIATE:'1'}],['software-repeat',{}],['native',{PROFILE_HARDWARE:'1'}],['native-direct',{PROFILE_HARDWARE:'1',TRACE_RUSH:'1',TRACE_IMMEDIATE:'1'}]]){
   const prefix=join(output,name),loadBefore=loadavg()[0];
   await new Promise((ok,fail)=>{
    const child=spawn(process.execPath,['scripts/christmas/flight_trace.mjs',prefix],{stdio:'inherit',
     // Capture actual play by default. Detailed GPU tracing is a separate
     // experiment: running the software driver and recording its command
     // stream compete for CPU on the same device.
     env:{...process.env,TRACE_TIMING_ONLY:process.env.TRACE_TIMING_ONLY??(process.env.TRACE_COMMANDS?'0':'1'),PROFILE_HARDWARE:'0',TRACE_RUSH:'',TRACE_INLINE:'',TRACE_IMMEDIATE:'',...flags,PLAYWRIGHT_BASE_URL:'http://127.0.0.1:'+port}});
    child.once('error',fail);child.once('exit',code=>code===0?ok():fail(Error(name+' trace exited '+code)));
   });
   const metrics=departureMetrics(JSON.parse(await readFile(prefix+'.json','utf8')));
   if(!metrics.movingScene||metrics.movingScene.frames<450)throw Error('Missing active scene paints in '+name);
   if(!flags.PROFILE_HARDWARE&&!/swiftshader/i.test(metrics.adapter))throw Error('Software GL required');
   if(flags.PROFILE_HARDWARE&&/swiftshader/i.test(metrics.adapter))throw Error('Native GPU required');
   if(flags.PROFILE_HARDWARE&&!metrics.firstPickup)throw Error('Missing native pickup animation');
   metrics.host={logicalCPUs:availableParallelism(),oneMinuteLoadBefore:loadBefore,oneMinuteLoadAfter:loadavg()[0]};
   report[name]=metrics;
   problems.push(...performanceFailures(metrics).map(reason=>name+' '+reason));
   await writeFile(join(output,'budget.json'),JSON.stringify({report,problems},null,2)+'\n');
  }
  if(problems.length)throw Error(problems.join('\n'));
  console.log('All five departure budgets passed. '+output);
 }finally{await server.close();}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)await main();
