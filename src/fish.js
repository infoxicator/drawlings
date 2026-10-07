// The printable silhouette, Blender surface and scanned artwork share one coordinate system.
import {TEMPLATE_VERSION,templateCodeSVG} from './templateCodes.js';
export {TEMPLATE_VERSION} from './templateCodes.js';
export const toPaper = ([x,y]) => [500+x*1000/3.3,320-y*1000/3.3];
function curve(start,segments,steps=28){
 const out=[start];let p=start;
 for(const s of segments){for(let i=1;i<=steps;i++){const t=i/steps,u=1-t;out.push([u*u*u*p[0]+3*u*u*t*s[0]+3*u*t*t*s[2]+t*t*t*s[4],u*u*u*p[1]+3*u*u*t*s[1]+3*u*t*t*s[3]+t*t*t*s[5]]);}p=[s[4],s[5]];}
 return out;
}
const reefBody=curve([1.08,.515],[
 [1.075,.555,1.035,.595,1.002,.625],[.91,.69,.69,.78,.45,.80],
 [.12,.89,-.24,.84,-.53,.58],[-.72,.41,-.78,.16,-.89,.015],
 [-.96,-.065,-.82,-.245,-.61,-.39],[-.28,-.63,.04,-.63,.35,-.445],
 [.64,-.265,.81,.10,.96,.40],[1.00,.445,1.082,.465,1.08,.515]
]);
const reefTail=curve([-.78,.10],[[-1.03,.12,-1.36,.46,-1.54,.48],[-1.39,.23,-1.28,-.05,-1.30,-.18],[-1.30,-.34,-1.44,-.61,-1.50,-.64],[-1.14,-.64,-1.02,-.30,-.78,-.19],[-.77,-.10,-.77,.02,-.78,.10]]);
const reefDorsal=curve([.85,.64],[[.64,.97,.09,1.01,-.31,.83],[-.54,.72,-.71,.42,-.78,.25],[-.35,.66,.28,.73,.85,.64]]);
const reefAnal=curve([.58,-.25],[[.28,-.59,.18,-.89,.08,-1.01],[-.15,-.94,-.45,-.63,-.78,-.21],[-.41,-.40,.11,-.39,.58,-.25]]);
const pectoral=curve([.49,.02],[[.29,-.03,.08,-.22,-.02,-.40],[.25,-.40,.49,-.18,.49,.02]]);
export const TYPES={
 tropical:{label:'Tropical fish',subtitle:'A colourful little explorer',width:1.04,height:.86,depth:.32,mouth:{x:1.025,y:.515,width:.095,height:.017,projection:.047},outline:reefBody,eye:[.64,.40,.165],fins:[reefTail,reefDorsal,reefAnal,pectoral],pectoralIndex:3},
 puffer:{label:'Pufferfish',subtitle:'Small fish, big personality',width:.89,height:.77,depth:.48,mouth:{x:.90,y:.015,width:.10,height:.023,projection:.055},outline:curve([.973,.02],[[.982,.12,.80,.34,.69,.49],[.48,.85,-.12,.86,-.51,.58],[-.88,.27,-.86,-.36,-.47,-.60],[-.09,-.82,.56,-.73,.76,-.36],[.84,-.24,.975,-.09,.973,.02]]),eye:[.56,.30,.12],fins:[curve([-.67,.1],[[-.89,.12,-1.19,.43,-1.34,.41],[-1.24,.07,-1.24,-.22,-1.33,-.43],[-1.10,-.42,-.82,-.17,-.67,-.1],[-.64,-.02,-.64,.03,-.67,.1]]),curve([.27,.63],[[.24,.81,.05,.92,-.11,.91],[-.21,.91,-.35,.79,-.40,.68],[-.10,.72,.08,.71,.27,.63]]),curve([.24,-.58],[[.12,-.79,-.01,-.91,-.18,-.86],[-.26,-.82,-.28,-.70,-.30,-.63],[-.10,-.69,.12,-.67,.24,-.58]]),pectoral],pectoralIndex:3},
 dolphin:{label:'Dolphin',subtitle:'A playful ocean acrobat',width:1.55,height:.49,depth:.31,eye:[1.02,.15,.045],outline:curve([-1.26,-.035],[
 [-.87,.05,-.65,.15,-.40,.25],[-.11,.36,.23,.44,.58,.41],
 [.84,.39,1.04,.31,1.13,.18],[1.18,.10,1.22,.02,1.31,-.005],
 [1.41,-.035,1.52,-.045,1.56,-.085],[1.60,-.145,1.40,-.17,1.28,-.16],
 [1.19,-.22,1.03,-.28,.85,-.29],[.47,-.31,.18,-.24,-.16,-.19],
 [-.54,-.13,-.90,-.095,-1.26,-.035]
 ]),fins:[
 curve([-1.16,.015],[[-1.31,.09,-1.45,.24,-1.59,.25],[-1.59,.10,-1.48,-.025,-1.38,-.06],[-1.47,-.12,-1.56,-.24,-1.61,-.29],[-1.38,-.27,-1.24,-.13,-1.16,-.07],[-1.15,-.03,-1.15,-.005,-1.16,.015]]),
 curve([.39,.36],[[.24,.48,.19,.72,-.01,.80],[-.13,.85,-.27,.82,-.30,.76],[-.14,.64,-.13,.47,-.41,.26],[-.13,.31,.14,.34,.39,.36]]),
 curve([.65,-.14],[[.44,-.28,.34,-.52,.02,-.58],[-.14,-.61,-.34,-.59,-.42,-.53],[-.19,-.48,.03,-.38,.14,-.17],[.32,-.16,.49,-.15,.65,-.14]])
 ],pectoralIndex:2},
 jellyfish:{label:'Jellyfish',subtitle:'A little floating daydream',width:.72,height:.66,depth:.61,fins:[],tentacles:[]}
};
// Flip the shared reef silhouette vertically; the new paper UVs keep new handwriting upright.
const reef=TYPES.tropical;
reef.outline=reef.outline.map(([x,y])=>[x,-y]);
reef.fins=reef.fins.map(fin=>fin.map(([x,y])=>[x,-y]));
reef.eye=[reef.eye[0],-reef.eye[1],reef.eye[2]];
reef.mouth={...reef.mouth,y:-reef.mouth.y};
for(let k=0;k<7;k++){
 const points=[];const x=(k-3)*.16;
 for(let j=0;j<30;j++){const t=j/29;points.push([x+Math.sin(t*7+k)*.055,.12-t*(.94+(k%3)*.045)]);}
 TYPES.jellyfish.tentacles.push(points);
 TYPES.jellyfish.fins.push([...points.map(([x,y])=>[x-.025,y]),...points.toReversed().map(([x,y])=>[x+.025,y])]);
}
export function bodyOutline(type){const t=TYPES[type];if(t.outline)return t.outline;const out=[];
 for(let i=0;i<=64;i++){const theta=Math.PI-i*Math.PI/64;out.push([t.width*Math.cos(theta),.12+t.height*Math.sin(theta)]);}
 for(let i=1;i<32;i++){const x=t.width-i*2*t.width/32;out.push([x,.12-.045*Math.sin(i/32*Math.PI)-.014*Math.sin(i*.85)]);}return out;
}
// Intersect the exact printed curve at each body station. Blender lofts these cross-sections.
export function bodySections(type){if(type==='jellyfish')return null;const points=bodyOutline(type),xs=points.map(p=>p[0]),min=Math.min(...xs),max=Math.max(...xs),out=[];
 for(let i=0;i<=96;i++){const u=(1-Math.cos(Math.PI*i/96))/2,x=min+(max-min)*u,probe=Math.max(min+1e-7,Math.min(max-1e-7,x)),hits=[];
  for(let j=0;j<points.length;j++){const a=points[j],b=points[(j+1)%points.length];if((a[0]<=probe&&b[0]>probe)||(b[0]<=probe&&a[0]>probe))hits.push(a[1]+(probe-a[0])/(b[0]-a[0])*(b[1]-a[1]));}
  const top=Math.max(...hits),bottom=Math.min(...hits),depth=TYPES[type].depth*Math.pow(Math.sin(Math.PI*u),.56)*(type==='dolphin'?.55+.65*u:1);
  out.push([x,top,bottom,depth]);
 }return out;
}
export const PALETTES=[['#efce31','#ef603d','#fff6be'],['#58cddd','#fa4e59','#f5e968'],['#ed97b4','#bb4499','#ffe0df'],['#b69bed','#7564ce','#efe4ff'],['#f4ae57','#eb6455','#ffeeae'],['#8bd98c','#398d91','#edfccb']];
const paperPoints=points=>points.map(p=>toPaper(p).join(',')).join(' ');
function mouthSVG(type,stroke){const t=TYPES[type];if(!t.mouth)return '';const m=t.mouth,a=toPaper([m.x+m.projection,m.y]),b=toPaper([m.x-.11,m.y-.02]),c=toPaper([m.x-.20,m.y+.008]);return `<path d="M${a} Q${b} ${c}" fill="none" stroke="${stroke}" stroke-width="2.4" stroke-linecap="round"/>`;}
export function faceSVG(type,stroke='#344e56',coloured=false){const t=TYPES[type];if(type==='jellyfish')return [-.22,.22].map(x=>{const [px,py]=toPaper([x,.4]);return `<ellipse cx="${px}" cy="${py}" rx="17" ry="22" fill="white" stroke="${stroke}" stroke-width="2"/><circle cx="${px+3}" cy="${py}" r="8" fill="${stroke}"/>`;}).join('');
 const [x,y]=toPaper(t.eye),radius=t.eye[2]*1000/3.3;
 if(type==='dolphin')return `<ellipse cx="${x}" cy="${y}" rx="${radius*.72}" ry="${radius}" fill="${coloured?'#62434b':stroke}"/><path d="M ${toPaper([1.47,-.12])} Q ${toPaper([1.12,-.18])} ${toPaper([.95,-.07])}" fill="none" stroke="${coloured?'#e74669':stroke}" stroke-width="3" stroke-linecap="round"/>`;
 return `<circle cx="${x}" cy="${y}" r="${radius}" fill="#fffcf1" stroke="${stroke}" stroke-width="1.6"/><ellipse cx="${x+radius*.09}" cy="${y+radius*.04}" rx="${radius*.48}" ry="${radius*.57}" fill="${coloured?'#279da8':stroke}"/><ellipse cx="${x+radius*.12}" cy="${y+radius*.05}" rx="${radius*.19}" ry="${radius*.28}" fill="#185c71"/><circle cx="${x+radius*.20}" cy="${y-radius*.22}" r="${radius*.07}" fill="#fffffa"/>${mouthSVG(type,stroke)}`;
}
export function outlineSVG(type,fill='white',stroke='#32454a'){
 const t=TYPES[type],fin=(f,i)=>`<polygon points="${paperPoints(f)}" fill="${fill}" stroke="${stroke}" stroke-width="1.6" stroke-linejoin="round"/>`;
 return t.fins.filter((_,i)=>i!==t.pectoralIndex).map(fin).join('')+`<polygon points="${paperPoints(bodyOutline(type))}" fill="${fill}" stroke="${stroke}" stroke-width="2"/>`+(t.pectoralIndex!==undefined?fin(t.fins[t.pectoralIndex],t.pectoralIndex):'')+faceSVG(type,stroke);
}
export function templateSVG(type){return `<svg xmlns="http://www.w3.org/2000/svg" width="1120" height="860" viewBox="0 0 1120 860"><rect width="1120" height="860" fill="white"/><text x="60" y="52" font-family="sans-serif" font-size="24" font-weight="bold" fill="#18383c">little ocean / ${TYPES[type].label.toLowerCase()}</text><text x="60" y="83" font-family="sans-serif" font-size="15" fill="#52686b">Make it yours. Add colours, patterns, a name, a little bit of you.</text>${templateCodeSVG(type,888,5)}${templateCodeSVG(type,994,755)}<g transform="translate(60,110)"><rect x="1" y="1" width="998" height="638" rx="8" fill="none" stroke="#bdc9cb" stroke-dasharray="5 5"/>${outlineSVG(type)}${[[0,0],[976,0],[976,616],[0,616]].map(([x,y])=>`<rect x="${x}" y="${y}" width="24" height="24" fill="#142b30"/>`).join('')}</g><text x="60" y="789" font-family="sans-serif" font-size="15" fill="#52686b">1. Colour your fish   2. Photograph the whole sheet   3. Upload &amp; watch it swim</text><text x="60" y="821" font-family="sans-serif" font-size="13" fill="#52686b">Use the four black corners to align your photo. Print landscape, fit to page. Template: ${type} v${TEMPLATE_VERSION}</text><text x="60" y="844" font-family="sans-serif" font-size="12" fill="#52686b">Keep a QR code visible. We’ll recognise your ocean friend automatically.</text></svg>`;}
export function seededRandom(seed=1){return()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};}
function canvasPath(g,points){g.beginPath();points.forEach((p,i)=>{const [x,y]=toPaper(p);i?g.lineTo(x,y):g.moveTo(x,y);});g.closePath();}
function heart(g,x,y,size,colour){g.fillStyle=colour;g.beginPath();g.moveTo(x,y+size*.3);g.bezierCurveTo(x-size*1.2,y-size*.5,x-size*.3,y-size*.8,x,y-size*.3);g.bezierCurveTo(x+size*.4,y-size*.9,x+size*1.1,y-size*.35,x,y+size*.75);g.fill();}
function drawFace(g,type){const t=TYPES[type];if(type==='jellyfish'){for(const ex of [-.22,.22]){const [x,y]=toPaper([ex,.4]);g.fillStyle='#fff8e5';g.beginPath();g.ellipse(x,y,17,22,0,0,Math.PI*2);g.fill();g.fillStyle='#285263';g.beginPath();g.ellipse(x+3,y,7,10,0,0,Math.PI*2);g.fill();}return;}
 const [x,y]=toPaper(t.eye),r=t.eye[2]*1000/3.3;
 if(type==='dolphin'){g.fillStyle='#5e3d43';g.beginPath();g.ellipse(x,y,r*.72,r,0,0,Math.PI*2);g.fill();g.strokeStyle='#e94b6a';g.lineWidth=4;g.lineCap='round';g.beginPath();g.moveTo(...toPaper([1.47,-.12]));g.quadraticCurveTo(...toPaper([1.15,-.22]),...toPaper([.95,-.075]));g.stroke();return;}
 g.fillStyle='#fffbea';g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill();g.fillStyle='#2fa2ac';g.beginPath();g.ellipse(x+r*.09,y+r*.04,r*.48,r*.57,0,0,Math.PI*2);g.fill();g.fillStyle='#146477';g.beginPath();g.ellipse(x+r*.12,y+r*.05,r*.19,r*.28,0,0,Math.PI*2);g.fill();
 if(t.mouth){const m=t.mouth;g.strokeStyle='#327f86';g.lineWidth=2.7;g.lineCap='round';g.beginPath();g.moveTo(...toPaper([m.x+m.projection,m.y]));g.quadraticCurveTo(...toPaper([m.x-.11,m.y-.02]),...toPaper([m.x-.20,m.y+.008]));g.stroke();}
}
// These imperfect strokes are artwork, not a generated replacement for an uploaded drawing.
function writeLea(g){g.strokeStyle='#88c925';g.lineWidth=11;g.lineCap='round';g.lineJoin='round';g.beginPath();g.moveTo(420,278);g.quadraticCurveTo(425,340,412,381);g.lineTo(455,381);g.moveTo(487,350);g.bezierCurveTo(535,354,524,317,499,338);g.bezierCurveTo(465,366,495,391,521,378);g.moveTo(595,346);g.bezierCurveTo(566,324,547,342,555,367);g.bezierCurveTo(564,388,589,379,594,355);g.lineTo(598,382);g.stroke();}
export function demoCanvas(type,palette=0,name=''){
 const c=document.createElement('canvas');c.width=1000;c.height=640;const g=c.getContext('2d'),t=TYPES[type],colors=PALETTES[palette%PALETTES.length],r=seededRandom(palette+31);
 g.fillStyle=type==='dolphin'?'#fffdf0':colors[0];g.fillRect(0,0,1000,640);
 if(type==='dolphin'){
  // White crayon paper and a rainbow contour, like the supplied dolphin drawing.
  const shapes=[...t.fins,bodyOutline(type)];for(const [i,p] of shapes.entries()){canvasPath(g,p);g.fillStyle='#fffdf0';g.fill();for(const [j,col] of ['#f16c3e','#d92b81','#8c4eca'].entries()){g.save();g.translate(j*2-2,j*1.8-2);canvasPath(g,p);g.strokeStyle=col;g.lineWidth=9-j*2;g.globalAlpha=.85;g.stroke();g.restore();}}
  heart(g,690,355,48,'#e72764');
  // The dolphin swims both ways; its name remains drawn on its skin.
  writeLea(g);
 }else{
  t.fins.forEach((points,i)=>{if(type==='jellyfish')return;canvasPath(g,points);g.fillStyle=i===0?colors[2]:colors[1];g.fill();});
  canvasPath(g,bodyOutline(type));g.fillStyle=colors[0];g.fill();
  g.save();canvasPath(g,bodyOutline(type));g.clip();
  if(palette%3===0){g.strokeStyle=colors[2];g.lineWidth=35;g.globalAlpha=.65;for(let x=230;x<850;x+=145){g.beginPath();g.moveTo(x,70);g.bezierCurveTo(x+80,230,x-110,410,x-30,620);g.stroke();}}
  if(palette%3===1){heart(g,493,333,65,colors[1]);g.globalAlpha=.11;g.fillStyle=colors[2];for(let k=0;k<5;k++){g.beginPath();g.ellipse(290+r()*390,160+r()*310,16+r()*22,12+r()*18,0,0,Math.PI*2);g.fill();}}
  if(palette%3===2){g.globalAlpha=.6;g.fillStyle=colors[1];for(let k=0;k<42;k++){g.beginPath();g.arc(200+r()*570,90+r()*470,4+r()*10,0,Math.PI*2);g.fill();}}
  g.restore();
  if(t.pectoralIndex!==undefined){canvasPath(g,t.fins[t.pectoralIndex]);g.fillStyle=colors[1];g.globalAlpha=.78;g.fill();g.globalAlpha=1;}
  // Fine fin rays give the coloured membranes a natural structure.
  g.save();g.strokeStyle=colors[1];g.globalAlpha=.23;g.lineWidth=1.2;for(const points of t.fins.slice(0,3)){g.save();canvasPath(g,points);g.clip();g.beginPath();g.rect(0,0,1000,640);bodyOutline(type).forEach((p,i)=>{const [x,y]=toPaper(p);i?g.lineTo(x,y):g.moveTo(x,y);});g.closePath();g.clip('evenodd');const origin=toPaper(points[0]);for(let k=0;k<15;k++){g.beginPath();g.moveTo(...origin);g.lineTo(origin[0]-250,origin[1]-260+k*40);g.stroke();}g.restore();}g.restore();
 }
 // Dense pencil grain with small paper gaps, visible on the close-up models.
 const base=g.getImageData(0,0,1000,640);for(let i=0;i<base.data.length;i+=4){const grain=r();const mix=grain>.87?(grain-.87)*1.9:0,shade=.94+r()*.085;for(let k=0;k<3;k++)base.data[i+k]=Math.min(255,base.data[i+k]*shade*(1-mix)+249*mix);}g.putImageData(base,0,0);
 for(let i=0;i<4800;i++){const x=r()*1000,y=r()*640;g.strokeStyle=i%3?'#fffcee':colors[0];g.globalAlpha=.025+r()*.095;g.lineWidth=.4+r()*1.3;const angle=-Math.PI*.5+(r()-.5)*.8+Math.sin(x*.014)*.4,length=4+r()*16;g.beginPath();g.moveTo(x,y);g.lineTo(x+Math.cos(angle)*length,y+Math.sin(angle)*length);g.stroke();}g.globalAlpha=1;
 drawFace(g,type);
 if(name&&type!=='dolphin'){g.save();g.globalAlpha=.6;g.font='26px "Chalkboard SE", "Comic Sans MS", cursive';g.fillStyle='#34545e';g.translate(390,type==='jellyfish'?220:390);g.rotate(-.08);g.fillText(name,0,0);g.restore();}
 return c;
}
export function createSamples(){return [{id:'sample-1',type:'tropical',name:'Bubbles',artist:'Leo',palette:1},{id:'sample-2',type:'tropical',name:'Sunny',artist:'Mia',palette:0},{id:'sample-3',type:'puffer',name:'Peaches',artist:'Mia',palette:2},{id:'sample-4',type:'tropical',name:'Luna',artist:'Leo',palette:3},{id:'sample-5',type:'tropical',name:'Clementine',artist:'Mia',palette:4},{id:'sample-6',type:'puffer',name:'Pickle',artist:'Leo',palette:5},{id:'sample-7',type:'dolphin',name:'Lea',artist:'Lea',palette:1},{id:'sample-8',type:'jellyfish',name:'Jellybean',artist:'Leo',palette:0}];}
