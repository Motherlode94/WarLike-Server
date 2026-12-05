import {measureAssetLoudness} from './studio-asset-loudness.ts';
// Bounded PCM WAV analysis. Sample peak, not true peak; RMS, not LUFS.
export function analyzeWav(bytes:Uint8Array,includeSpectrum=false,includeLoudness=false){
 if(bytes.byteLength<44||bytes.byteLength>12*1024*1024)throw Error('Taille WAV invalide.');
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 const tag=(i:number)=>String.fromCharCode(...bytes.subarray(i,i+4));
 if(tag(0)!=='RIFF'||tag(8)!=='WAVE'||v.getUint32(4,true)+8!==bytes.length)throw Error('Conteneur WAV non pris en charge.');
 let fmt=-1,fmtSize=0,data=-1,size=0;
 for(let p=12;p+8<=bytes.length;){
  const n=v.getUint32(p+4,true),end=p+8+n;
  if(end>bytes.length||end+(n%2)>bytes.length)throw Error('Chunk WAV tronqué.');
  if(tag(p)==='fmt '){if(fmt!==-1)throw Error('Format dupliqué.');fmt=p+8;fmtSize=n;}
  if(tag(p)==='data'){if(data!==-1)throw Error('Données dupliquées.');data=p+8;size=n;}
  p=end+(n%2);
 }
 if(fmt<0||fmtSize<16||data<0||!size)throw Error('WAV incomplet.');
 const encoding=v.getUint16(fmt,true),channels=v.getUint16(fmt+2,true),rate=v.getUint32(fmt+4,true),align=v.getUint16(fmt+12,true),bits=v.getUint16(fmt+14,true);
 if(![1,2].includes(channels)||rate<8000||rate>192000||!(encoding===1&&[16,24,32].includes(bits)||encoding===3&&bits===32)||align!==channels*bits/8||size%align)throw Error('Format PCM WAV non pris en charge.');
 const count=size/(bits/8),frames=size/align;
 const read=(p:number)=>{
  if(encoding===3)return v.getFloat32(p,true);
  if(bits===16)return v.getInt16(p,true)/32768;
  if(bits===24){const raw=bytes[p]|bytes[p+1]<<8|bytes[p+2]<<16;return (raw<<8>>8)/8388608;}
  return v.getInt32(p,true)/2147483648;
 };
 let peak=0,sum=0,clipped=0;
 const perChannel=Array.from({length:channels},()=>({peak:0,sum:0,clipped:0}));
 for(let i=0,p=data;i<count;i++,p+=bits/8){
  const x=read(p);
  if(!Number.isFinite(x)||Math.abs(x)>1000)throw Error('Échantillon invalide.');
  const a=Math.abs(x),c=perChannel[i%channels],clip=encoding===3?a>=1:x<=-1||x>=1-1/2**(bits-1);
  peak=Math.max(peak,a);sum+=x*x;c.peak=Math.max(c.peak,a);c.sum+=x*x;
  if(clip){clipped++;c.clipped++;}
 }
 const db=(x:number)=>x>0?20*Math.log10(x):null;
 const rms=Math.sqrt(sum/count);
 return {...(includeLoudness?{loudness:measureAssetLoudness(frames,channels,rate,(frame,channel)=>read(data+frame*align+channel*bits/8))}:{}),...(includeSpectrum?{spectrum:measureSpectrum(frames,channels,rate,(frame,channel)=>read(data+frame*align+channel*bits/8))}:{}),sampleRate:rate,channels,bits,encoding:encoding===3?'float':'pcm',frames,durationSeconds:frames/rate,samplePeakDbfs:db(peak),rmsDbfs:db(rms),crestFactorDb:rms>0?20*Math.log10(peak/rms):null,clippedSamples:clipped,clippedSampleFraction:clipped/count,perChannel:perChannel.map(c=>({samplePeakDbfs:db(c.peak),rmsDbfs:db(Math.sqrt(c.sum/frames)),clippedSamples:c.clipped}))};
}

/** Bounded Hann-window FFT, averaging channel power (not mono summation). */
export function measureSpectrum(frames:number,channels:number,rate:number,sample:(frame:number,channel:number)=>number){
 const n=4096,half=n/2,windows=Math.min(32,Math.max(1,Math.floor(frames/n))),power=new Float64Array(half+1);
 const weights=Float64Array.from({length:n},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/(n-1)));
 const norm=weights.reduce((a,b)=>a+b*b,0)*n;
 for(let w=0;w<windows;w++){
  const start=windows===1?Math.floor(Math.max(0,frames-n)/2):Math.floor(w*Math.max(0,frames-n)/(windows-1));
  for(let c=0;c<channels;c++){
   const re=new Float64Array(n),im=new Float64Array(n);
   for(let i=0;i<n&&start+i<frames;i++)re[i]=sample(start+i,c)*weights[i];
   for(let i=1,j=0;i<n;i++){let bit=n>>1;for(;j&bit;bit>>=1)j^=bit;j^=bit;if(i<j)[re[i],re[j]]=[re[j],re[i]];}
   for(let len=2;len<=n;len*=2){
    const h=len/2;
    for(let k=0;k<h;k++){
     const a=-2*Math.PI*k/len,wr=Math.cos(a),wi=Math.sin(a);
     for(let i=k;i<n;i+=len){const j=i+h,tr=wr*re[j]-wi*im[j],ti=wr*im[j]+wi*re[j];re[j]=re[i]-tr;im[j]=im[i]-ti;re[i]+=tr;im[i]+=ti;}
    }
   }
   for(let i=0;i<=half;i++)power[i]+=(re[i]**2+im[i]**2)*(i===0||i===half?1:2)/(norm*windows*channels);
  }
 }
 const hz=rate/n,nyquist=rate/2;
 const bands=[['sub',20,60],['bass',60,250],['lowMid',250,500],['mid',500,2000],['presence',2000,5000],['brilliance',5000,10000],['air',10000,20000]] as const;
 let total=0;for(let i=1;i<=half;i++)total+=power[i];
 const bandResults=bands.map(([name,low,high])=>{
  let energy=0,bins=0;for(let i=1;i<=half;i++)if(i*hz>=low&&i*hz<high){energy+=power[i];bins++;}
  return {name,lowHz:low,highHz:Math.min(high,nyquist),available:bins>0,powerDbfs:bins&&energy>0?10*Math.log10(energy):null,sharePercent:bins&&total>0?100*energy/total:null};
 });
 const peaks=[];for(let i=1;i<half;i++)if(power[i]>0&&power[i]>power[i-1]&&power[i]>=power[i+1])peaks.push({frequencyHz:i*hz,power:power[i]});
 peaks.sort((a,b)=>b.power-a.power);
 return {method:'sampled_hann_fft',fftSize:n,windows,binWidthHz:hz,nyquistHz:nyquist,coverage:Math.min(1,windows*n/frames),bands:bandResults,dominantPeaks:peaks.slice(0,8).map(p=>({frequencyHz:p.frequencyHz,powerDbfs:10*Math.log10(p.power)}))};
}
