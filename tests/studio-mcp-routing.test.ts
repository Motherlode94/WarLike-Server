import test from 'node:test';
import assert from 'node:assert/strict';
import {editRouting} from '../lib/studio-mcp-routing.ts';
const fixture=()=>({tracks:[{id:'a',name:'Lead',type:'audio',clips:[{id:'clip'}],output:'master',sends:[]},{id:'b',name:'Bus',type:'bus',output:'master',sends:[]},{id:'c',name:'FX',type:'bus',output:'master',sends:[]}]});
test('route to a bus and reject feedback or non-bus destinations',()=>{
 const p=fixture();
 editRouting(p,{action:'output',trackId:'a',target:'b'});
 editRouting(p,{action:'output',trackId:'b',target:'c'});
 assert.throws(()=>editRouting(p,{action:'output',trackId:'c',target:'b'}));
 assert.throws(()=>editRouting(p,{action:'output',trackId:'c',target:'a'}));
 assert.equal(p.tracks[0].clips?.[0].id,'clip');
});
test('aux send lifecycle and cycle detection',()=>{
 const p=fixture();
 editRouting(p,{action:'add_send',trackId:'b',target:'c'});
 assert.throws(()=>editRouting(p,{action:'add_send',trackId:'c',target:'b'}));
 assert.throws(()=>editRouting(p,{action:'add_send',trackId:'b',target:'c'}));
 const send=(p.tracks[1].sends as {id:string;level:number}[])[0];
 editRouting(p,{action:'update_send',trackId:'b',sendId:send.id,level:-18,pre:true});
 assert.equal(send.level,-18);
 assert.throws(()=>editRouting(p,{action:'update_send',trackId:'b',sendId:send.id,level:13}));
 editRouting(p,{action:'remove_send',trackId:'b',sendId:send.id});
 assert.equal(p.tracks[1].sends.length,0);
});
test('create an empty unity-gain bus without overwriting tracks',()=>{
 const p:{tracks:any[]}=fixture();const result=editRouting(p,{action:'create_bus',name:'VOCAL BUS'});
 assert.equal(p.tracks.length,4);assert.equal(p.tracks[3].type,'bus');assert.equal(p.tracks[3].volume,0);
 assert.equal(p.tracks[3].output,'master');assert.ok(result.busId);
});
