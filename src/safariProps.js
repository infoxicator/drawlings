import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';

// Static trim shares one shaded mesh, including pieces with different paint colours.
function paintedProp(){
 const pieces=[];
 function add(geometry,tint,x,y,z,pitch=0,roll=0){
  const piece=geometry.index?geometry.toNonIndexed():geometry;
  if(piece!==geometry)geometry.dispose();
  piece.deleteAttribute('uv');
  if(pitch)piece.rotateX(pitch);
  if(roll)piece.rotateZ(roll);
  piece.translate(x,y,z);
  const colors=new Float32Array(piece.attributes.position.count*3),color=new THREE.Color(tint);
  for(let i=0;i<colors.length;i+=3)color.toArray(colors,i);
  piece.setAttribute('color',new THREE.BufferAttribute(colors,3));
  pieces.push(piece);
 }
 return {
  box(tint,w,h,d,x,y,z,pitch=0,roll=0,bevel=0){
   add(bevel?new RoundedBoxGeometry(w,h,d,1,bevel):new THREE.BoxGeometry(w,h,d),tint,x,y,z,pitch,roll);
  },
  tube(tint,radius,height,x,y,z){
   add(new THREE.CylinderGeometry(radius,radius,height,10),tint,x,y,z);
  },
  add,
  geometry(){
   const geometry=mergeGeometries(pieces);
   for(const piece of pieces)piece.dispose();
   return geometry;
  }
 };
}

const timber=['#6e4630','#8c6342','#a27952','#bc9165'];
const green='#3d5c45',brass='#c59960',iron='#374139';
function crate(prop,x,y,z,width,height,depth){
 prop.box(timber[1],width,height,depth,x,y,z);
 for(const side of [-1,1]){
  prop.box(timber[3],width,.046,.032,x,y+side*(height*.5-.032),z+depth/2);
  prop.box(timber[0],.042,height,.032,x+side*(width*.5-.025),y,z+depth/2);
 }
 for(const rail of [-1,0,1])prop.box(timber[0],width,.009,.008,x,y+rail*.064-.032,z+depth/2+.015,0,0,0);
 prop.box(iron,.102,.031,.013,x,y+.074,z+depth/2+.019,0,0,.004);
}

export function rangerStation(){
 const group=new THREE.Group();
 group.name='Safari ranger station';
 const prop=paintedProp();
 prop.box(timber[0],2.22,.14,1.42,0,.10,.04,0,0,.016);
 for(let i=0;i<12;i++){
  prop.box(timber[i%3+1],.176,.049,1.42,(i-5.5)*.183,.198,.04,0,0,.008);
 }
 prop.box(timber[1],1.00,.081,.23,0,.058,.87,0,0,.009);
 prop.box(timber[3],1.00,.086,.18,0,.127,.78,0,0,.009);
 for(const x of [-.91,.91])for(const z of [-.49,.55]){
  prop.box(timber[1],.112,1.65,.108,x,1.014,z,0,0,.011);
  prop.box(iron,.132,.106,.128,x,.26,z);
  prop.box(brass,.125,.046,.12,x,1.62,z,0,0,.005);
 }
 for(const z of [-.50,.55])prop.box(timber[0],2.02,.10,.115,0,1.72,z);
 for(const x of [-.9,.9])prop.box(timber[0],.105,.09,1.19,x,1.72,.02);
 for(const direction of [-1,1]){
  prop.box('#b8a170',2.47,.072,.78,0,1.88,direction*.353,direction*.275,0,.012);
  prop.box('#dbc18d',2.48,.045,.043,0,1.785,direction*.733);
  prop.box('#79603e',2.43,.052,.033,0,1.748,direction*.733);
  for(let i=-3;i<=3;i++){
   prop.box(i%2?'#c4ad7e':'#ceba8a',.021,.016,.74,i*.35,1.929,direction*.353,direction*.275,0,.003);
  }
  prop.box(timber[3],.061,.38,.068,direction*.76,1.54,.551,0,direction*.72,.009);
 }
 prop.box('#e0c693',2.49,.056,.078,0,1.998,0,0,0,.012);
 prop.box(timber[0],1.62,.50,.079,0,1.448,-.425);
 prop.box(green,1.54,.444,.048,0,1.448,-.379);
 prop.box(timber[1],1.63,.052,.072,0,1.203,-.398,0,0,.006);
 prop.box(timber[3],1.63,.052,.072,0,1.695,-.398,0,0,.006);

 crate(prop,-.59,.354,.05,.57,.273,.43);
 crate(prop,-.59,.581,.03,.43,.179,.34);
 crate(prop,.54,.376,.13,.51,.318,.41);
 prop.tube('#677f67',.12,.25,.65,.654,.13);
 prop.tube(iron,.095,.032,.65,.787,.13);
 prop.tube('#9a583a',.08,.163,.4,.625,.13);
 prop.tube(brass,.061,.025,.4,.715,.13);
 const shelter=new THREE.Mesh(prop.geometry(),new THREE.MeshStandardMaterial({vertexColors:true,roughness:.8}));
 shelter.castShadow=shelter.receiveShadow=true;group.add(shelter);

 const board=document.createElement('canvas');board.width=512;board.height=144;
 const ctx=board.getContext('2d');ctx.fillStyle=green;ctx.fillRect(0,0,512,144);
 ctx.strokeStyle='#d9bd80';ctx.lineWidth=4;ctx.strokeRect(10,10,492,124);
 ctx.fillStyle='#e9d5a4';ctx.textAlign='center';ctx.font='700 20px sans-serif';
 ctx.fillText('M E A D O W   R E S E R V E',256,53);
 ctx.fillStyle='#fff1cc';ctx.font='bold 38px sans-serif';ctx.fillText('RANGER STATION',256,106);
 const texture=new THREE.CanvasTexture(board);texture.colorSpace=THREE.SRGBColorSpace;
 const sign=new THREE.Mesh(new THREE.PlaneGeometry(1.46,.411),new THREE.MeshBasicMaterial({map:texture}));
 sign.position.set(0,1.448,-.349);group.add(sign);
 return {group,dispose(){texture.dispose();}};
}

export function safariArches(count){
 const prop=paintedProp();
 prop.add(new THREE.TorusGeometry(1.29,.068,7,24,Math.PI),'#aa7943',0,0,0);
 for(const x of [-1.29,1.29]){
  prop.box(timber[0],.17,.40,.20,x,.174,0);
  prop.box(brass,.202,.115,.226,x,.075,0);
  prop.box('#dcca9a',.189,.052,.212,x,.297,0);
 }
 for(let i=1;i<8;i++){
  const a=i*Math.PI/8,x=Math.cos(a)*1.29,y=Math.sin(a)*1.29;
  prop.box(i%2?green:'#7a9260',.104,.166,.103,x,y-.078,.002,0,a-Math.PI/2);
  prop.box('#d6bc75',.092,.045,.116,x,y-.022,0,0,a-Math.PI/2);
 }
 const geometry=prop.geometry();geometry.scale(2.05,1.95,1.28);
 const arches=new THREE.InstancedMesh(geometry,new THREE.MeshStandardMaterial({
  vertexColors:true,roughness:.65,metalness:.09
 }),count);
 arches.name='Safari arch instances';arches.count=0;arches.visible=false;arches.frustumCulled=false;
 arches.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
 const bounds=new THREE.Sphere(new THREE.Vector3(),3.24);
 return {
  mesh:arches,
  sync(gates,frustum){
   let count=0;
   for(const gate of gates){
    if(!gate.visible)continue;
    bounds.center.copy(gate.position);bounds.center.y+=.84;
    if(!frustum.intersectsSphere(bounds))continue;
    gate.updateMatrix();arches.setMatrixAt(count++,gate.matrix);
   }
   arches.count=count;arches.visible=count>0;
   if(count)arches.instanceMatrix.needsUpdate=true;
  }
 };
}

export function pondLookout(){
 const prop=paintedProp();
 for(let i=0;i<8;i++)prop.box(timber[i%3+1],.142,.058,.88,(i-3.5)*.146,.182,0,0,0,.009);
 for(const x of [-.51,.51])for(const z of [-.33,.33]){
  prop.box(timber[0],.086,.72,.087,x,.35,z);
  prop.box(brass,.101,.058,.104,x,.724,z,0,0,.006);
 }
 prop.box(timber[3],1.15,.07,.12,0,.66,.35);
 prop.box(timber[1],1.15,.041,.082,0,.43,.35);
 prop.box(timber[1],.73,.08,.125,0,.071,-.475);
 const lookout=new THREE.Mesh(prop.geometry(),new THREE.MeshStandardMaterial({vertexColors:true,roughness:.82}));
 lookout.name='Pond lookout';
 lookout.castShadow=lookout.receiveShadow=true;
 return lookout;
}

export function safariCourseSigns(stops){
 const board=document.createElement('canvas');board.width=512;board.height=stops.length*112;
 const ctx=board.getContext('2d'),parts=[],posts=paintedProp();
 ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='700 43px sans-serif';
 stops.forEach(({name,position,heading},i)=>{
  const top=i*112;
  ctx.fillStyle=green;ctx.fillRect(0,top,512,112);
  ctx.strokeStyle='#dbbd88';ctx.lineWidth=5;ctx.strokeRect(9,top+9,494,94);
  ctx.fillStyle='#fff1cc';ctx.fillText(name,256,top+57,476);
  const {x,y,z}=position;
  posts.tube(timber[0],.072,.85,x,y+.4,z);
  for(const side of [0,Math.PI]){
   const face=new THREE.PlaneGeometry(1.90,.414);
   const uv=face.attributes.uv;
   for(let j=0;j<uv.count;j++)uv.setY(j,1-(i+1-uv.getY(j))/stops.length);
   face.translate(0,.87,.045);face.rotateY(heading+side);face.translate(x,y,z);parts.push(face);
  }
 });
 const texture=new THREE.CanvasTexture(board);texture.colorSpace=THREE.SRGBColorSpace;
 const labels=new THREE.Mesh(mergeGeometries(parts),new THREE.MeshBasicMaterial({map:texture}));
 parts.forEach(part=>part.dispose());
 const group=new THREE.Group();group.name='Safari viewing signs';
 group.add(labels,new THREE.Mesh(posts.geometry(),new THREE.MeshStandardMaterial({vertexColors:true,roughness:.86})));
 return {group,dispose(){texture.dispose();}};
}
