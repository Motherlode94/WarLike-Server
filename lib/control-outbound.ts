// CC.02 — Bounded outbound HTTP for Control Center connectors.
// Timeouts on every attempt, a small fixed number of retries (network errors,
// 429 and 502-504 only), Retry-After honoured but capped, no redirects followed.
export type FetchLike=(input:string,init?:RequestInit)=>Promise<Response>;
export type OutboundOptions={fetchImpl?:FetchLike;timeoutMs?:number;retries?:number;sleep?:(ms:number)=>Promise<void>;maxBackoffMs?:number};
export type OutboundResult={response:Response|null;attempts:number;latencyMs:number;error?:string};
const RETRYABLE=new Set([429,502,503,504]);
const defaultSleep=(ms:number)=>new Promise<void>(resolve=>setTimeout(resolve,ms));
export async function boundedFetch(url:string,init:RequestInit,options:OutboundOptions={}):Promise<OutboundResult>{
 const fetchImpl=options.fetchImpl??((input,i)=>fetch(input,i)),retries=Math.min(Math.max(options.retries??2,0),3);
 const timeoutMs=Math.min(Math.max(options.timeoutMs??8000,500),15000),sleep=options.sleep??defaultSleep,maxBackoff=options.maxBackoffMs??2000;
 const started=Date.now();let attempts=0,last:Response|null=null,error:string|undefined;
 for(let attempt=0;attempt<=retries;attempt++){
  attempts++;
  try{
   last=await fetchImpl(url,{...init,redirect:'manual',signal:AbortSignal.timeout(timeoutMs)});error=undefined;
   if(!RETRYABLE.has(last.status)||attempt===retries)break;
   const retryAfter=Number(last.headers.get('retry-after'));
   await last.body?.cancel().catch(()=>{});
   await sleep(Math.min(Number.isFinite(retryAfter)&&retryAfter>0?retryAfter*1000:250*2**attempt,maxBackoff));
  }catch(e){
   last=null;error=e instanceof Error&&(e.name==='TimeoutError'||e.name==='AbortError')?'délai dépassé':'erreur réseau';
   if(attempt===retries)break;
   await sleep(Math.min(250*2**attempt,maxBackoff));
  }
 }
 return {response:last,attempts,latencyMs:Date.now()-started,...(error?{error}:{})};
}
/** Reads at most `limit` bytes of JSON; returns null on anything else. */
export async function boundedJson(response:Response,limit=1_000_000):Promise<unknown>{
 const declared=Number(response.headers.get('content-length'));
 if(Number.isFinite(declared)&&declared>limit){await response.body?.cancel().catch(()=>{});return null}
 const text=await response.text();if(text.length>limit)return null;
 try{return JSON.parse(text)}catch{return null}
}
