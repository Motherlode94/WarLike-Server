import test from 'node:test';
import assert from 'node:assert/strict';
import {patchRouting,readRouting} from '../lib/studio-routing-controls.ts';
test('route to existing buses and reject cycles',()=>{
 const tracks=[{id:'a',type:'audio',output:'master'},{id:'b',type:'bus',output:'master'},{id:'c',type:'bus',output:'master'}];
 patchRouting(tracks,'a',{action:'output',target:'b'});
 patchRouting(tracks,'b',{action:'output',target:'c'});
 assert.throws(()=>patchRouting(tracks,'c',{action:'output',target:'b'}));
 assert.throws(()=>patchRouting(tracks,'b',{action:'output',target:'a'}));
 assert.equal(readRouting(tracks)[0].output,'b');
});
test('send lifecycle and safe default',()=>{
 const tracks=[{id:'a',type:'audio'},{id:'b',type:'bus'}];
 patchRouting(tracks,'a',{action:'add',target:'b',level:-18,pre:true});
 const send=readRouting(tracks)[0].sends[0];
 assert.equal(send.enabled,false);
 assert.throws(()=>patchRouting(tracks,'a',{action:'update',sendId:send.id,level:13}));
 patchRouting(tracks,'a',{action:'update',sendId:send.id,enabled:true});
 assert.equal(readRouting(tracks)[0].sends[0].enabled,true);
 patchRouting(tracks,'a',{action:'remove',sendId:send.id});
 assert.equal(readRouting(tracks)[0].sends.length,0);
});
