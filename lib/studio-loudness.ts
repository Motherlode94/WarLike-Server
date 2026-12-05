// Mono/stereo K-weighted gated loudness, following Studio's existing DSP.
// Not reference-vector certified. True peak is a bounded 4x interpolation estimate.
const lufs=(energy:number)=>energy>0?-.691+10*Math.log10(energy):null;
const mean=(a:number[])=>a.length?a.reduce((s,x)=>s+x,0)/a.length:0;
function biquad(b:number[],a:number[]){
 let x1=0,x2=0,y1=0,y2=0;
 return (x:number)=>{const y=b[0]*x+b[1]*x1+b[2]*x2-a[1]*y1-a[2]*y2;x2=x1;x1=x;y2=y1;y1=y;return y;};
}
function weighting(fs:number){
 let k=Math.tan(Math.PI*1681.974450955533/fs),q=.7071752369554196,vh=10**(3.999843853973347/20),vb=vh**.4996667741545416,d=1+k/q+k*k;
 const shelf=biquad([(vh+vb*k/q+k*k)/d,2*(k*k-vh)/d,(vh-vb*k/q+k*k)/d],[1,2*(k*k-1)/d,(1-k/q+k*k)/d]);
 k=Math.tan(Math.PI*38.13547087602444/fs);q=.5003270373238773;d=1+k/q+k*k;
 const hp=biquad([1,-2,1],[1,2*(k*k-1)/d,(1-k/q+k*k)/d]);
 return (x:number)=>hp(shelf(x));
}
function quantile(a:number[],q:number){const x=(a.length-1)*q,i=Math.floor(x);return a[i]+(a[Math.min(i+1,a.length-1)]-a[i])*(x-i);}
const kernels=[.25,.5,.75].map(f=>Array.from({length:24},(_,i)=>{const x=i-11-f;return (Math.abs(x)<1e-12?1:Math.sin(Math.PI*x)/(Math.PI*x))*(.5+.5*Math.cos(Math.PI*x/12));}));
export function measureStudioLoudness(frames:number,rate:number,channels:number,sample:(frame:number,channel:number)=>number){
 if(!Number.isSafeInteger(frames)||frames<1||frames*channels>6291456||!Number.isInteger(rate)||rate<32000||rate>192000||![1,2].includes(channels))throw Error('Signal loudness non pris en charge.');
 const filters=Array.from({length:channels},()=>weighting(rate));
 // Cumulative energy sampled at 100 ms boundaries, avoiding large per-frame allocations.
 const hop=Math.round(rate*.1),block=Math.round(rate*.4),short=Math.round(rate*3);
 // Supported integer rates may not align with rounded 100 ms windows; reject rather than mislabel.
 if(block!==4*hop||short!==30*hop)throw Error('Fréquence incompatible avec les fenêtres de mesure.');
 const energy=[0];let cumulative=0,samplePeak=0,peakEstimate=0;
 for(let i=0;i<frames;i++){
  for(let c=0;c<channels;c++){
   const x=sample(i,c);if(!Number.isFinite(x)||Math.abs(x)>1000)throw Error('Échantillon invalide.');
   const y=filters[c](x);cumulative+=y*y;samplePeak=Math.max(samplePeak,Math.abs(x));
  }
  if((i+1)%hop===0)energy.push(cumulative);
 }
 const blocks=(n:number,step:number)=>{const out:number[]=[];for(let i=0;i+n<energy.length;i+=step)out.push(Math.max(0,(energy[i+n]-energy[i])/(n*hop)));return out;};
 const m=blocks(4,1),s=blocks(30,1),lra=blocks(30,10);
 const abs=m.filter(e=>e>0&&(lufs(e)??-Infinity)>=-70),gated=abs.filter(e=>e>=mean(abs)/10);
 const lraAbs=lra.filter(e=>e>0&&(lufs(e)??-Infinity)>=-70),lraGate=lraAbs.filter(e=>e>=mean(lraAbs)/100).map(e=>lufs(e)!).sort((a,b)=>a-b);
 // Full sample peak plus interpolated peak on at most 32768 uniformly spaced frames.
 // This deliberately reports a sampled estimate, not certified dBTP.
 peakEstimate=samplePeak;const checks=Math.min(frames,32768);
 for(let j=0;j<checks;j++){const i=checks===1?0:Math.round(j*(frames-1)/(checks-1));for(let c=0;c<channels;c++)for(const kernel of kernels){let value=0;for(let k=0;k<24;k++){const f=i+k-11;if(f>=0&&f<frames)value+=sample(f,c)*kernel[k];}peakEstimate=Math.max(peakEstimate,Math.abs(value));}}
 const db=(v:number)=>v>0?20*Math.log10(v):null;
 return {integratedLufs:lufs(mean(gated)),momentaryMaxLufs:lufs(m.reduce((a,b)=>Math.max(a,b),0)),shortTermMaxLufs:lufs(s.reduce((a,b)=>Math.max(a,b),0)),loudnessRangeLu:lraGate.length>=2?quantile(lraGate,.95)-quantile(lraGate,.1):null,samplePeakDbfs:db(samplePeak),sampledTruePeakEstimateDb:db(peakEstimate),interpolationFrames:checks,interpolationCoverage:checks/frames,integratedBlocks:gated.length,lraBlocks:lraGate.length,certified:false};
}
