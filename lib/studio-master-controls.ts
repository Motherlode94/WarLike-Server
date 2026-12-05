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
