import test from 'node:test';
import assert from 'node:assert/strict';
import {PAD,readPads,padSteering,padDirection} from '../src/gamepad.js';
import {nearestBox} from '../src/gamepadMenu.js';

const pad=({axes=[0,0,0,0],down=[],mapping='standard',id='Pad',connected=true}={})=>({
 id,mapping,connected,axes,buttons:Array.from({length:17},(_,i)=>({pressed:down.includes(i),value:Number(down.includes(i))})),
});

test('either of two controllers can steer, and unknown devices are ignored',()=>{
 assert.equal(readPads([null,undefined]),null);
 assert.equal(readPads(undefined),null);
 assert.equal(readPads([pad({mapping:'',id:'Flight pedals',axes:[-1,-1,-1,-1]})]),null);
 assert.equal(readPads([pad({connected:false})]),null);
 const merged=readPads([pad({axes:[.1,0,0,0]}),null,pad({axes:[-.8,0,0,0],down:[PAD.A]})]);
 assert.equal(merged.axes[0],-.8);
 assert.equal(merged.buttons[PAD.A],1);
 assert.ok(readPads([pad({mapping:'',id:'Xbox Wireless Controller'})]));
});

test('stick, triggers and D-pad all drive, with up as forward and up as rise',()=>{
 const steer=options=>padSteering(readPads([pad(options)]));
 assert.deepEqual(steer({axes:[.5,-.9,0,-.7]}),{turn:.5,forward:.9,depth:.7});
 assert.equal(steer({down:[PAD.RT]}).forward,1);
 assert.equal(steer({down:[PAD.LT]}).forward,-1);
 assert.equal(steer({down:[PAD.UP]}).forward,1);
 assert.equal(steer({down:[PAD.LEFT]}).turn,-1);
});

test('menu direction needs a deliberate push',()=>{
 const direction=options=>padDirection(readPads([pad(options)]));
 assert.equal(direction({axes:[.3,.3,0,0]}),null);
 assert.equal(direction({axes:[.2,.8,0,0]}),'down');
 assert.equal(direction({axes:[-.9,.4,0,0]}),'left');
 assert.equal(direction({down:[PAD.UP]}),'up');
});

test('the highlight moves to the neighbour in the same row before a nearer diagonal',()=>{
 const box=(left,top,width=80,height=40)=>({left,top,right:left+width,bottom:top+height});
 const from=box(0,0),row=box(200,0),diagonal=box(90,50),below=box(0,200);
 assert.equal(nearestBox(from,[diagonal,row,below],'right'),1);
 assert.equal(nearestBox(from,[row,below],'down'),1);
 assert.equal(nearestBox(from,[row,below],'left'),-1);
 // A wide panel under a small button is still straight down.
 assert.equal(nearestBox(box(300,0),[row,box(0,100,900,40)],'down'),1);
});
