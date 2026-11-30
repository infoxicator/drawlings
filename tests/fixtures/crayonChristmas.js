import {ALL_TYPES} from '../../src/fish.js';
import {crayonPhoto} from './crayonZoo.js';
import {featureMarks,inkChannel,measureMarks} from './zooTransfer.js';

// Independently chosen in the approved 1000 × 640 printable, in R / star / dot order.
export const landmarks={
 santa:[['Body',404,417],['RightMitten',760,238],['HatCrown',522,60]],
 reindeer:[['Body',349,353],['AntlerNear',624,120],['FarHindLeg',342,570]],
 snowman:[['BottomBall',419,520],['HatCrown',486,68],['ScarfTail',554,366]],
 elf:[['Body',430,427],['LeftBoot',450,574],['HatCrown',474,72]],
 penguin:[['Belly',478,465],['Wing_Left',318,398],['BeanieCrown',494,90]],
 polarbear:[['Body',314,289],['ScarfTail',544,362],['FarFrontLeg',652,550]],
 gingerbread:[['Body',451,403],['BowTieRight',540,254],['CheekLeft',440,154]],
 snowyowl:[['Wing_Near',312,278],['Wing_Far',746,424],['Body',410,488]],
};
const crossing={
 santa:[340,412],reindeer:[601,335],snowman:[531,318],elf:[421,324],
 penguin:[555,388],polarbear:[571,289],gingerbread:[447,256],snowyowl:[597,377],
};
// A small handwritten name in a different location from the three feature marks.
const signatures={
 santa:[500,335],reindeer:[266,325],snowman:[451,548],elf:[470,355],
 penguin:[437,494],polarbear:[325,344],gingerbread:[470,465],snowyowl:[243,199],
};
export async function christmasCrayonPhoto(type,{flat=false,pale=false}={}){
 const index=Object.keys(landmarks).indexOf(type);
 const coords=landmarks[type].map(([,x,y])=>[x,y]);
 const palette={},pastels=['#be86ac','#62a5a8','#dda76e','#9c8fc4','#c58d78','#a4b981','#799db5'];
 Object.keys(ALL_TYPES[type].palette).forEach((colour,i)=>palette[colour]=pastels[(i+index)%pastels.length]);
 if(pale)for(const key of Object.keys(palette)){
  const rgb=palette[key].slice(1).match(/../g).map(s=>Math.round(255-(255-parseInt(s,16))*.37));
  palette[key]='#'+rgb.map(n=>n.toString(16).padStart(2,'0')).join('');
 }
 const camera=index%2?{scale:1.75,mime:'image/jpeg'}:{};
 return crayonPhoto(type,palette,233+index,{...camera,turns:(index%3)+1,...(flat?{tilted:false,turns:0,scale:1,mime:'image/png'}:{}),decorate(g){
  // Unclipped wax sweeps cross the printed contours. The separate R has
  // asymmetric handwriting, so reversing it changes its measured footprint.
  const [x,y]=crossing[type];g.save();g.translate(x,y);g.lineCap='round';g.lineJoin='round';
  for(let i=0;i<4;i++){
   g.strokeStyle='rgba(123,74,135,'+(.4+i*.12)+')';g.lineWidth=2+i*.7;
   g.stroke(new Path2D('M-35 '+(i*3)+' Q-17 -8 0 3 T34 -4'));
  }
  g.restore();
  g.save();g.translate(...signatures[type]);g.scale(.85,.85);g.lineJoin=g.lineCap='round';
  g.strokeStyle='#762063';g.lineWidth=3.8;
  g.stroke(new Path2D('M0 10L2 -11L8 3L15 -10L14 11 M21 -1L20 10 M22 -8L22 -7 M38 1Q29 -7 26 4Q24 17 34 9L38 0L37 11L42 9'));
  g.restore();featureMarks(g,coords,.85);
 }});
}

// Check the visible pixel coordinates on the owning tile and count the same
// distinctive ink on *every* other tile, including parts hidden in the front view.
export function panelMarks(animal,classify=inkChannel){
 const type=animal.f.type,layout=JSON.parse(animal.model.getObjectByName('Animal_'+type).userData.drawingPanels);
 const g=animal.texture.image.getContext('2d'),sample=[];
 for(const [mark,[owner,x,y]] of landmarks[type].entries()){
  let foreign=0,own=0;
  for(const panel of layout.panels){
   const [w,h]=panel.source.slice(2),pixels=g.getImageData(...panel.at,w,h).data;
   for(let i=0;i<pixels.length;i+=4){
    if(classify(pixels,i)!==mark)continue;
    if(!panel.names.includes(owner))foreign++;
    else if(!panel.reverse&&Math.abs(i/4%w+panel.source[0]-x)<24&&Math.abs(Math.floor(i/4/w)+panel.source[1]-y)<24)own++;
   }
  }
  sample.push({owner,own,foreign});
 }
 return sample;
}

// Project the original marks through the GLB's first (paper) UV set onto
// their independently named parts, then render from both sides of the animal.
// This keeps a near wing's handwriting out of the oracle for the far wing.
export function measureOrbitMarks({THREE,type,meshes,camera,img,paint,uploaded},classify=inkChannel){
 const blank=new THREE.MeshBasicMaterial({color:0xffffff,side:THREE.DoubleSide,toneMapped:false});
 const textures=[],materials=[];
 function paperMaterial(owners){
  const visible=landmarks[type].filter(([name])=>owners.includes(name));
  if(!visible.length)return blank;
  const c=document.createElement('canvas');c.width=1000;c.height=640;
  const g=c.getContext('2d');g.fillStyle='white';g.fillRect(0,0,c.width,c.height);
  for(const [,x,y] of visible)g.drawImage(img,x-25,y-25,50,50,x-25,y-25,50,50);
  const texture=new THREE.CanvasTexture(c);texture.flipY=false;texture.colorSpace=THREE.SRGBColorSpace;
  // Match the inspector's sampling footprint, especially for a grazing view
  // of the owl's breast. Paper UV coordinates and ownership remain independent.
  texture.anisotropy=uploaded.map.anisotropy;
  const material=new THREE.MeshBasicMaterial({map:texture,side:THREE.DoubleSide,toneMapped:false});
  textures.push(texture);materials.push(material);return material;
 }
 const expected=meshes.map(mesh=>mesh.userData.paperGroups
  ?mesh.userData.paperGroups.map(paperMaterial)
  :paperMaterial(mesh.userData.paperParts||[mesh.userData.paperPart]));
 const views=type==='snowyowl'?{above:[0,7,.2],below:[0,-5,.2],profile:[0,1,6]}:{front:[0,1,6],back:[0,1,-6]};
 const results={};
 try{
  for(const [view,position] of Object.entries(views)){
   camera.position.set(...position);camera.lookAt(0,1,0);
   const actual=paint(uploaded);meshes.forEach((mesh,i)=>mesh.material=expected[i]);
   const predicted=paint(null);
   results[view]=measureMarks(actual,predicted,classify);
  }
  return results;
 }finally{blank.dispose();materials.forEach(m=>m.dispose());textures.forEach(t=>t.dispose());}
}

// Compare the complete handwritten name in printed space. Like the Zoo line
// check, accept two output pixels of antialiasing and camera resampling.
export function measureSignature(type,actual,expected,width,height){
 const [x,y]=signatures[type];
 const left=Math.floor((x-4)*width/1000),right=Math.ceil((x+41)*width/1000);
 const top=Math.floor((y-14)*height/640),bottom=Math.ceil((y+14)*height/640);
 function isInk(image,x,y){
  const i=4*((height-1-y)*width+x),r=image[i],g=image[i+1],b=image[i+2];
  return image[i+3]>200&&r>g+45&&b>g+40&&Math.abs(r-b)<42;
 }
 function coverage(source,target){
  let pixels=0,hits=0;
  for(let py=top;py<bottom;py++)for(let px=left;px<right;px++){
   if(!isInk(source,px,py))continue;
   pixels++;
   let hit=false;
   for(let dy=-2;dy<=2&&!hit;dy++)for(let dx=-2;dx<=2;dx++){
    if(dx*dx+dy*dy<=5&&isInk(target,px+dx,py+dy)){hit=true;break;}
   }
   if(hit)hits++;
  }
  return {pixels,hits};
 }
 // Keep the independent reference and registered WebGL pixels available
 // for close inspection at the actual scanner resolution.
 const sw=right-left,sh=bottom-top;
 const c=document.createElement('canvas');c.width=sw*2;c.height=sh;
 const g=c.getContext('2d'),out=g.createImageData(c.width,c.height);
 for(const [idx,source] of [expected,actual].entries())for(let y=0;y<sh;y++){
  const start=4*((height-1-top-y)*width+left);
  out.data.set(source.subarray(start,start+sw*4),4*(y*c.width+idx*sw));
 }
 g.putImageData(out,0,0);
 return {paper:coverage(expected,actual),model:coverage(actual,expected),crop:c.toDataURL()};
}
