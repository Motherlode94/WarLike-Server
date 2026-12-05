import test from 'node:test';
import assert from 'node:assert/strict';
import {measureAssetLoudness} from '../lib/studio-asset-loudness.ts';
const rate=48000;
test('silence gates out and returns JSON safe nulls',()=>{
 const m=measureAssetLoudness(rate,2,rate,()=>0);
 assert.equal(m.integratedLufs,null);
 assert.equal(m.estimatedTruePeakDbtp,null);
 assert.equal(m.certified,false);
});
test('stereo 1 kHz reference and 6 dB gain scaling',()=>{
 const tone=(i:number)=>Math.sin(2*Math.PI*1000*i/rate);
 const a=measureAssetLoudness(rate*4,2,rate,i=>.1*tone(i));
 const b=measureAssetLoudness(rate*4,2,rate,i=>.2*tone(i));
 assert.ok(Math.abs(a.integratedLufs!+20)<.4);
 assert.ok(Math.abs(b.integratedLufs!-a.integratedLufs!-6.0206)<.01);
 assert.ok(Number.isFinite(a.shortTermMaxLufs));
});
test('intersample peak exceeds sample peak for phase shifted tone',()=>{
 const m=measureAssetLoudness(rate,1,rate,i=>.9*Math.sin(Math.PI*i/2+Math.PI/4));
 assert.ok(m.estimatedTruePeakDbtp!>20*Math.log10(.9/Math.sqrt(2))+1);
});
test('short clips report no integrated measurement and limits fail explicitly',()=>{
 const m=measureAssetLoudness(100,1,rate,()=>.1);
 assert.equal(m.integratedLufs,null);
 assert.equal(m.totalWindows,0);
 assert.throws(()=>measureAssetLoudness(1500001,1,rate,()=>0));
 assert.throws(()=>measureAssetLoudness(100,1,16000,()=>0));
});
