import test from 'node:test';
import assert from 'node:assert/strict';
import {analyzeWav} from '../lib/studio-wav-analysis.ts';
function wav(samples:number[],channels=1){
 const bytes=new Uint8Array(44+samples.length*2),v=new DataView(bytes.buffer);
 const text=(p:number,s:string)=>bytes.set(new TextEncoder().encode(s),p);
 text(0,'RIFF');v.setUint32(4,bytes.length-8,true);text(8,'WAVE');text(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,channels,true);v.setUint32(24,48000,true);v.setUint32(28,48000*channels*2,true);v.setUint16(32,channels*2,true);v.setUint16(34,16,true);text(36,'data');v.setUint32(40,samples.length*2,true);samples.forEach((s,i)=>v.setInt16(44+i*2,s,true));return bytes;
}
test('PCM metrics match known half scale signal',()=>{
 const m=analyzeWav(wav([16384,-16384,16384,-16384]));
 assert.equal(m.sampleRate,48000);assert.equal(m.frames,4);assert.ok(Math.abs(m.rmsDbfs!+6.0206)<.0001);assert.equal(m.crestFactorDb,0);assert.equal(m.clippedSamples,0);
});
test('stereo clipping and silence are represented honestly',()=>{
 const m=analyzeWav(wav([32767,0,-32768,0],2));
 assert.equal(m.clippedSamples,2);assert.equal(m.perChannel[1].rmsDbfs,null);assert.equal(m.perChannel[0].clippedSamples,2);
 const silence=analyzeWav(wav([0,0]));assert.equal(silence.samplePeakDbfs,null);assert.equal(silence.crestFactorDb,null);
});
test('reject truncated and unsupported data',()=>{
 assert.throws(()=>analyzeWav(wav([1,2]).subarray(0,45)));
 const b=wav([1,2]);new DataView(b.buffer).setUint16(20,6,true);assert.throws(()=>analyzeWav(b));
});

test('FFT identifies a 1500 Hz tone and its band',()=>{
 const samples=Array.from({length:8192},(_,i)=>Math.round(16000*Math.sin(2*Math.PI*1500*i/48000)));
 const m=analyzeWav(wav(samples),true).spectrum!;
 assert.equal(m.windows,2);assert.equal(m.dominantPeaks[0].frequencyHz,1500);
 assert.ok(m.bands.find(b=>b.name==='mid')!.sharePercent!>99);
});
test('opposite-phase stereo does not cancel spectral energy',()=>{
 const samples=Array.from({length:4096},(_,i)=>Math.round(12000*Math.sin(2*Math.PI*375*i/48000))).flatMap(x=>[x,-x]);
 const m=analyzeWav(wav(samples,2),true).spectrum!;
 assert.equal(m.dominantPeaks[0].frequencyHz,375);
 assert.ok(m.bands.find(b=>b.name==='lowMid')!.sharePercent!>99);
});
test('silent FFT contains no invented peak',()=>{
 const m=analyzeWav(wav(Array(4096).fill(0)),true).spectrum!;
 assert.deepEqual(m.dominantPeaks,[]);assert.ok(m.bands.every(b=>b.powerDbfs===null));
 assert.equal(analyzeWav(wav([0,0])).spectrum,undefined);
});
