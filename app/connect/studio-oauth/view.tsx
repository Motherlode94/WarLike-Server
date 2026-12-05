'use client';
import {useState} from 'react';
export default function Consent({query}:{query:string}){
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 async function decide(approve:boolean){
  setBusy(true);setError('');
  try{
   const r=await fetch('/api/studio/oauth-consent',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({query,approve})});
   const raw:unknown=await r.json();
   if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('Réponse invalide');
   const out=raw as Record<string,unknown>;
   if(!r.ok||typeof out.redirect!=='string')throw Error(typeof out.error==='string'?out.error:'Autorisation impossible');
   const url=new URL(out.redirect);
   if(url.origin!=='https://chatgpt.com'||url.pathname!=='/connector_platform_oauth_redirect')throw Error('Destination refusée');
   location.assign(url.href);
  }catch(e){setError(e instanceof Error?e.message:'Échec');setBusy(false);}
 }
 return <><button disabled={busy} onClick={()=>decide(true)}>Autoriser la lecture</button>{' '}<button disabled={busy} onClick={()=>decide(false)}>Refuser</button><p role="alert">{error}</p></>;
}
