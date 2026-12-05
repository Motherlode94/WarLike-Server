import test from 'node:test';
import assert from 'node:assert/strict';
import {measureStudioLoudness} from '../lib/studio-loudness.ts';
test('gain change tracks loudness and peak in decibels',()=>{
 const tone=(gain:number)=>measureStudioLoudness(48000,48000,1,i=>gain*Math.sin(2*Math.PI*1000*i/48000));
 const a=tone(.25),b=tone(.5);
 assert.ok(Math.abs(b.integratedLufs!-a.integratedLufs!-6.0206)<.001);
 assert.ok(Math.abs(b.samplePeakDbfs!-a.samplePeakDbfs!-6.0206)<.001);
 assert.ok(b.sampledTruePeakEstimateDb!>=b.samplePeakDbfs!);
 assert.equal(b.certified,false);
});
test('silence and incomplete windows return null',()=>{
 const s=measureStudioLoudness(32000,32000,1,()=>0);
 assert.equal(s.integratedLufs,null);assert.equal(s.sampledTruePeakEstimateDb,null);assert.equal(s.loudnessRangeLu,null);
 const short=measureStudioLoudness(100,48000,1,()=>.1);
 assert.equal(short.integratedLufs,null);
});
test('stereo sums channel energies, not waveforms',()=>{
 const mono=measureStudioLoudness(32000,32000,1,i=>.1*Math.sin(i*Math.PI/16));
 const stereo=measureStudioLoudness(32000,32000,2,(i,c)=>(c?-1:1)*.1*Math.sin(i*Math.PI/16));
 assert.ok(Math.abs(stereo.integratedLufs!-mono.integratedLufs!-3.0103)<.001);
});
test('invalid input rejected',()=>{assert.throws(()=>measureStudioLoudness(10,8000,1,()=>0));assert.throws(()=>measureStudioLoudness(10,48000,1,()=>NaN));});
