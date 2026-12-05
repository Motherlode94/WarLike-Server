import test from 'node:test';
import assert from 'node:assert/strict';
import {analyzeSpectrum} from '../lib/studio-spectrum.ts';
test('1 kHz sine localizes in mid band',()=>{
 const s=analyzeSpectrum(16384,48000,1,(i)=>.5*Math.sin(2*Math.PI*1000*i/48000));
 assert.ok(Math.abs(s.dominantFrequencyHz!-1000)<s.resolutionHz);
 assert.ok(s.bands.find(b=>b.name==='mid')!.energyPercent!>99);
 assert.ok(Math.abs(s.bands.reduce((a,b)=>a+(b.energyPercent??0),0)-100)<1e-8);
});
test('opposite stereo phases do not cancel power',()=>{
 const s=analyzeSpectrum(8192,48000,2,(i,c)=>(c?-1:1)*Math.sin(2*Math.PI*100*i/48000));
 assert.ok(s.bands.find(b=>b.name==='bass')!.energyPercent!>99);
});
test('silence and short recordings report resolution honestly',()=>{
 const s=analyzeSpectrum(100,48000,1,()=>0);
 assert.equal(s.dominantFrequencyHz,null);assert.equal(s.bands[0].energyPercent,null);
 assert.equal(s.effectiveResolutionHz,480);
 assert.equal(analyzeSpectrum(8192,8000,1,()=>0).bands.find(b=>b.name==='air')!.covered,false);
});
