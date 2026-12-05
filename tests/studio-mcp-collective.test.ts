import test from 'node:test';
import assert from 'node:assert/strict';
import {editCollective} from '../lib/studio-mcp-collective.ts';
const fixture=()=>({tracks:[{id:'a',name:'Lead',type:'audio',volume:-6},{id:'b',name:'Backs',type:'audio',volume:-12}]}) as {tracks:any[];groups?:any[];vcas?:any[]};
test('group creation validates members and preserves track levels',()=>{
 const p=fixture();
 assert.throws(()=>editCollective(p,{action:'create_group',name:'Vocals',members:['a','a']}));
 editCollective(p,{action:'create_group',name:'Vocals',members:['a','b']});
 assert.equal(p.groups?.[0].letter,'a');assert.equal(p.groups?.[0].attrs.volume,true);
 editCollective(p,{action:'update_group',groupId:p.groups?.[0].id,active:false});
 assert.equal(p.groups?.[0].active,false);assert.equal(p.tracks[0].volume,-6);
});
test('VCA assignments and trim preserve underlying faders',()=>{
 const p=fixture();editCollective(p,{action:'create_vca',name:'Vocal VCA'});
 const id=p.vcas?.[0].id;editCollective(p,{action:'assign_vca',trackId:'a',vcaId:id});
 editCollective(p,{action:'update_vca',vcaId:id,volume:-3,mute:true});
 editCollective(p,{action:'trim',trackId:'a',volume:2});
 assert.equal(p.tracks[0].vca,id);assert.equal(p.tracks[0].volume,-6);assert.equal(p.tracks[0].trim,2);
 assert.throws(()=>editCollective(p,{action:'update_vca',vcaId:id,volume:13}));
 editCollective(p,{action:'remove_vca',vcaId:id});assert.equal(p.tracks[0].vca,undefined);
});
