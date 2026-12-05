import {analyzeSpectrum} from './studio-spectrum';
// Bounded PCM WAV analysis. Sample peak, not true peak; RMS, not LUFS.
export function analyzeWav(bytes:Uint8Array){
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
 let peak=0,sum=0,clipped=0;
 const perChannel=Array.from({length:channels},()=>({peak:0,sum:0,clipped:0}));
 function sampleAt(i:number){
  const p=data+i*(bits/8);
  let x:number;
  if(encoding===3)x=v.getFloat32(p,true);
  else if(bits===16)x=v.getInt16(p,true)/32768;
  else if(bits===24){const raw=bytes[p]|bytes[p+1]<<8|bytes[p+2]<<16;x=(raw<<8>>8)/8388608;}
  else x=v.getInt32(p,true)/2147483648;
  if(!Number.isFinite(x)||Math.abs(x)>1000)throw Error('Échantillon invalide.');
  return x;
 }
 for(let i=0;i<count;i++){
  const x=sampleAt(i);
  const a=Math.abs(x),c=perChannel[i%channels],clip=encoding===3?a>=1:x<=-1||x>=1-1/2**(bits-1);
  peak=Math.max(peak,a);sum+=x*x;c.peak=Math.max(c.peak,a);c.sum+=x*x;
  if(clip){clipped++;c.clipped++;}
 }
 const db=(x:number)=>x>0?20*Math.log10(x):null;
 const rms=Math.sqrt(sum/count);
 const spectrum=analyzeSpectrum(frames,rate,channels,(frame,channel)=>sampleAt(frame*channels+channel));
 return {spectrum,sampleRate:rate,channels,bits,encoding:encoding===3?'float':'pcm',frames,durationSeconds:frames/rate,samplePeakDbfs:db(peak),rmsDbfs:db(rms),crestFactorDb:rms>0?20*Math.log10(peak/rms):null,clippedSamples:clipped,clippedSampleFraction:clipped/count,perChannel:perChannel.map(c=>({samplePeakDbfs:db(c.peak),rmsDbfs:db(Math.sqrt(c.sum/frames)),clippedSamples:c.clipped}))};
}
