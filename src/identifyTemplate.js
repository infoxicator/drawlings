import jsQR from 'jsqr';
import {detectMarkerSheet} from './markerScan.js';
import {parseTemplatePayload} from './templateCodes.js';

// Decode locally. QR data only selects a known bundled model; it is never opened as a URL.
export function identifyTemplate(image){
 const board=detectMarkerSheet(image);
 if(board)return board;
 return identifyLegacyQR(image);
}
export function identifyLegacyQR(image){
 // Give small legacy QR modules enough pixels for the adaptive threshold.
 const scale=Math.min(2,1600/Math.max(image.naturalWidth,image.naturalHeight));
 const canvas=document.createElement('canvas');canvas.width=Math.round(image.naturalWidth*scale);canvas.height=Math.round(image.naturalHeight*scale);
 const g=canvas.getContext('2d',{willReadFrequently:true});g.drawImage(image,0,0,canvas.width,canvas.height);
 const matches=[];
 for(let i=0;i<4;i++){
  let code;
  // A second code or marks on the drawing can confuse a whole-page finder.
  // Overlapping regional passes isolate a code, including after photo rotation.
  const regions=[[0,0,1,1],...[[0,0],[.45,0],[0,.45],[.45,.45]].map(([x,y])=>[x,y,.55,.55])];
  for(const [rx,ry,rw,rh] of regions){
   const x=Math.floor(rx*canvas.width),y=Math.floor(ry*canvas.height),w=Math.floor(rw*canvas.width),h=Math.floor(rh*canvas.height);
   const pixels=g.getImageData(x,y,w,h);code=jsQR(pixels.data,w,h,{inversionAttempts:'dontInvert'});
   if(code){for(const key of Object.keys(code.location)){const p=code.location[key];if(p&&typeof p.x==='number')code.location[key]={x:p.x+x,y:p.y+y};}break;}
  }
  if(!code)break;
  const parsed=parseTemplatePayload(code.data);if(parsed)matches.push({...parsed,location:code.location});
  const corners=['topLeftCorner','topRightCorner','bottomRightCorner','bottomLeftCorner'].map(k=>code.location[k]);
  const xs=corners.map(p=>p.x),ys=corners.map(p=>p.y);g.fillStyle='white';g.fillRect(Math.min(...xs)-3,Math.min(...ys)-3,Math.max(...xs)-Math.min(...xs)+6,Math.max(...ys)-Math.min(...ys)+6);
 }
 if(!matches.length)return {status:'missing'};
 if(matches.some(m=>!m.supported))return {status:'unsupported'};
 if(new Set(matches.map(m=>`${m.version}:${m.type}`)).size>1)return {status:'conflict'};
 const match=matches[0],a=match.location.topLeftCorner,b=match.location.topRightCorner;
 const quarterTurns=((Math.round(Math.atan2(b.y-a.y,b.x-a.x)/(Math.PI/2))%4)+4)%4;
 return {status:'identified',method:'qr',alignment:'review',type:match.type,version:match.version,quarterTurns};
}
export async function rotatePhoto(image,quarterTurns=1){
 const turn=((quarterTurns%4)+4)%4;if(!turn)return image;
 const c=document.createElement('canvas'),w=image.naturalWidth,h=image.naturalHeight;
 c.width=turn%2?h:w;c.height=turn%2?w:h;
 const g=c.getContext('2d');g.translate(c.width/2,c.height/2);g.rotate(turn*Math.PI/2);g.drawImage(image,-w/2,-h/2);
 return new Promise((resolve,reject)=>{const result=new Image();result.onload=()=>resolve(result);result.onerror=()=>reject(new Error('Could not rotate this photo.'));result.src=c.toDataURL('image/png');});
}
