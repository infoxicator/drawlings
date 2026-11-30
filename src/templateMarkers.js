import aruco from 'js-aruco2';
import {CHRISTMAS_TYPES,TEMPLATE_TYPES,TEMPLATE_VERSION} from './templateCodes.js';
export const MARKER_DICTIONARY='ARUCO_MIP_36h12';
export const SHEET={width:1208,height:848,x:104,y:104,drawingWidth:1000,drawingHeight:640};
export const DRAWING_CORNERS=[[104,104],[1104,104],[1104,744],[104,744]];
export const MARKER_SIZE=64;
export const MARKER_POSITIONS=[[24,24],[1120,24],[1120,760],[24,760]];
const dictionary=new aruco.AR.Dictionary(MARKER_DICTIONARY);
// The page margins are trimmed; marker-to-drawing geometry is unchanged.
// Zoo generations use distinct IDs so a photo selects its matching skin.
// Aquarium 40–55, original zoo 200–231, second zoo 120–151, revised buffalo 152–155 and lion 156–159.
export function markerId(type,corner){
 const index=TEMPLATE_TYPES.indexOf(type);
 if(index<0||!Number.isInteger(corner)||corner<0||corner>3)throw new Error('Unknown template marker');
 if(CHRISTMAS_TYPES.includes(type))return 160+4*CHRISTMAS_TYPES.indexOf(type)+corner;
 if(type==='lion')return 156+corner;
 if(type==='buffalo')return 152+corner;
 return (index<4?40+index*4:120+(index-4)*4)+corner;
}
export function markerIdentity(id){
 if(!Number.isInteger(id))return null;
 if(id>=160&&id<=191)return {type:CHRISTMAS_TYPES[Math.floor((id-160)/4)],corner:id%4,version:5,modelVersion:1};
 if(id>=156&&id<=159)return {type:'lion',corner:id-156,version:5,modelVersion:3};
 if(id>=152&&id<=155)return {type:'buffalo',corner:id-152,version:5,modelVersion:3};
 const current=id>=120&&id<152;
 const index=id>=40&&id<=55?Math.floor((id-40)/4):current?4+Math.floor((id-120)/4):id>=200&&id<232?4+Math.floor((id-200)/4):-1;
 if(index<0)return null;
 return {type:TEMPLATE_TYPES[index],corner:id%4,version:5,...(index>=4?{modelVersion:current?2:1}:{})};
}
export function markerCorners(corner){const [x,y]=MARKER_POSITIONS[corner],s=MARKER_SIZE;return [[x,y],[x+s,y],[x+s,y+s],[x,y+s]];}
export function markerSVG(type,corner){
 const id=markerId(type,corner),bits=dictionary.codeList[id],[x,y]=MARKER_POSITIONS[corner],cell=MARKER_SIZE/8;
 let svg=`<g class="template-marker" data-marker-id="${id}" transform="translate(${x},${y})"><rect x="-12" y="-12" width="88" height="88" fill="white"/><rect width="64" height="64" fill="black"/>`;
 for(let row=0;row<6;row++)for(let col=0;col<6;col++)if(bits[row*6+col]==='1')svg+=`<rect x="${(col+1)*cell}" y="${(row+1)*cell}" width="${cell}" height="${cell}" fill="white"/>`;
 return svg+'</g>';
}
export function markerSheetSVG(type){
 if(TEMPLATE_VERSION!==5)throw new Error('Assign a new board ID range before changing the marker layout');
 return [0,1,2,3].map(i=>markerSVG(type,i)).join('');
}
