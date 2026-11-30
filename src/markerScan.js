import {scanCanvas} from './scanCanvas.js';
import aruco from 'js-aruco2';
import {MARKER_DICTIONARY,markerIdentity,markerCorners,DRAWING_CORNERS,MARKER_SIZE} from './templateMarkers.js';
import {fitProjective,reprojectionErrors} from './projectiveFit.js';
import {project,validCorners} from './scan.js';
let detector;
const perimeter=m=>m.corners.reduce((sum,p,i)=>{const q=m.corners[(i+1)%4];return sum+Math.hypot(p.x-q.x,p.y-q.y);},0);
// A printed black border can produce two decoded contours. Collapse only nearby
// readings of the SAME code; separate copies still indicate multiple sheets.
export function deduplicateMarkers(markers){
 const unique=[];
 for(const marker of [...markers].sort((a,b)=>perimeter(b)-perimeter(a))){
  const duplicate=unique.some(other=>other.id===marker.id&&marker.corners.every((p,i)=>{
   const q=other.corners[i];return Math.hypot(p.x-q.x,p.y-q.y)<=Math.min(perimeter(marker),perimeter(other))*.03;
  }));
  // The outer contour is the printed square boundary used by the board geometry.
  if(!duplicate)unique.push(marker);
 }
 return unique;
}
export function alignMarkers(markers,width,height){
 const known=deduplicateMarkers(markers.map(m=>({...m,identity:markerIdentity(m.id)})).filter(m=>m.identity&&m.hammingDistance<=2));
 if(!known.length)return null;
 if(new Set(known.map(m=>`${m.identity.type}:${m.identity.modelVersion||0}`)).size>1||new Set(known.map(m=>m.id)).size!==known.length)return {status:'conflict',method:'markers'};
 const {type,version,modelVersion}=known[0].identity;
 const edge=known[0].corners,angle=Math.atan2(edge[1].y-edge[0].y,edge[1].x-edge[0].x);
 const result={status:'identified',method:'markers',type,version,...(modelVersion?{modelVersion}:{}),quarterTurns:((Math.round(angle/(Math.PI/2))%4)+4)%4,markerCount:known.length,alignment:'review',reason:'missing-markers'};
 if(known.length<3)return result;
 const paper=known.flatMap(m=>markerCorners(m.identity.corner)),photo=known.flatMap(m=>m.corners.map(p=>[p.x,p.y]));
 try{
  const h=fitProjective(paper,photo),inverse=fitProjective(photo,paper),errors=reprojectionErrors(inverse,photo,paper);
  const corners=DRAWING_CORNERS.map(p=>project(h,...p)).map(([x,y])=>[x/width,y/height]);
  if(!validCorners(corners))return {...result,reason:'outside-photo'};
  const minEdge=Math.min(...known.flatMap(m=>m.corners.map((p,i)=>{const next=m.corners[(i+1)%4];return Math.hypot(p.x-next.x,p.y-next.y);}))),rms=Math.sqrt(errors.reduce((s,e)=>s+e*e,0)/errors.length),maxError=Math.max(...errors);
  // Predict each marker from the others: a bad corner must not validate itself.
  let heldOutError=0;
  if(known.length===4)for(let i=0;i<4;i++){
   const keep=paper.map((_,j)=>j).filter(j=>Math.floor(j/4)!==i),fit=fitProjective(keep.map(j=>photo[j]),keep.map(j=>paper[j]));
   heldOutError=Math.max(heldOutError,...reprojectionErrors(fit,photo.slice(i*4,i*4+4),paper.slice(i*4,i*4+4)));
  }
  // Leaving one corner out extrapolates across the whole sheet from short
  // marker edges, magnifying a 1–2px contour error. Allow a quarter-marker
  // prediction error while keeping the full 16-corner fit tightly constrained.
  const reliable=rms<=2&&maxError<=4&&heldOutError<=MARKER_SIZE/4&&minEdge>=24;
  return {...result,corners,rms,maxError,heldOutError,minEdge,alignment:known.length===4&&reliable?'automatic':'review',reason:known.length===4&&reliable?null:reliable?'missing-markers':'uncertain-geometry'};
 }catch{return {...result,reason:'uncertain-geometry'};}
}
export function detectMarkerSheet(image){
 const w=image.naturalWidth||image.width,h=image.naturalHeight||image.height;
 const scale=Math.min(1,1800/Math.max(w,h)),c=scanCanvas();
 c.width=Math.round(w*scale);c.height=Math.round(h*scale);
 const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(image,0,0,c.width,c.height);
 detector??=new aruco.AR.Detector({dictionaryName:MARKER_DICTIONARY,maxHammingDistance:3});
 const markers=detector.detect(g.getImageData(0,0,c.width,c.height));
 return alignMarkers(markers,c.width,c.height);
}
