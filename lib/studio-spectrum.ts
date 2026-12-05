// Bounded Welch-style power spectrum. Average channel powers, not waveforms.
const N=8192,MAX_WINDOWS=32;
const BANDS=[
 ['infrasonic',0,20],['sub',20,60],['bass',60,250],['lowMid',250,500],
 ['mid',500,2000],['upperMid',2000,4000],['presence',4000,6000],
 ['brilliance',6000,12000],['air',12000,20000],['ultrasonic',20000,Infinity]
] as const;
function fft(re:Float64Array,im:Float64Array){
 const n=re.length;
 for(let i=1,j=0;i<n;i++){
  let bit=n>>1;for(;j&bit;bit>>=1)j^=bit;j^=bit;
  if(i<j){[re[i],re[j]]=[re[j],re[i]];[im[i],im[j]]=[im[j],im[i]];}
 }
 for(let len=2;len<=n;len*=2){
  const step=-2*Math.PI/len,wr=Math.cos(step),wi=Math.sin(step);
  for(let i=0;i<n;i+=len){
   let r=1,s=0;
   for(let j=0;j<len/2;j++){
    const a=i+j,b=a+len/2,x=r*re[b]-s*im[b],y=r*im[b]+s*re[b];
    re[b]=re[a]-x;im[b]=im[a]-y;re[a]+=x;im[a]+=y;
    const next=r*wr-s*wi;s=r*wi+s*wr;r=next;
   }
  }
 }
}
export function analyzeSpectrum(frames:number,rate:number,channels:number,sample:(frame:number,channel:number)=>number){
 if(!Number.isSafeInteger(frames)||frames<1||!Number.isFinite(rate)||rate<8000||rate>192000||![1,2].includes(channels))throw Error('Paramètres spectraux invalides.');
 const length=Math.min(frames,N),windows=Math.min(MAX_WINDOWS,Math.max(1,Math.ceil((frames-length)/(N/2))+1));
 const window=Float64Array.from({length},(_,i)=>length<3?1:.5-.5*Math.cos(2*Math.PI*i/(length-1)));
 const norm=window.reduce((a,b)=>a+b*b,0);
 const powers=new Float64Array(N/2+1),re=new Float64Array(N),im=new Float64Array(N);
 for(let w=0;w<windows;w++){
  const start=windows===1?0:Math.round(w*(frames-length)/(windows-1));
  for(let c=0;c<channels;c++){
   re.fill(0);im.fill(0);
   for(let i=0;i<length;i++)re[i]=sample(start+i,c)*window[i];
   fft(re,im);
   for(let k=0;k<powers.length;k++)powers[k]+=(re[k]*re[k]+im[k]*im[k])*(k===0||k===N/2?1:2)/(N*norm*windows*channels);
  }
 }
 const resolutionHz=rate/N,nyquistHz=rate/2;
 // Exclude the zero-frequency bin from relative musical-band energy.
 let total=0,max=0,dominant=0;
 const energies=BANDS.map(()=>0);
 for(let k=1;k<powers.length;k++){
  const hz=k*resolutionHz,p=powers[k];total+=p;
  if(p>max){max=p;dominant=k;}
  const index=BANDS.findIndex(([,lo,hi])=>hz>=lo&&hz<hi);
  if(index>=0)energies[index]+=p;
 }
 return {method:'hann-window-mean-channel-power',fftSize:N,windows,windowFrames:length,resolutionHz,effectiveResolutionHz:rate/length,nyquistHz,dcPower:powers[0],dominantFrequencyHz:total>0?dominant*resolutionHz:null,
  bands:BANDS.map(([name,lo,hi],i)=>({name,lowHz:lo,highHz:Number.isFinite(hi)?hi:null,covered:lo<nyquistHz&&Array.from({length:powers.length-1},(_,k)=>(k+1)*resolutionHz).some(hz=>hz>=lo&&hz<hi),energyPercent:total>0?100*energies[i]/total:null,relativePowerDb:total>0&&energies[i]>0?10*Math.log10(energies[i]/total):null})),
  note:'Sampled windows; relative power excluding DC. No EQ diagnosis or LUFS inferred.'};
}
