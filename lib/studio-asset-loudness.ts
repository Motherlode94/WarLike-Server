// Same K-weighting coefficients and windowed sinc interpolation as Studio audio-loudness.js.
 // Full-asset analysis, mono/stereo. Estimated intersample peak is not certified true peak.
const loudness=(e:number)=>e>0?-.691+10*Math.log10(e):null;
const mean=(a:number[])=>a.length?a.reduce((s,x)=>s+x,0)/a.length:0;
const sinc=(x:number)=>Math.abs(x)<1e-12?1:Math.sin(Math.PI*x)/(Math.PI*x);
const kernels=[.25,.5,.75].map(f=>Array.from({length:24},(_,i)=>{const x=i-11-f;return sinc(x)*(.5+.5*Math.cos(Math.PI*x/12));}));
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
export function measureAssetLoudness(frames:number,channels:number,rate:number,sample:(frame:number,channel:number)=>number){
 if(![1,2].includes(channels)||rate<32000||rate>192000||!Number.isSafeInteger(frames)||frames<1||frames*channels>6291456)throw Error('Loudness : PCM mono/stéréo, 32 à 192 kHz.');
 // CPU bound for optional peak interpolation; fail explicitly, never silently subsample.
 if(frames*channels>1500000)throw Error('Analyse loudness limitée à 1 500 000 échantillons intercanaux par appel.');
 const energy=new Float64Array(frames+1),filters=Array.from({length:channels},()=>weighting(rate));
 let peak=0;
 for(let c=0;c<channels;c++){
  const x=Float64Array.from({length:frames},(_,i)=>sample(i,c));
  if(x.some(v=>!Number.isFinite(v)))throw Error('Signal invalide.');
  for(let i=0;i<frames;i++){
   const y=filters[c](x[i]);energy[i+1]+=y*y;peak=Math.max(peak,Math.abs(x[i]));
   for(const kernel of kernels){let value=0;for(let j=0;j<24;j++)value+=(x[i+j-11]??0)*kernel[j];peak=Math.max(peak,Math.abs(value));}
  }
 }
 for(let i=1;i<=frames;i++)energy[i]+=energy[i-1];
 function blocks(seconds:number){const w=Math.round(seconds*rate),h=Math.round(.1*rate),out:number[]=[];for(let i=0;i+w<=frames;i+=h)out.push(Math.max(0,(energy[i+w]-energy[i])/w));return out;}
 const momentary=blocks(.4),short=blocks(3),absolute=momentary.filter(x=>(loudness(x)??-Infinity)>=-70),relative=absolute.length?mean(absolute)/10:Infinity,gated=absolute.filter(x=>x>=relative);
 return {method:'K-weighted gated loudness; 4x windowed sinc peak estimate',integratedLufs:loudness(mean(gated)),momentaryMaxLufs:loudness(momentary.reduce((a,b)=>Math.max(a,b),0)),shortTermMaxLufs:loudness(short.reduce((a,b)=>Math.max(a,b),0)),estimatedTruePeakDbtp:peak?20*Math.log10(peak):null,integratedWindows:gated.length,totalWindows:momentary.length,certified:false};
}
