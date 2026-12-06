'use client';
import {useState} from 'react';
const labels:Record<string,string>={
 'studio:projects:create':'Créer des sessions vides',
 'studio:projects:rename':'Renommer les sessions existantes',
 'studio:projects:mix':'Lire et modifier le mixage, les effets et le mastering',
 'studio:assets:read':'Consulter, télécharger et analyser les fichiers audio privés',
 'studio:assets:write':'Ajouter des fichiers audio et placer des clips dans les sessions'
};
export default function Consent({query,requested}:{query:string;requested:string[]}){
 const [selected,setSelected]=useState<string[]>(['studio:projects:read']);
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 async function decide(approve:boolean){
  setBusy(true);setError('');
  try{
   const r=await fetch('/api/studio/oauth-consent',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({query,approve,scope:selected.join(' ')})});
   const raw:unknown=await r.json();
   if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('Réponse invalide');
   const out=raw as Record<string,unknown>;
   if(!r.ok||typeof out.redirect!=='string')throw Error(typeof out.error==='string'?out.error:'Autorisation impossible');
   const url=new URL(out.redirect);
   if(url.origin!=='https://chatgpt.com'||url.pathname!=='/connector_platform_oauth_redirect')throw Error('Destination refusée');
   location.assign(url.href);
  }catch(e){setError(e instanceof Error?e.message:'Échec');setBusy(false);}
 }
 return <><p>Lecture des métadonnées : incluse.</p>{requested.filter(scope=>Object.hasOwn(labels,scope)).map(scope=><p key={scope}><label><input type="checkbox" disabled={busy} checked={selected.includes(scope)} onChange={e=>setSelected(previous=>e.target.checked?[...previous,scope]:previous.filter(s=>s!==scope))}/> {labels[scope]}</label></p>)}<button disabled={busy} onClick={()=>decide(true)}>Autoriser les permissions sélectionnées</button>{' '}<button disabled={busy} onClick={()=>decide(false)}>Refuser</button><p role="alert">{error}</p></>;
}
