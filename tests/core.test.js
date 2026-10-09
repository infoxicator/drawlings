import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {homography,project,validCorners} from '../src/scan.js';
import {TYPES,bodyOutline,toPaper,templateSVG} from '../src/fish.js';
test('perspective correction maps every paper corner to a tilted photograph',()=>{
 const corners=[[120,90],[1070,160],[980,820],[190,740]],h=homography(corners);
 for(const [i,p] of [[0,[0,0]],[1,[1000,0]],[2,[1000,640]],[3,[0,640]]]){const mapped=project(h,...p);assert.ok(Math.abs(mapped[0]-corners[i][0])<1e-6);assert.ok(Math.abs(mapped[1]-corners[i][1])<1e-6);}
 const middle=project(h,500,320);assert.ok(middle[0]>190&&middle[0]<980&&middle[1]>160&&middle[1]<740);
});
test('alignment refuses crossed, collapsed, reversed and out-of-photo corners',()=>{
 assert.ok(validCorners([[.1,.1],[.9,.1],[.9,.9],[.1,.9]]));
 for(const p of [[[0,0],[1,1],[1,0],[0,1]],[[0,0],[0,0],[0,0],[0,0]],[[0,0],[0,1],[1,1],[1,0]],[[-.1,0],[1,0],[1,1],[0,1]]])assert.equal(validCorners(p),false);
 assert.throws(()=>homography([[0,0],[0,0],[0,0],[0,0]]));
});
function parseGLB(type){const b=fs.readFileSync(`public/models/${type}.glb`);assert.equal(b.toString('utf8',0,4),'glTF');const n=b.readUInt32LE(12);return {json:JSON.parse(b.toString('utf8',20,20+n)),binary:b.subarray(28+n)};}
function floats(g,index){const a=g.json.accessors[index],v=g.json.bufferViews[a.bufferView];const sizes={VEC2:2,VEC3:3};assert.equal(a.componentType,5126);const offset=(a.byteOffset||0)+(v.byteOffset||0);return new Float32Array(g.binary.buffer,g.binary.byteOffset+offset,a.count*sizes[a.type]);}
for(const type of Object.keys(TYPES)){
 test(`${type}: printable silhouette stays inside the shared texture and exported body UVs match it`,()=>{
  for(const point of [...bodyOutline(type),...TYPES[type].fins.flat()]){const [x,y]=toPaper(point);assert.ok(x>=0&&x<=1000&&y>=0&&y<=640,`${type}: outline falls outside the paper`);}
  assert.equal((templateSVG(type).match(/class="template-marker"/g)||[]).length,4);
  assert.ok(!templateSVG(type).includes('<text'));
  const g=parseGLB(type);assert.equal(g.json.scenes[0].nodes.length,1);assert.ok(g.json.nodes.some(n=>n.name===`Fish_${type}`));assert.ok(!g.json.nodes.some(n=>n.name==='Cube'));
  const painted=g.json.nodes.filter(n=>n.name.startsWith('Paint_'));assert.ok(painted.some(n=>n.name===`Paint_Body_${type}`));
  if(TYPES[type].mouth){assert.ok(painted.some(n=>n.name===`Paint_UpperLip_${type}`));assert.ok(painted.some(n=>n.name===`Paint_LowerLip_${type}`));assert.ok(g.json.nodes.some(n=>n.name===`Detail_Mouth_Cavity_${type}`));}
  for(const node of painted){const primitive=g.json.meshes[node.mesh].primitives[0],offset=node.translation||[0,0,0],pos=floats(g,primitive.attributes.POSITION),uv=floats(g,primitive.attributes.TEXCOORD_0),norm=floats(g,primitive.attributes.NORMAL);
   for(let i=0;i<uv.length/2;i+=17){assert.ok(Math.abs(uv[i*2]-(.5+(pos[i*3]+offset[0])/3.3))<1e-5,`${node.name}: horizontal paper coordinate matches surface`);assert.ok(Math.abs(uv[i*2+1]-(.5-(pos[i*3+1]+offset[1])/2.112))<1e-5,`${node.name}: vertical paper coordinate matches surface`);const length=Math.hypot(norm[i*3],norm[i*3+1],norm[i*3+2]);assert.ok(Number.isFinite(length)&&length>.98&&length<1.02,`${node.name}: finite, normalised surface shading`);}
  }
 });
}

test('one reef species has the vertically flipped silhouette and mouth',()=>{
 assert.deepEqual(Object.keys(TYPES),['tropical','puffer','dolphin','jellyfish']);
 assert.ok(TYPES.tropical.mouth.y<0);
 assert.ok(Math.max(...TYPES.tropical.fins[2].map(p=>p[1]))>.95);
});
