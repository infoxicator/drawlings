import TYPES from './zoo-definitions.json' with {type:'json'};

// A square reference sheet and a marker sheet contain the same animal at different
// paper coordinates. Rectify the selected page first, then preserve its proportions.
export function normaliseZooReference(rectified,type){
 const f=TYPES[type].referenceFrame,c=document.createElement('canvas');c.width=1000;c.height=640;
 const g=c.getContext('2d');g.fillStyle='white';g.fillRect(0,0,1000,640);
 const pixelsPerUnit=1000/3.3,size=f.size*f.scale*pixelsPerUnit;
 g.drawImage(rectified,500-f.cx*f.scale*pixelsPerUnit,320-(f.floor*f.scale+.045-1)*pixelsPerUnit,size,size);
 return c;
}
