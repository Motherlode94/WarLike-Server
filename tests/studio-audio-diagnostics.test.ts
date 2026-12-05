import test from 'node:test';
import assert from 'node:assert/strict';
import {diagnoseAudio} from '../lib/studio-audio-diagnostics.ts';
import type {analyzeWav} from '../lib/studio-wav-analysis.ts';
const base:ReturnType<typeof analyzeWav>={sampleRate:48000,channels:1,bits:16,encoding:'pcm',frames:48000,durationSeconds:1,samplePeakDbfs:-6,rmsDbfs:-18,crestFactorDb:12,clippedSamples:0,clippedSampleFraction:0,perChannel:[{samplePeakDbfs:-6,rmsDbfs:-18,clippedSamples:0}]};
test('clipped samples are reported without claiming gain repairs distortion',()=>{
 const result=diagnoseAudio({...base,clippedSamples:2,samplePeakDbfs:0},'vocal');
 assert.equal(result.findings[0].code,'full_scale_samples');
 assert.equal(result.automaticEdits,false);
});
test('silence and stereo imbalance are detected',()=>{
 assert.equal(diagnoseAudio({...base,samplePeakDbfs:null,rmsDbfs:null}).findings[0].code,'silence');
 const result=diagnoseAudio({...base,channels:2,perChannel:[base.perChannel[0],{samplePeakDbfs:null,rmsDbfs:null,clippedSamples:0}]});
 assert.ok(result.findings.some(x=>x.code==='silent_channel'));
});
test('target only applies to master and no missing measurement is invented',()=>{
 assert.throws(()=>diagnoseAudio(base,'vocal',-14));
 assert.throws(()=>diagnoseAudio(base,'master',NaN));
 assert.ok(diagnoseAudio(base,'master',-14).findings.some(x=>x.code==='loudness_unavailable'));
 assert.equal(diagnoseAudio(base).findings[0].code,'no_flags');
});
