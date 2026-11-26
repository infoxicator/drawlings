import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {Matrix4,Vector3,Quaternion} from 'three';
import {ALL_TYPES,TYPES,toPaper,templateSVG} from '../src/fish.js';
import {markerId,markerIdentity,markerCorners} from '../src/templateMarkers.js';
import {alignMarkers} from '../src/markerScan.js';
const zoo=Object.entries(ALL_TYPES).filter(([,t])=>t.habitat==='zoo');
for(const [type,t] of zoo)test(`${type}: Blender paint coordinates and printable marker sheet agree`,()=>{
 assert.equal(TYPES[type],undefined,'zoo species stay out of aquarium model selection');
 for(const p of [t.outline,...t.fins].flat()){const [x,y]=toPaper(p);assert.ok(x>=0&&x<=1000&&y>=0&&y<=640,'template fits the drawing rectangle');}
 const markers=[0,1,2,3].map(corner=>({id:markerId(type,corner),hammingDistance:0,corners:markerCorners(corner).map(([x,y])=>({x,y}))}));
 for(const m of markers)assert.equal(markerIdentity(m.id).type,type);
 const aligned=alignMarkers(markers,1208,848);assert.equal(aligned.type,type);assert.equal(aligned.alignment,'automatic');
 assert.equal(fs.readFileSync(`public/templates/${type}.svg`,'utf8'),templateSVG(type));
 const buffer=fs.readFileSync(`public/models/${type}.glb`),length=buffer.readUInt32LE(12),g=JSON.parse(buffer.toString('utf8',20,20+length)),binary=buffer.subarray(28+length);
 assert.ok(g.nodes.some(n=>n.name===`Animal_${type}`));
 const worlds=new Map();function visit(index,parent=new Matrix4()){const n=g.nodes[index],local=n.matrix?new Matrix4().fromArray(n.matrix):new Matrix4().compose(new Vector3(...(n.translation||[0,0,0])),new Quaternion(...(n.rotation||[0,0,0,1])),new Vector3(...(n.scale||[1,1,1]))),world=parent.clone().multiply(local);worlds.set(index,world);for(const child of n.children||[])visit(child,world);}g.scenes[0].nodes.forEach(i=>visit(i));
 function floats(index){const a=g.accessors[index],v=g.bufferViews[a.bufferView];return new Float32Array(binary.buffer,binary.byteOffset+(a.byteOffset||0)+(v.byteOffset||0),a.count*({VEC2:2,VEC3:3}[a.type]));}
 let checked=0;
 g.nodes.forEach((n,index)=>{
  if(!/^(Paint|Mapped)_/.test(n.name))return;
  for(const p of g.meshes[n.mesh].primitives){
   const xyz=floats(p.attributes.POSITION),uv=floats(p.attributes.TEXCOORD_0);
   for(let i=0;i<uv.length/2;i+=13){
    const v=new Vector3(...xyz.subarray(i*3,i*3+3)).applyMatrix4(worlds.get(index));
    const x=(uv[i*2]-.5)*3.3,y=(.5-uv[i*2+1])*2.112;
    if(type==='elephant'&&n.name.startsWith('Paint_Nostril')){
     assert.ok(v.x>1.4&&v.y>1.25,'each nostril lies on the upturned trunk tip');
    }
    assert.ok(uv[i*2]>=0&&uv[i*2]<=1&&uv[i*2+1]>=0&&uv[i*2+1]<=1,'paper stays inside the drawing');
    if(type==='butterfly'){
     const tol=n.name.includes('Antenna')?.017:1e-5;
     assert.ok(Math.abs(x-v.z)<tol,n.name+' printed wingspan');
     assert.ok(Math.abs(y-v.x/.83)<1e-5,n.name+' printed head-tail axis');
    }else if(type==='eagle'){
     if(n.name.startsWith('Paint_Wing_')){
      const near=n.name.includes('Near'),sign=near?1:-1;
      const poly=t.parts.find(p=>p.name===(near?'Wing_Near':'Wing_Far')).points;
      const axis=near?[-.63,.777]:[.924,-.383];
      const spans=poly.map(([px,py])=>axis[0]*px+axis[1]*py);
      const lo=Math.min(...spans),hi=Math.max(...spans);
      const fraction=(x*axis[0]+y*axis[1]-lo)/(hi-lo);
      assert.ok(Math.abs(v.z*sign-(.043+1.52*fraction))<.0001,'wingtip ink reaches the tip in flight');
     }else{
      assert.ok(Math.abs(v.x-(.925*(x+.02)+.38*(y+.07)))<1e-5,n.name+' longitudinal alignment');
      assert.ok(Math.abs(v.y-(1.04-.38*(x+.02)+.925*(y+.07)))<1e-5,n.name+' vertical alignment');
     }
    }else{
     assert.ok(Math.abs(x-v.x)<1e-5,n.name+' horizontal paint alignment');
     assert.ok(Math.abs(y-(v.y-1))<1e-5,n.name+' vertical paint alignment');
    }
    checked++;
   }
  }
 });
 assert.ok(checked>20);
});

test('new and legacy zoo sheets select their own geometry and cannot be mixed',()=>{
 const order=['zebra','lion','pangolin','elephant','buffalo','rhino','butterfly','eagle'];
 for(const [index,type] of order.entries()){
  const board=base=>[0,1,2,3].map(corner=>({id:base+index*4+corner,hammingDistance:0,corners:markerCorners(corner).map(([x,y])=>({x,y}))}));
  const old=alignMarkers(board(200),1208,848),current=alignMarkers(board(120),1208,848);
  assert.equal(old.type,type);assert.equal(old.modelVersion,1);assert.equal(old.alignment,'automatic');
  assert.equal(current.type,type);assert.equal(current.modelVersion,2);assert.equal(current.alignment,'automatic');
  assert.equal(alignMarkers([...board(200).slice(0,2),...board(120).slice(2)],1208,848).status,'conflict');
  assert.ok(fs.existsSync(`public/models/zoo-v1/${type}.glb`),'saved drawings keep their original UV geometry');
 }
});

test('butterfly markings are painted into the four skinned wing membranes',()=>{
 const b=fs.readFileSync('public/models/butterfly.glb'),n=b.readUInt32LE(12),g=JSON.parse(b.toString('utf8',20,20+n));
 const wings=g.nodes.filter(n=>n.name.startsWith('Paint_Wing_'));
 assert.equal(wings.length,4);
 for(const wing of wings){
  assert.ok(g.skins[wing.skin].joints.some(i=>g.nodes[i].name===wing.name.slice(6)));
  const p=g.meshes[wing.mesh].primitives[0];
  assert.ok(p.attributes.WEIGHTS_0!==undefined&&p.attributes.TEXCOORD_1!==undefined);
  assert.ok(g.materials[p.material].pbrMetallicRoughness.baseColorTexture);
 }
});

for(const [type,oldMarker] of [['buffalo',136],['lion',124]])test(type+' sheets keep the previous printed skin available',()=>{
 const board=[0,1,2,3].map(corner=>({id:markerId(type,corner),hammingDistance:0,corners:markerCorners(corner).map(([x,y])=>({x,y}))}));
 assert.equal(alignMarkers(board,1208,848).modelVersion,3);
 assert.equal(alignMarkers([{...board[0],id:oldMarker},...board.slice(1)],1208,848).status,'conflict');
 assert.ok(fs.existsSync('public/models/zoo-v2/'+type+'.glb'));
});
