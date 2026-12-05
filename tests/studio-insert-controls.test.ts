import test from 'node:test';
import assert from 'node:assert/strict';
import {patchInsert,editInsert,INSERT_CONTROLS,INSERT_PRESETS} from '../lib/studio-insert-controls.ts';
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

test('all supported pack presets validate against native bounds',()=>{
 for(const [kind,presets] of Object.entries(INSERT_PRESETS))for(const preset of presets){
  const track={inserts:[kind],effects:{[kind]:{enabled:false}}};
  assert.ok(Object.hasOwn(INSERT_CONTROLS,kind));
  assert.doesNotThrow(()=>patchInsert(track,kind,preset.values),kind+': '+preset.name);
 }
});
test('insert slot operations preserve unrelated slots and start bypassed',()=>{
 const track:{inserts:(string|null)[];effects:Record<string,any>}={inserts:Array(12).fill(null),effects:{}};
 const added=editInsert(track,'add',0,undefined,'sibil',undefined);
 const id=added.insertId;
 assert.equal(track.effects[id].enabled,false);
 assert.throws(()=>editInsert(track,'add',0,undefined,'hush',undefined));
 editInsert(track,'preset',0,undefined,undefined,'Soft Ess');
 assert.equal(track.effects[id].frequency,6500);
 editInsert(track,'move',0,3,undefined,undefined);
 assert.equal(track.inserts[3],id);
 editInsert(track,'remove',3,undefined,undefined,undefined);
 assert.equal(track.inserts[3],null);
 assert.equal(track.effects[id].enabled,false);
});
