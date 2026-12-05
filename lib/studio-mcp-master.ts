import {INSERT_CONTROLS} from './studio-insert-controls.ts';
const controls:Record<string,Record<string,readonly [number,number,number]>>={...INSERT_CONTROLS,balance:{cut:[20,100,20],low:[-6,6,0],mid:[-6,6,0],high:[-6,6,0]},press:{threshold:[-40,0,-18],ratio:[1,6,2],attack:[1,100,30],release:[50,1000,250],makeup:[0,9,0]},peak:{drive:[0,24,0],ceiling:[-12,-.1,-1],release:[20,500,120]}};
type Project={mastering?:Record<string,any>;masterVolume?:number};
const typeOf=(id:string)=>id.split('__')[0];
function leaves(m:Record<string,any>):string[]{
 const ids:string[]=[];const main=Array.isArray(m.inserts)?m.inserts:Object.keys(controls).filter(k=>m[k]?.enabled===true);
 for(const id of main){if(typeof id!=='string')continue;if(id.startsWith('split__')){for(const b of m.splits?.[id]?.branches||[])for(const child of b.inserts||[])if(typeof child==='string')ids.push(child);}else ids.push(id);}
 return ids;
}
export function readMaster(project:Project){
 const m=project.mastering??{};
 return {masterVolume:project.masterVolume??0,bypass:m.bypass===true,rackVersion:m.rackVersion??1,inserts:m.inserts??leaves(m),modules:leaves(m).map(id=>({id,type:typeOf(id),state:m[id]??{},supported:Object.hasOwn(controls,typeOf(id))}))};
}
export function editMaster(project:Project,args:Record<string,unknown>){
 const m=project.mastering??{};if(typeof m!=='object'||Array.isArray(m))throw Error('Master invalide.');
 if(args.action==='bypass'){if(typeof args.bypass!=='boolean')throw Error('Bypass invalide.');m.bypass=args.bypass;project.mastering=m;return {bypass:m.bypass};}
 if(args.action==='volume'){if(typeof args.volume!=='number'||!Number.isFinite(args.volume)||args.volume< -48||args.volume>0)throw Error('Niveau Master hors limites.');project.masterVolume=args.volume;return {masterVolume:args.volume};}
 if(args.action==='add'){
  if(typeof args.moduleId!=='string'||!Object.hasOwn(controls,args.moduleId)||!Number.isInteger(args.slot)||Number(args.slot)<0||Number(args.slot)>11)throw Error('Module ou emplacement invalide.');
  const id=args.moduleId,slots=Array.isArray(m.inserts)?m.inserts.slice():leaves(m);
  if(slots.length>12||leaves(m).includes(id)||leaves(m).length>=64)throw Error('Rack plein ou module déjà présent.');
  while(slots.length<12)slots.push(null);const i=Number(args.slot);if(slots[i])throw Error('Emplacement occupé.');
  slots[i]=id;m.inserts=slots;m[id]={enabled:true,...Object.fromEntries(Object.entries(controls[id]).map(([k,v])=>[k,v[2]]))};project.mastering=m;return {moduleId:id,slot:i};
 }
 if(args.action!=='parameters'||typeof args.moduleId!=='string'||!leaves(m).includes(args.moduleId))throw Error('Module introuvable.');
 const id=args.moduleId,type=typeOf(id);if(!Object.hasOwn(controls,type))throw Error('Module non supporté.');
 if(!args.parameters||typeof args.parameters!=='object'||Array.isArray(args.parameters)||!Object.keys(args.parameters).length)throw Error('Paramètres requis.');
 const patch:Record<string,number|boolean>={};
 for(const [k,v] of Object.entries(args.parameters)){if(k==='enabled'){if(typeof v!=='boolean')throw Error('Activation invalide.');patch[k]=v;continue;}const def=Object.hasOwn(controls[type],k)?controls[type][k]:null;if(!def||typeof v!=='number'||!Number.isFinite(v)||v<def[0]||v>def[1])throw Error('Paramètre hors limites : '+k);patch[k]=v;}
 // Do not change rack topology, macros or unrelated module states.
 m[id]={...Object.fromEntries(Object.entries(controls[type]).map(([k,v])=>[k,v[2]])),enabled:false,...m[id],...patch};project.mastering=m;return {moduleId:id,changes:patch};
}
