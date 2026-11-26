// Shared model-space outlines: the same traced curves are sculpted in Blender.
const paper=([x,y])=>[500+x*1000/3.3,320-y*1000/3.3];
const points=shape=>shape.map(p=>paper(p).map(v=>v.toFixed(2)).join(',')).join(' ');
export function zooFaceSVG(t,stroke='#344e56'){
 return t.parts.filter(p=>p.color==='ink').map(p=>`<polygon points="${points(p.points)}" fill="${stroke}"/>`).join('')+t.details.map(d=>`<polyline points="${points(d.points)}" fill="none" stroke="${stroke}" stroke-width="${Math.max(1.5,d.width*1000/3.3)}" stroke-linecap="round" stroke-linejoin="round"/>`).join('')+t.eyes.map(e=>{const [x,y]=paper([e.x,e.y]);return `<ellipse cx="${x}" cy="${y}" rx="${e.rx*1000/3.3}" ry="${e.ry*1000/3.3}" fill="${stroke}"/>`;}).join('');
}
export function zooOutlineSVG(t,fill='white',stroke='#344e56'){
 const pieces=t.coatOutline?[
  ...t.parts.filter(p=>['Tail','FarHindLeg','FarFrontLeg'].includes(p.name)),
  {points:t.coatOutline},
  ...t.parts.filter(p=>['Cape','HornFar','Ear','HornNear','Muzzle'].includes(p.name)),
 ]:t.parts;
 return pieces.map(p=>`<polygon points="${points(p.points)}" fill="${p.color==='ink'?stroke:fill}" stroke="${stroke}" stroke-width="1.7" stroke-linejoin="round"/>`).join('')+zooFaceSVG(t,stroke);
}
export function zooDemoCanvas(t){
 const c=document.createElement('canvas');c.width=1000;c.height=640;const g=c.getContext('2d');g.fillStyle='#fffdf5';g.fillRect(0,0,1000,640);
 for(const p of t.parts){g.beginPath();p.points.forEach((xy,i)=>{const [x,y]=paper(xy);i?g.lineTo(x,y):g.moveTo(x,y);});g.closePath();g.fillStyle=t.palette[p.color];g.fill();}
 g.strokeStyle=t.palette.ink;g.lineCap='round';g.lineJoin='round';
 for(const d of t.details){g.beginPath();g.lineWidth=Math.max(1.5,d.width*1000/3.3);d.points.forEach((xy,i)=>{const [x,y]=paper(xy);i?g.lineTo(x,y):g.moveTo(x,y);});g.stroke();}
 g.fillStyle=t.palette.ink;for(const e of t.eyes){g.beginPath();g.ellipse(...paper([e.x,e.y]),e.rx*1000/3.3,e.ry*1000/3.3,0,0,Math.PI*2);g.fill();}
 return c;
}
