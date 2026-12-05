import {PACK_INSERT_CONTROLS,PACK_INSERT_PRESETS} from './studio-pack-controls.ts';
// Initial, explicitly supported subset of Studio's native EFFECTS registry.
export const INSERT_CONTROLS:Record<string,Record<string,readonly [number,number,number]>>={
 ...PACK_INSERT_CONTROLS,
 color:{drive:[0,1,.12],mix:[0,1,1],output:[-18,6,0],tone:[1500,20000,20000]},
 sculpt:{highpass:[20,1000,20],cutoff:[300,20000,18000],resonance:[.5,12,.5]},
 echo:{mix:[0,.65,0],feedback:[.05,.75,.3],division:[.25,2,.75],tone:[1000,20000,20000]},
 aura:{mix:[0,.7,0],preDelay:[0,200,0],decay:[.4,6,1.8],tone:[1500,20000,20000]},
 prism:{low:[-18,18,0],mid:[-18,18,0],high:[-18,18,0],lowFreq:[40,400,120],midFreq:[200,6000,1500],highFreq:[2000,16000,8000],q:[.2,8,.8]},
 glue:{threshold:[-60,0,-18],ratio:[1,12,3],attack:[1,100,12],release:[20,1000,180],makeup:[0,18,0],knee:[0,30,6],mix:[0,1,1],keyHpf:[20,2000,20],keyLpf:[500,20000,20000]}
};
export function patchInsert(track:any,id:string,params:unknown){
 if(!Array.isArray(track?.inserts)||!track.inserts.includes(id)||!track.effects||!Object.hasOwn(track.effects,id))throw Error('Insert introuvable.');
 const type=id.split('__')[0],state=track.effects[id];
 if(!Object.hasOwn(INSERT_CONTROLS,type)||!state||typeof state!=='object'||Array.isArray(state))throw Error('Insert non pris en charge.');
 if(!params||typeof params!=='object'||Array.isArray(params)||!Object.keys(params).length)throw Error('Paramètres requis.');
 const controls=INSERT_CONTROLS[type],patch:Record<string,number|boolean>={};
 for(const [key,value] of Object.entries(params)){
  if(key==='enabled'){if(typeof value!=='boolean')throw Error('Bypass invalide.');patch[key]=value;continue;}
  if(!Object.hasOwn(controls,key)||typeof value!=='number'||!Number.isFinite(value)||value<controls[key][0]||value>controls[key][1])throw Error('Paramètre hors limites : '+key);
  patch[key]=value;
 }
 Object.assign(state,patch);return patch;
}

export function applyInsertPreset(track:any,id:string,name:string){
 const type=id.split('__')[0];const presets=Object.hasOwn(PACK_INSERT_PRESETS,type)?PACK_INSERT_PRESETS[type]:[];const preset=presets.find(p=>p.name===name);if(!preset)throw Error('Preset natif introuvable.');return patchInsert(track,id,preset.values);
}

export function editInsert(track:any,action:unknown,slot:unknown,targetSlot:unknown,type:unknown,preset:unknown){
 if(!Array.isArray(track?.inserts)||track.inserts.length!==12||!track.effects||typeof track.effects!=='object'||Array.isArray(track.effects))throw Error('Rack non normalisé.');
 if(typeof slot!=='number'||!Number.isInteger(slot)||slot<0||slot>=12)throw Error('Slot invalide.');
 const id=track.inserts[slot];
 if(action==='add'){
  if(id!==null||typeof type!=='string'||!Object.hasOwn(INSERT_CONTROLS,type))throw Error('Slot occupé ou effet non pris en charge.');
  const newId=type+'__'+crypto.randomUUID().replaceAll('-','');
  track.effects[newId]={enabled:false,...Object.fromEntries(Object.entries(INSERT_CONTROLS[type]).map(([k,v])=>[k,v[2]]))};
  track.inserts[slot]=newId;return {insertId:newId,slot};
 }
 if(typeof id!=='string'||!Object.hasOwn(track.effects,id)||track.inserts.filter((x:unknown)=>x===id).length!==1)throw Error('Insert absent ou ambigu.');
 if(action==='remove'){
  track.inserts[slot]=null;track.effects[id].enabled=false;return {insertId:id,slot};
 }
 if(action==='move'){
  if(typeof targetSlot!=='number'||!Number.isInteger(targetSlot)||targetSlot<0||targetSlot>=12||targetSlot===slot)throw Error('Destination invalide.');
  [track.inserts[slot],track.inserts[targetSlot]]=[track.inserts[targetSlot],id];return {insertId:id,slot:targetSlot};
 }
 if(action==='preset'){
  const kind=id.split('__')[0];
  const selected=Object.hasOwn(PACK_INSERT_PRESETS,kind)?PACK_INSERT_PRESETS[kind].find(p=>p.name===preset):undefined;
  if(!selected)throw Error('Preset natif introuvable.');
  return {insertId:id,slot,changes:patchInsert(track,id,selected.values)};
 }
 throw Error('Action invalide.');
}
