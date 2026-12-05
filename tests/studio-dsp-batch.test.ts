import test from 'node:test';
import assert from 'node:assert/strict';
import {previewDspBatch} from '../lib/studio-dsp-batch.ts';
const make=()=>({tracks:[{id:'a',volume:0,inserts:['prism','glue'],effects:{prism:{enabled:true,low:0},glue:{enabled:true,threshold:-18}},clips:[{id:'clip'}]}],mastering:{inserts:['peak'],bypass:true,peak:{enabled:true,ceiling:-1}}});
test('preview is immutable and reports native validated changes',()=>{
 const original=make(),before=JSON.stringify(original);
 const batch=previewDspBatch(original,[{kind:'gain',trackId:'a',volume:-3},{kind:'insert',trackId:'a',moduleId:'prism',parameters:{low:2}},{kind:'insert',trackId:'a',moduleId:'glue',parameters:{threshold:-20}},{kind:'master',moduleId:'peak',parameters:{ceiling:-1.5}}]);
 assert.equal(JSON.stringify(original),before);assert.equal(batch.project.tracks[0].volume,-3);assert.equal(batch.project.tracks[0].effects.prism.low,2);assert.equal(batch.project.mastering.peak.ceiling,-1.5);assert.equal(batch.project.mastering.bypass,true);assert.deepEqual(batch.project.tracks[0].clips,original.tracks[0].clips);assert.deepEqual(batch.changes[0].before,{volume:0});
});
test('reject invalid later edit without changing original',()=>{
 const p=make(),before=JSON.stringify(p);
 assert.throws(()=>previewDspBatch(p,[{kind:'gain',trackId:'a',volume:-6},{kind:'master',moduleId:'peak',parameters:{ceiling:2}}]));
 assert.equal(JSON.stringify(p),before);
});
test('reject duplicates, missing tracks and unsupported keys',()=>{
 const p=make(),e={kind:'gain',trackId:'a',volume:-1};
 assert.throws(()=>previewDspBatch(p,[e,e]));
 assert.throws(()=>previewDspBatch(p,[{...e,trackId:'missing'}]));
 assert.throws(()=>previewDspBatch(p,[{...e,extra:true}]));
 assert.throws(()=>previewDspBatch(p,Array(17).fill(e)));
});
