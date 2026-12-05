import {EXTENDED_INSERT_CONTROLS} from './studio-extended-controls.ts';
import {PACK_INSERT_CONTROLS,PACK_INSERT_PRESETS} from './studio-pack-controls.ts';
// Initial, explicitly supported subset of Studio's native EFFECTS registry.
export const INSERT_CONTROLS:Record<string,Record<string,readonly [number,number,number]>>={
 ...PACK_INSERT_CONTROLS,
 ...EXTENDED_INSERT_CONTROLS,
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

export function editInsertLayout(track:any,action:unknown,slot:unknown,target:unknown,type:unknown){
 if(!track||!Number.isInteger(slot)||Number(slot)<0||Number(slot)>=12)throw Error('Position invalide.');
 const i=Number(slot),slots=Array.isArray(track.inserts)?track.inserts.slice():[];
 if(slots.length>12||slots.some((v:unknown)=>v!==null&&typeof v!=='string'))throw Error('Rack invalide.');
 if(!Array.isArray(track.inserts)&&track.effects&&Object.values(track.effects).some((v:any)=>v?.enabled===true))throw Error('Rack historique : ouvrir et sauvegarder dans Studio.');
 while(slots.length<12)slots.push(null);
 if(new Set(slots.filter(Boolean)).size!==slots.filter(Boolean).length)throw Error('Instances ambiguës.');
 if(action==='add'){
  if(slots[i]!==null||typeof type!=='string'||!Object.hasOwn(INSERT_CONTROLS,type))throw Error('Emplacement occupé ou effet non supporté.');
  const id=type+'__'+crypto.randomUUID().replaceAll('-','');
  const effects=track.effects??{};if(typeof effects!=='object'||Array.isArray(effects)||Object.hasOwn(effects,id))throw Error('État des effets invalide.');
  effects[id]={enabled:true,...Object.fromEntries(Object.entries(INSERT_CONTROLS[type]).map(([k,v])=>[k,v[2]]))};
  track.effects=effects;slots[i]=id;
 }else if(action==='remove'){
  const id=slots[i];if(!id||!track.effects||!Object.hasOwn(track.effects,id))throw Error('Insert introuvable.');
  // Retain saved parameter values, as the native Studio removal does.
  track.effects[id].enabled=false;
  if(track.pluginComparisons&&Object.hasOwn(track.pluginComparisons,id))delete track.pluginComparisons[id];
  slots[i]=null;
 }else if(action==='move'){
  if(!Number.isInteger(target)||Number(target)<0||Number(target)>=12||!slots[i])throw Error('Déplacement invalide.');
  const j=Number(target);[slots[i],slots[j]]=[slots[j],slots[i]];
 }else throw Error('Action invalide.');
 track.inserts=slots;return slots;
}
