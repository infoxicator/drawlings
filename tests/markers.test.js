import test from 'node:test';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {alignMarkers,deduplicateMarkers} from '../src/markerScan.js';
import {markerId,markerIdentity,markerCorners,DRAWING_CORNERS} from '../src/templateMarkers.js';
import {project} from '../src/scan.js';
const transform=[.85,.05,40,-.04,.8,90,.0001,-.00005];
function board(type='tropical'){return [0,1,2,3].map(i=>({id:markerId(type,i),hammingDistance:0,corners:markerCorners(i).map(p=>{const [x,y]=project(transform,...p);return {x,y};})}));}
test('all four species recover a projective drawing boundary from 16 corners',()=>{
 for(const type of ['tropical','puffer','dolphin','jellyfish']){const result=alignMarkers(board(type),1400,1100);assert.equal(result.alignment,'automatic');assert.equal(result.type,type);result.corners.forEach(([x,y],i)=>{const expected=project(transform,...DRAWING_CORNERS[i]);assert.ok(Math.hypot(x*1400-expected[0],y*1100-expected[1])<1e-6);});}
});
test('incomplete, duplicated, mixed or misplaced markers never silently auto-align',()=>{
 const markers=board();for(const count of [1,2,3])assert.equal(alignMarkers(markers.slice(0,count),1400,1100).alignment,'review');
 const separate={...markers[0],corners:markers[0].corners.map(p=>({x:p.x+100,y:p.y}))};
 assert.equal(alignMarkers([...markers,separate],1400,1100).status,'conflict');
 assert.equal(alignMarkers([...markers.slice(0,3),board('dolphin')[3]],1400,1100).status,'conflict');
 markers[3].corners.forEach(p=>{p.x+=30;});assert.equal(alignMarkers(markers,1400,1100).alignment,'review');
});
test('unknown IDs, damaged codes, tiny markers and cropped drawings cannot auto-align',()=>{
 assert.equal(markerIdentity(39),null);assert.equal(markerIdentity(56),null);
 assert.equal(alignMarkers(board().map(m=>({...m,id:100})),1400,1100),null);
 assert.equal(alignMarkers(board().map(m=>({...m,hammingDistance:3})),1400,1100),null);
 assert.equal(alignMarkers(board().map(m=>({...m,corners:m.corners.map(p=>({x:p.x/4,y:p.y/4}))})),1400,1100).alignment,'review');
 assert.equal(alignMarkers(board(),400,400).alignment,'review');
});

test('nested border detections count once and keep the outer printed corners',()=>{
 const markers=board('dolphin'),outer=markers[0];
 const center=outer.corners.reduce((c,p)=>({x:c.x+p.x/4,y:c.y+p.y/4}),{x:0,y:0});
 const inner={...outer,corners:outer.corners.map(p=>({x:center.x+(p.x-center.x)*.94,y:center.y+(p.y-center.y)*.94}))};
 for(const ordered of [[inner,...markers],[...markers,inner]]){
  const unique=deduplicateMarkers(ordered);assert.equal(unique.length,4);assert.equal(unique.find(m=>m.id===outer.id),outer);
  const result=alignMarkers(ordered,1400,1100);assert.equal(result.type,'dolphin');assert.equal(result.markerCount,4);assert.equal(result.alignment,'automatic');
 }
});

test('real printed dolphin photo and its 15 duplicate-contour variants align automatically',()=>{
 const fixture=JSON.parse(fs.readFileSync(new URL('./fixtures/printedDolphinMarkers.json',import.meta.url)));
 const original=alignMarkers(fixture.original,1350,1800);
 assert.equal(original.type,'dolphin');assert.equal(original.alignment,'automatic');assert.equal(original.quarterTurns,1);
 // Independently read drawing-box corners in the portrait photograph (normalised).
 const expected=[[.801,.191],[.769,.891],[.158,.927],[.158,.160]];
 original.corners.forEach((p,i)=>assert.ok(Math.hypot(p[0]-expected[i][0],p[1]-expected[i][1])<.005));
 for(const {markers,size,turn} of fixture.variants){
  const width=Math.min(size,1800),result=alignMarkers(markers,width,width*.75);
  assert.equal(result.status,'identified');assert.equal(result.type,'dolphin');assert.equal(result.markerCount,4);assert.equal(result.alignment,'automatic');assert.equal(result.quarterTurns,(turn+1)%4);
 }
});
