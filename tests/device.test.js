import test from 'node:test';
import assert from 'node:assert/strict';
import {prefersLight} from '../src/device.js';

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
