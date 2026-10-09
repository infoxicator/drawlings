import {test} from 'node:test';
import assert from 'node:assert/strict';
import {makeShareLink,parseShareLink,newShareToken} from '../src/shareLinks.js';
test('viewing links keep the secret in the fragment and reject incomplete links',()=>{
 const id='11111111-1111-4111-8111-111111111111',token=newShareToken();
 const link=makeShareLink({id,token},'https://ocean.example/');
 assert.deepEqual(parseShareLink(link),{id,token,mode:'viewer'});
 assert.equal(new URL(link).search,'');
 assert.equal(parseShareLink('https://ocean.example/#aquarium=bad&key=bad'),null);
 assert.equal(parseShareLink('not a link'),null);
 assert.notEqual(newShareToken(),token);
});
