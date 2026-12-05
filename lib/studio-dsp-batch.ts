import {patchInsert} from './studio-insert-controls.ts';
import {patchMaster} from './studio-master-controls.ts';
// Atomic saved-session edits. No rendering, inference or automatic DSP decisions.
export function previewDspBatch(project:any,edits:unknown){
 if(!project||!Array.isArray(project.tracks)||project.tracks.length>64||!Array.isArray(edits)||edits.length<1||edits.length>16)throw Error('Lot DSP invalide.');
 const next=structuredClone(project),changes:{kind:string;trackId?:string;moduleId?:string;before:Record<string,unknown>;after:Record<string,unknown>}[]=[],seen=new Set<string>();
 for(const e of edits){
  if(!e||typeof e!=='object'||Array.isArray(e))throw Error('Correction invalide.');
  const kind=e.kind;
  const allowed=kind==='gain'?['kind','trackId','volume']:kind==='insert'?['kind','trackId','moduleId','parameters']:kind==='master'?['kind','moduleId','parameters']:[];
  if(!allowed.length||Object.keys(e).some(k=>!allowed.includes(k)))throw Error('Type de correction invalide.');
  let track:any;
  if(kind!=='master'){
   if(typeof e.trackId!=='string'||!e.trackId.length||e.trackId.length>128)throw Error('Piste invalide.');
   const matches=next.tracks.filter((t:any)=>t.id===e.trackId);
   if(matches.length!==1)throw Error('Piste introuvable ou ambiguë.');
   track=matches[0];
  }
  if(kind==='gain'){
   if(typeof e.volume!=='number'||!Number.isFinite(e.volume)||e.volume< -48||e.volume>12)throw Error('Gain hors limites.');
   const key=JSON.stringify(['gain',e.trackId]);if(seen.has(key))throw Error('Correction dupliquée.');seen.add(key);
   const before={volume:track.volume};track.volume=e.volume;changes.push({kind,trackId:e.trackId,before,after:{volume:e.volume}});continue;
  }
  if(typeof e.moduleId!=='string'||!e.moduleId.length||e.moduleId.length>128||!e.parameters||typeof e.parameters!=='object'||Array.isArray(e.parameters)||!Object.keys(e.parameters).length||Object.keys(e.parameters).length>32)throw Error('Paramètres invalides.');
  for(const key of Object.keys(e.parameters)){
   const address=JSON.stringify([kind,e.trackId??null,e.moduleId,key]);if(seen.has(address))throw Error('Correction dupliquée.');seen.add(address);
  }
  const state=kind==='insert'?track.effects?.[e.moduleId]:next.mastering?.[e.moduleId];
  const before=Object.fromEntries(Object.keys(e.parameters).map(k=>[k,state?.[k]??null]));
  const after=kind==='insert'?patchInsert(track,e.moduleId,e.parameters):patchMaster(next,{action:'module',moduleId:e.moduleId,parameters:e.parameters}).changes;
  if(!after)throw Error('Correction invalide.');
  changes.push({kind,...(kind==='insert'?{trackId:e.trackId}:{}),moduleId:e.moduleId,before,after});
 }
 return {project:next,changes};
}
