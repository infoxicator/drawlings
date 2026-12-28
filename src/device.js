const CONSOLE='drawlings-console',TROUBLE='drawlings-3d-trouble',LOSS='drawlings-3d-loss',WORKED='drawlings-3d-worked',WEEK=7*24*60*60*1000;
export const LIGHT_PIXELS=1280*720;
function read(key){try{return localStorage.getItem(key);}catch{return null;}}
function write(key,value){try{localStorage.setItem(key,value);}catch{/* The setting lasts for this visit only. */}}

// Edge on an Xbox can introduce itself as an ordinary PC. The graphics driver
// still gives it away, so that is remembered once a scene has started.
export const isConsoleCard=card=>/\bSraKmd/i.test(card||'');
let consoleCard;
export const onConsole=()=>/\bxbox\b/i.test(navigator.userAgent)||(consoleCard??=read(CONSOLE)==='1');
export function recogniseConsole(card){
 if(consoleCard||!isConsoleCard(card))return;
 consoleCard=true;write(CONSOLE,'1');applyLightGraphics();
 document.dispatchEvent(new Event('drawlings-console'));
}

// Browsers turn 3D off after repeated graphics crashes. A device that has just
// lost 3D gets lighter scenes for a week: fewer pixels and smaller shadows, with
// smooth edges kept. ?quality=light or ?quality=full overrides that.
export function prefersLight({search='',trouble=0,now=Date.now()}){
 const chosen=new URLSearchParams(search).get('quality');
 if(chosen==='light'||chosen==='full')return chosen==='light';
 return trouble>0&&now-trouble<WEEK;
}
let light;
export function lightGraphics(){
 light??=prefersLight({search:location.search,trouble:Number(read(TROUBLE))});
 return light;
}
// Panels skip their blur on every console. The 3D picture there stays the same.
export function applyLightGraphics(){document.documentElement.toggleAttribute('data-plain-panels',onConsole()||lightGraphics());}
export function rememberGraphicsTrouble(){
 write(TROUBLE,String(Date.now()));light=undefined;applyLightGraphics();
}
// Kept on this device only, and shown with the browser's message.
export function rememberLoss({world,ride,since,readyAt,size,scenes,card}){
 const after=time=>Math.round((time-since)/1000),seconds=after(performance.now());
 const progress=ride?'':readyAt?`picture ready at ${after(readyAt)}, `:'picture still loading, ';
 write(LOSS,`${ride?`${world} ride`:world}, ${seconds} seconds in, ${progress}scene ${scenes}, ${size}, ${lightGraphics()?'lighter':'full'} 3D${card?`, ${card}`:''}`);
}
export const lastLoss=()=>read(LOSS)||'';
export const rememberGraphicsWorked=()=>write(WORKED,'1');
export const graphicsWorkedBefore=()=>read(WORKED)==='1';
