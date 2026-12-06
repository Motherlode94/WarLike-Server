import test from 'node:test';
import assert from 'node:assert/strict';
import {editMaster,readMaster} from '../lib/studio-mcp-master.ts';
test('master bypass preserves chain and parameters',()=>{
 const p={mastering:{inserts:['balance'],balance:{enabled:true,cut:25,low:0,mid:0,high:1}}};
 editMaster(p,{action:'bypass',bypass:true});assert.equal(readMaster(p).bypass,true);
 editMaster(p,{action:'bypass',bypass:false});assert.equal(p.mastering.balance.high,1);
});
test('native master module bounds and empty slot protection',()=>{
 const p:{mastering:Record<string,any>}={mastering:{inserts:[]}};
 editMaster(p,{action:'add',slot:0,moduleId:'peak'});
 assert.equal(p.mastering.peak.ceiling,-1);
 assert.throws(()=>editMaster(p,{action:'add',slot:0,moduleId:'press'}));
 assert.throws(()=>editMaster(p,{action:'parameters',moduleId:'peak',parameters:{ceiling:1}}));
 editMaster(p,{action:'parameters',moduleId:'peak',parameters:{ceiling:-1.5}});
 assert.equal(p.mastering.peak.ceiling,-1.5);
});
