import {test} from 'node:test';
import assert from 'node:assert/strict';
import {makeShareLink,parseShareLink,newShareToken,newShareCode,sameShare} from '../src/shareLinks.js';
test('viewing links keep the secret in the fragment and reject incomplete links',()=>{
 const id='11111111-1111-4111-8111-111111111111',token=newShareToken();
 const link=makeShareLink({id,token},'https://ocean.example/');
 assert.deepEqual(parseShareLink(link),{id,token,mode:'viewer'});
 assert.equal(new URL(link).search,'');
 assert.equal(parseShareLink('https://ocean.example/#aquarium=bad&key=bad'),null);
 assert.equal(parseShareLink('not a link'),null);
 assert.notEqual(newShareToken(),token);
});
test('short viewing links carry a 5-letter code that can also be typed on its own',()=>{
 const code=newShareCode();
 assert.match(code,/^[A-Z]{5}$/);
 const link=makeShareLink({id:'11111111-1111-4111-8111-111111111111',token:newShareToken(),code},'https://ocean.example/');
 assert.equal(link,`https://ocean.example/#${code}`);
 assert.deepEqual(parseShareLink(link),{id:code,code,mode:'viewer'});
 assert.deepEqual(parseShareLink(` ${code.toLowerCase()} `),{id:code,code,mode:'viewer'});
 for(const bad of ['ABCD','ABCDEF','AB1DE','https://ocean.example/#ABCD'])assert.equal(parseShareLink(bad),null);
 assert.ok(sameShare({id:'x',token:'y',code},parseShareLink(code)));
 assert.ok(!sameShare({id:'x',token:'y',code:'ZZZZZ'},parseShareLink('YYYYY')));
 assert.ok(!sameShare(null,parseShareLink(code)));
});
