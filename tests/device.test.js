import test from 'node:test';
import assert from 'node:assert/strict';
import {isConsoleCard,prefersLight,useShadows} from '../src/device.js';

const DAY=24*60*60*1000;
test('light scenes follow recent graphics trouble, and only for a week',()=>{
 assert.equal(prefersLight({}),false);
 assert.equal(prefersLight({trouble:DAY,now:2*DAY}),true);
 assert.equal(prefersLight({trouble:DAY,now:9*DAY}),false);
});
test('the address can choose either quality',()=>{
 assert.equal(prefersLight({search:'?quality=full',trouble:DAY,now:2*DAY}),false);
 assert.equal(prefersLight({search:'?world=room&quality=light'}),true);
 assert.equal(prefersLight({search:'?quality=other',trouble:DAY,now:2*DAY}),true);
});
test('real-time shadows are skipped on consoles and in light 3D unless full quality is requested',()=>{
 assert.equal(useShadows({search:'',console:false,light:false}),true);
 assert.equal(useShadows({search:'',console:true,light:false}),false);
 assert.equal(useShadows({search:'',console:false,light:true}),false);
 assert.equal(useShadows({search:'?quality=light',console:false,light:false}),false);
 assert.equal(useShadows({search:'?quality=full',console:true,light:true}),true);
});
test('an Xbox is recognised by its graphics driver',()=>{
 assert.equal(isConsoleCard('ANGLE (Microsoft, SraKmd_arden (0x0000D000) Direct3D11 vs_5_0 ps_5_0, D3D11)'),true);
 assert.equal(isConsoleCard('ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11 vs_5_0 ps_5_0, D3D11)'),false);
 assert.equal(isConsoleCard(undefined),false);
});
