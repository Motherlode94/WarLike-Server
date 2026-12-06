'use client';
import {useState,useEffect} from 'react';
export default function Consent(){
 const [allowCreate,setAllowCreate]=useState(false),[allowRename,setAllowRename]=useState(false),[allowMix,setAllowMix]=useState(false),[allowAudio,setAllowAudio]=useState(false),[allowAudioWrite,setAllowAudioWrite]=useState(false);
 const [token,setToken]=useState(''),[expiry,setExpiry]=useState(0),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 useEffect(()=>{if(!expiry)return;const timer=setTimeout(()=>{setToken('');setExpiry(0);setMessage('Autorisation expirée.');},Math.max(0,expiry-Date.now()));return()=>clearTimeout(timer);},[expiry]);
 async function change(method:'POST'|'DELETE'){
  setBusy(true);setMessage('');setToken('');setExpiry(0);
  try{
   const r=await fetch('/api/studio/mcp-token',{method,credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(method==='POST'?{allowCreate,allowRename,allowMix,allowAudio,allowAudioWrite}:{})});
   const raw:unknown=await r.json();
   if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('Réponse invalide');
   const out=raw as Record<string,unknown>;
   if(!r.ok)throw Error(typeof out.error==='string'?out.error:'Autorisation impossible');
   if(method==='POST'){
    if(typeof out.token!=='string'||!/^wls_[A-Za-z0-9_-]{43}$/.test(out.token)||typeof out.expiresAt!=='number'||!Number.isFinite(out.expiresAt))throw Error('Réponse invalide');
    setToken(out.token);setExpiry(out.expiresAt);
   }else setMessage('Autorisations Studio MCP et renouvellements OAuth révoqués.');
  }catch(error){setMessage(error instanceof Error?error.message:'Échec');}finally{setBusy(false);}
 }
 return <div><p>Permission : lecture seule par défaut · durée : une heure.</p><label><input type="checkbox" checked={allowCreate} disabled={busy} onChange={e=>setAllowCreate(e.target.checked)}/> Autoriser également la création de nouvelles sessions vides, sans modifier les projets existants.</label><p/><label><input type="checkbox" checked={allowRename} disabled={busy} onChange={e=>setAllowRename(e.target.checked)}/> Autoriser le renommage des sessions existantes, sans modifier leurs pistes ni leur audio.</label><p/><label><input type="checkbox" checked={allowMix} disabled={busy} onChange={e=>setAllowMix(e.target.checked)}/> Autoriser la lecture et la modification des volumes, panoramiques, mute et solo du mixage cloud.</label><p/><label><input type="checkbox" checked={allowAudio} disabled={busy} onChange={e=>setAllowAudio(e.target.checked)}/> Autoriser la consultation et le téléchargement des fichiers audio privés de mes sessions par le client autorisé.</label><p/><label><input type="checkbox" checked={allowAudioWrite} disabled={busy} onChange={e=>setAllowAudioWrite(e.target.checked)}/> Autoriser l'ajout de fichiers audio à mes projets cloud, sans écraser les fichiers existants.</label><p/>
 <button disabled={busy} onClick={()=>change('POST')}>Autoriser et générer un jeton</button>{' '}
 <button disabled={busy} onClick={()=>change('DELETE')}>Révoquer les accès et renouvellements OAuth</button>
 {token&&<section><p>Utilise ce jeton uniquement dans le gestionnaire sécurisé des identifiants de ton client MCP compatible Bearer. Ne le colle pas dans une conversation ni dans un dépôt.</p><label>Jeton temporaire <input type="password" readOnly value={token} autoComplete="off"/></label>{' '}<button onClick={async()=>{try{await navigator.clipboard.writeText(token);setMessage('Jeton copié.');}catch{setMessage('Copie impossible.');}}}>Copier</button><p>Expiration : {new Date(expiry).toLocaleTimeString()}</p></section>}
 <p role="status">{message}</p></div>;
}
