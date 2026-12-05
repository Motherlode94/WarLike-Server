import test from 'node:test';
import assert from 'node:assert/strict';
import {diagnoseAsset} from '../lib/studio-audio-diagnostic.ts';
const base={samplePeakDbfs:-4,rmsDbfs:-19,clippedSamples:0,crestFactorDb:15,loudness:{integratedLufs:-20,estimatedTruePeakDbtp:-3.5}};
test('gain limited by measured headroom',()=>{
 const d=diagnoseAsset(base,{targetLufs:-14,ceilingDb:-1});
 assert.equal(d.requestedGainDb,6);assert.equal(d.candidateGainDb,2.5);
 assert.equal(d.automaticChanges,false);assert.ok(d.findings.some(f=>f.code==='target_requires_dynamics'));
});
test('clipped sources receive no gain prescription',()=>{
 const d=diagnoseAsset({...base,clippedSamples:2},{targetLufs:-14});
 assert.equal(d.candidateGainDb,null);assert.ok(d.findings.some(f=>f.code==='full_scale_samples'));
});
test('silence and missing loudness do not invent a target correction',()=>{
 const d=diagnoseAsset({samplePeakDbfs:null,rmsDbfs:null,clippedSamples:0,crestFactorDb:null},{targetLufs:-14});
 assert.equal(d.candidateGainDb,null);assert.ok(d.findings.some(f=>f.code==='silence'));assert.ok(d.findings.some(f=>f.code==='missing_loudness'));
 assert.throws(()=>diagnoseAsset(base,{targetLufs:NaN}));
});
