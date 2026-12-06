type Track={id:string;type:string;name:string;output?:string;sends?:{id:string;target:string;level:number;pre:boolean;enabled:boolean}[];[key:string]:unknown};
type Project={tracks:Track[]};
export function editRouting(project:Project,args:Record<string,unknown>){
 const tracks=project.tracks;if(!Array.isArray(tracks)||tracks.length>64||new Set(tracks.map(t=>t.id)).size!==tracks.length)throw Error('Pistes invalides.');
 const action=args.action;
 if(action==='create_bus'){
  if(tracks.length>=64||typeof args.name!=='string'||!args.name.trim()||args.name.trim().length>60)throw Error('Nom ou capacité invalide.');
  const bus:Track={id:crypto.randomUUID(),type:'bus',name:args.name.trim(),color:'#94b7aa',volume:0,pan:0,mute:false,solo:false,clips:[],output:'master',sends:[],inserts:Array(12).fill(null),effects:{}};
  tracks.push(bus);return {busId:bus.id};
 }
 const t=tracks.find(t=>t.id===args.trackId);if(!t)throw Error('Piste introuvable.');
 const reaches=(from:string,to:string,seen=new Set<string>()):boolean=>{
  if(from===to)return true;if(seen.has(from))return false;seen.add(from);
  const x=tracks.find(t=>t.id===from);return !!x&&[x.output||'master',...(x.sends||[]).map(s=>s.target)].some(id=>id!=='master'&&reaches(id,to,seen));
 };
 const validTarget=(id:unknown,master:boolean):id is string=>typeof id==='string'&&(master&&id==='master'||tracks.some(x=>x.id===id&&x.type==='bus')&&!reaches(id,t.id));
 if(action==='output'){if(!validTarget(args.target,true))throw Error('Destination invalide ou boucle.');t.output=args.target;return {output:t.output};}
 const sends=t.sends??[];if(!Array.isArray(sends)||sends.length>8||new Set(sends.map(s=>s.id)).size!==sends.length)throw Error('Sends invalides.');
 if(action==='add_send'){
  if(!validTarget(args.target,false)||sends.length>=8||sends.some(s=>s.target===args.target))throw Error('Destination invalide, doublon ou capacité atteinte.');
  const send={id:crypto.randomUUID(),target:args.target,level:-12,pre:false,enabled:true};t.sends=[...sends,send];return {send};
 }
 const send=sends.find(s=>s.id===args.sendId);if(!send)throw Error('Send introuvable.');
 if(action==='remove_send'){t.sends=sends.filter(s=>s!==send);return {removed:send.id};}
 if(action!=='update_send')throw Error('Action invalide.');
 const patch:Partial<typeof send>={};
 if(args.level!==undefined){if(typeof args.level!=='number'||!Number.isFinite(args.level)||args.level< -60||args.level>12)throw Error('Niveau invalide.');patch.level=args.level;}
 for(const key of ['pre','enabled'] as const){if(args[key]!==undefined){if(typeof args[key]!=='boolean')throw Error('Valeur invalide.');patch[key]=args[key];}}
 if(!Object.keys(patch).length)throw Error('Paramètres requis.');Object.assign(send,patch);return {send};
}
