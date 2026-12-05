import test from 'node:test';
import assert from 'node:assert/strict';
import {patchInsert,applyInsertPreset,INSERT_CONTROLS,editInsertLayout} from '../lib/studio-insert-controls.ts';
test('patch only the selected inserted effect',()=>{
 const track={inserts:['glue__abc','aura'],effects:{glue__abc:{enabled:true,ratio:3,threshold:-18},aura:{enabled:true,mix:.2}}};
 assert.deepEqual(patchInsert(track,'glue__abc',{ratio:2,enabled:false}),{ratio:2,enabled:false});
 assert.equal(track.effects.glue__abc.threshold,-18);
 assert.equal(track.effects.aura.mix,.2);
 assert.equal(track.effects.glue__abc.enabled,false);
});
test('reject invalid parameter without partial mutation',()=>{
 const track={inserts:['color'],effects:{color:{drive:.1,mix:1}}};
 assert.throws(()=>patchInsert(track,'color',{drive:.4,mix:2}));
 assert.equal(track.effects.color.drive,.1);
 assert.throws(()=>patchInsert(track,'color',{unknown:1}));
 assert.throws(()=>patchInsert(track,'glue',{ratio:2}));
 assert.throws(()=>patchInsert(track,'color',{enabled:1}));
});

test('native pack presets preserve bypass and reject unknown presets',()=>{
 const track={inserts:['sibil'],effects:{sibil:{enabled:false,frequency:6500,threshold:-24,range:8,mix:1}}};
 assert.ok(Object.keys(INSERT_CONTROLS).length>=33);
 applyInsertPreset(track,'sibil','Soft Ess');
 assert.equal(track.effects.sibil.range,6);
 assert.equal(track.effects.sibil.enabled,false);
 assert.throws(()=>applyInsertPreset(track,'sibil','Unknown'));
 assert.throws(()=>patchInsert(track,'sibil',{frequency:12000}));
});

test('native layout supports independent instances, rejects occupied slots and preserves removed settings',()=>{
 const track:any={inserts:[],effects:{}};
 editInsertLayout(track,'add',0,undefined,'vectoreq');
 const first=track.inserts[0];assert.equal(track.effects[first].f5,12000);
 assert.throws(()=>editInsertLayout(track,'add',0,undefined,'glue'));
 editInsertLayout(track,'add',1,undefined,'vectoreq');assert.notEqual(first,track.inserts[1]);
 editInsertLayout(track,'move',0,3,undefined);assert.equal(track.inserts[3],first);
 editInsertLayout(track,'remove',3,undefined,undefined);assert.equal(track.inserts[3],null);assert.equal(track.effects[first].enabled,false);
 assert.equal(track.effects[first].f5,12000);assert.equal(track.inserts.length,12);
 assert.equal(Object.keys(INSERT_CONTROLS).length,68);
});
test('legacy rack cannot be silently cleared',()=>{
 const track={effects:{glue:{enabled:true}}};assert.throws(()=>editInsertLayout(track,'add',0,undefined,'glue'));
});
