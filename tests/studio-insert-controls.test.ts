import test from 'node:test';
import assert from 'node:assert/strict';
import {patchInsert} from '../lib/studio-insert-controls.ts';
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
