// Native BALANCE, PRESS and PEAK bounds from Studio mastering.js.
export const MASTER_CONTROLS:Record<string,Record<string,readonly [number,number,number]>>={
 balance:{cut:[20,100,20],low:[-6,6,0],mid:[-6,6,0],high:[-6,6,0]},
 press:{threshold:[-40,0,-18],ratio:[1,6,2],attack:[1,100,30],release:[50,1000,250],makeup:[0,9,0]},
 peak:{drive:[0,24,0],ceiling:[-12,-.1,-1],release:[20,500,120]}
};
function rack(project:any){
 const v=project.mastering??{inserts:[],bypass:true};
 if(!v||typeof v!=='object'||Array.isArray(v))throw Error('Rack invalide.');
 return v;
}
function leaves(v:any):string[]{
 const ids=Array.isArray(v.inserts)?v.inserts.filter((id:unknown)=>typeof id==='string'):Object.keys(MASTER_CONTROLS).filter(k=>v[k]?.enabled===true);
 if(v.rackVersion===2)for(const split of Object.values(v.splits??{}) as any[])for(const b of split.branches??[])for(const id of b.inserts??[])if(typeof id==='string')ids.push(id);
 return ids;
}
export function readMaster(project:any){
 const v=rack(project);
 return {bypass:v.bypass===true,rackVersion:v.rackVersion??1,inserts:v.inserts??null,modules:leaves(v).filter(id=>Object.hasOwn(MASTER_CONTROLS,id.split('__')[0])).map(id=>({id,parameters:Object.fromEntries(['enabled',...Object.keys(MASTER_CONTROLS[id.split('__')[0]])].map(k=>[k,v[id]?.[k]])),controls:MASTER_CONTROLS[id.split('__')[0]]}))};
}
export function patchMaster(project:any,args:Record<string,unknown>){
 const v=rack(project);
 if(args.action==='bypass'){
  if(Object.keys(args).some(k=>!['action','bypass'].includes(k))||typeof args.bypass!=='boolean')throw Error('Bypass invalide.');
  v.bypass=args.bypass;project.mastering=v;return {bypass:v.bypass};
 }
 if(args.action!=='module'||Object.keys(args).some(k=>!['action','moduleId','parameters'].includes(k))||typeof args.moduleId!=='string')throw Error('Action invalide.');
 const id=args.moduleId,kind=id.split('__')[0];
 if(!Object.hasOwn(MASTER_CONTROLS,kind)||leaves(v).filter(x=>x===id).length!==1||!Object.hasOwn(v,id)||!v[id]||typeof v[id]!=='object'||Array.isArray(v[id]))throw Error('Module absent ou non pris en charge.');
 const params=args.parameters;
 if(!params||typeof params!=='object'||Array.isArray(params)||!Object.keys(params).length)throw Error('Paramètres requis.');
 const controls=MASTER_CONTROLS[kind],changes:Record<string,number|boolean>={};
 for(const [k,value] of Object.entries(params)){
  if(k==='enabled'){if(typeof value!=='boolean')throw Error('Activation invalide.');changes[k]=value;continue;}
  if(!Object.hasOwn(controls,k)||typeof value!=='number'||!Number.isFinite(value)||value<controls[k][0]||value>controls[k][1])throw Error('Paramètre hors limites : '+k);
  // Macros own their assigned parameters; do not silently override them.
  if((v.macros??[]).some((m:any)=>(m.targets??[]).some((t:any)=>t.moduleId===id&&t.key===k)))throw Error('Paramètre piloté par macro.');
  changes[k]=value;
 }
 Object.assign(v[id],changes);project.mastering=v;return {moduleId:id,changes};
}

export const MASTER_PRESETS: {name:string;description:string;settings:Record<string,Record<string,number|boolean>>}[]=[
  {name:'Départ neutre',description:'Tous les inserts sont vides. Construis ton mastering à partir du mix.',settings:{}},
  {name:'Gentle Finish',description:'EQ léger, compression douce et plafond à −1 dBFS.',settings:{balance:{enabled:true,cut:25,low:0,mid:0,high:.75},press:{enabled:true,threshold:-16,ratio:1.5,attack:30,release:250,makeup:.5},peak:{enabled:true,drive:1,ceiling:-1,release:160}}},
  {name:'Trap Focus',description:'Présence et grave contrôlé, compression modérée, plafond à −1 dBFS.',settings:{balance:{enabled:true,cut:25,low:.5,mid:.5,high:1},press:{enabled:true,threshold:-18,ratio:2,attack:30,release:150,makeup:1},peak:{enabled:true,drive:2,ceiling:-1,release:100}}},
  {name:'R&B Silk',description:'Courbe douce et transitoires préservées, plafond à −1,5 dBFS.',settings:{balance:{enabled:true,cut:25,low:.25,mid:-.5,high:.75},press:{enabled:true,threshold:-18,ratio:1.5,attack:45,release:350,makeup:.5},peak:{enabled:true,drive:1,ceiling:-1.5,release:180}}},
  {name:'Afro Groove',description:'Kick et basse lisibles, haut du spectre aéré, compression légère pour préserver la danse.',settings:{balance:{enabled:true,cut:24,low:.25,mid:-.25,high:.75},press:{enabled:true,threshold:-17,ratio:1.6,attack:35,release:220,makeup:.5},peak:{enabled:true,drive:.75,ceiling:-1.2,release:140}}},
  {name:'Amapiano Deep',description:'Préserve la dynamique du log drum et la séparation grave/kick sans gonfler artificiellement le sub.',settings:{balance:{enabled:true,cut:20,low:0,mid:-.25,high:.5},press:{enabled:true,threshold:-16,ratio:1.4,attack:45,release:300,makeup:0},peak:{enabled:true,drive:.5,ceiling:-1.3,release:180}}},
  {name:'Afrobeats Air',description:'Vocaux lumineux et percussions présentes, compression de bus discrète.',settings:{balance:{enabled:true,cut:26,low:.25,mid:.25,high:1},press:{enabled:true,threshold:-18,ratio:1.7,attack:30,release:200,makeup:.5},peak:{enabled:true,drive:1,ceiling:-1.2,release:140}}},
  {name:'Alternative Rock Punch',description:'Guitares distinctes, caisse claire affirmée et attaques préservées.',settings:{balance:{enabled:true,cut:28,low:0,mid:.5,high:.5},press:{enabled:true,threshold:-17,ratio:2,attack:30,release:160,makeup:.5},peak:{enabled:true,drive:1,ceiling:-1.2,release:120}}},
  {name:'Indie Rock Warm',description:'Texture douce, peu de compression et transitoires naturelles.',settings:{balance:{enabled:true,cut:25,low:.5,mid:-.25,high:0},press:{enabled:true,threshold:-15,ratio:1.5,attack:45,release:260,makeup:0},peak:{enabled:true,drive:.5,ceiling:-1.5,release:180}}},
  {name:'Heavy Alternative',description:'Bas médium contenu et contrôle modéré des crêtes de batterie/guitare.',settings:{balance:{enabled:true,cut:30,low:-.25,mid:.5,high:.5},press:{enabled:true,threshold:-18,ratio:2.2,attack:25,release:140,makeup:.5},peak:{enabled:true,drive:1.5,ceiling:-1,release:110}}}
];
export function applyMasterPresetSafe(project:any,name:unknown){
 const selected=MASTER_PRESETS.find(p=>p.name===name);
 if(!selected)throw Error('Preset mastering inconnu.');
 const v=rack(project);
 if(v.rackVersion===2||(v.macros??[]).length||Object.keys(v.splits??{}).length)throw Error('Rack avancé : appliquer le preset dans Studio.');
 const active=Array.isArray(v.inserts)?v.inserts.filter(Boolean):Object.keys(v).filter(k=>v[k]?.enabled===true);
 if(active.length)throw Error('Le rack doit être vide : aucun remplacement automatique.');
 const inserts=Object.keys(selected.settings);
 const next:Record<string,any>={...v,inserts:[...inserts,...Array(12-inserts.length).fill(null)],bypass:v.bypass===true};
 for(const [id,settings] of Object.entries(selected.settings))next[id]={...settings};
 project.mastering=next;
 return {preset:selected.name,inserts:next.inserts,bypass:next.bypass};
}

export function setMasterMode(project:any,mode:unknown,presetName?:unknown){
 if(mode!=='REC'&&mode!=='MASTER')throw Error('Mode inconnu.');
 if(mode==='REC'&&presetName!==undefined)throw Error('REC ne change pas la chaîne.');
 const draft={mastering:structuredClone(rack(project))};
 if(presetName!==undefined)applyMasterPresetSafe(draft,presetName);
 if(mode==='MASTER'){
  const state=draft.mastering;
  const ids=Array.isArray(state.inserts)?state.inserts.filter(Boolean):Object.keys(state).filter(k=>state[k]?.enabled===true);
  const active=ids.some((id:string)=>id.startsWith('split__')?
   state.splits?.[id]?.enabled!==false&&state.splits?.[id]?.branches?.some((b:any)=>!b.mute&&b.inserts?.some((child:string)=>child&&state[child]?.enabled===true)):
   state[id]?.enabled===true);
  if(!active)throw Error('Aucun module actif : préparer le rack avant MASTER.');
 }
 patchMaster(draft,{action:'bypass',bypass:mode==='REC'});
 project.mastering=draft.mastering;
 return {mode,bypass:project.mastering.bypass,inserts:project.mastering.inserts??null};
}
